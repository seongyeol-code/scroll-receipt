import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createAnthropicClient, CLASSIFIER_MODEL, estimateCostUsd } from '@/lib/llm/client';
import {
  SYSTEM_PROMPT,
  buildUserMessage,
  parseClassifierResponse,
  MAX_BATCH_SIZE,
  type ClassifierInput,
} from '@/lib/llm/classifier';

/**
 * POST /api/analyze-batch
 *
 * 아직 분석되지 않은 videos (analyzed_at IS NULL) 를 배치로 LLM 분류한다.
 *
 * body (전부 선택):
 *   { "videoIds": ["abc", ...], "limit": 20 }
 *   videoIds 를 주면 그 영상만, 없으면 미분석 영상을 오래된 순으로 가져온다.
 *
 * 비용 주의: 호출 1회 = Anthropic API 과금. ANTHROPIC_API_KEY 는 $20/월 한도다.
 * 그래서 배치 상한(20개)을 강제하고, 로그인한 사용자만 호출할 수 있게 막는다.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RequestBody {
  videoIds?: unknown;
  limit?: unknown;
}

function parseBody(body: unknown): { videoIds: string[] | null; limit: number } {
  const raw = (body ?? {}) as RequestBody;

  const videoIds = Array.isArray(raw.videoIds)
    ? raw.videoIds.filter((v): v is string => typeof v === 'string' && v.length > 0)
    : null;

  const requested = typeof raw.limit === 'number' ? Math.floor(raw.limit) : MAX_BATCH_SIZE;
  const limit = Math.min(MAX_BATCH_SIZE, Math.max(1, requested));

  return { videoIds: videoIds && videoIds.length > 0 ? videoIds.slice(0, limit) : null, limit };
}

export async function POST(request: Request) {
  // ── 인증 ────────────────────────────────────────────────────
  // LLM 호출은 돈이 나가므로 아무나 부르게 두면 안 된다.
  // C 의 Google OAuth 가 붙기 전까지는 개발 환경에서만 우회를 허용한다.
  // TODO: 인증이 붙으면 이 우회를 제거할 것.
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  const isDev = process.env.NODE_ENV !== 'production';

  if (!auth?.user && !isDev) {
    return NextResponse.json({ ok: false, error: '로그인이 필요합니다' }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    // 본문 없이 호출해도 기본값으로 동작한다.
  }
  const { videoIds, limit } = parseBody(body);

  const admin = createSupabaseAdminClient();

  // ── 분석 대상 조회 ──────────────────────────────────────────
  let query = admin
    .from('videos')
    .select('id, title, channel_name, description')
    .is('analyzed_at', null)
    .limit(limit);

  if (videoIds) query = query.in('id', videoIds);

  const { data: rows, error: fetchError } = await query;

  if (fetchError) {
    return NextResponse.json(
      { ok: false, error: `영상 조회 실패: ${fetchError.message}` },
      { status: 500 },
    );
  }

  const targets: ClassifierInput[] = rows ?? [];
  if (targets.length === 0) {
    return NextResponse.json({
      ok: true,
      analyzed: 0,
      message: '분석할 영상이 없습니다 (analyzed_at IS NULL 인 행 없음)',
    });
  }

  // ── 카테고리 slug → id 매핑 ─────────────────────────────────
  const { data: categories, error: categoryError } = await admin
    .from('categories')
    .select('id, slug');

  if (categoryError || !categories) {
    return NextResponse.json(
      { ok: false, error: `카테고리 조회 실패: ${categoryError?.message}` },
      { status: 500 },
    );
  }
  const categoryIdBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  // ── LLM 호출 ────────────────────────────────────────────────
  let responseText = '';
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    const anthropic = createAnthropicClient();
    const message = await anthropic.messages.create({
      model: CLASSIFIER_MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(targets) }],
    });

    // 판별 유니온으로 좁힌다. 커스텀 타입 가드를 쓰면 SDK 의 TextBlock 정의와 어긋난다.
    responseText = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('');

    inputTokens = message.usage.input_tokens;
    outputTokens = message.usage.output_tokens;
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: `LLM 호출 실패: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }

  // ── 검증 ────────────────────────────────────────────────────
  // parseClassifierResponse 는 예외를 던지지 않고 항상 DB 제약을 만족하는 값만 돌려준다.
  const results = parseClassifierResponse(responseText, targets);
  const analyzedAt = new Date().toISOString();

  const titleById = new Map(targets.map((t) => [t.id, t.title]));

  const updates = results.map((result) => ({
    id: result.id,
    // upsert 라서 NOT NULL 인 title 을 함께 보내야 한다. 값은 그대로 유지된다.
    title: titleById.get(result.id) ?? '',
    category_id: categoryIdBySlug.get(result.category_slug) ?? null,
    emotion_tone: result.emotion_tone,
    llm_summary: result.summary || null,
    llm_analysis: {
      model: CLASSIFIER_MODEL,
      prompt_version: 'video-classifier@0.2',
      confidence: result.confidence,
      fallback_reason: result.fallback_reason,
      analyzed_at: analyzedAt,
    },
    analyzed_at: analyzedAt,
  }));

  const { error: upsertError } = await admin
    .from('videos')
    .upsert(updates, { onConflict: 'id' });

  if (upsertError) {
    return NextResponse.json(
      {
        ok: false,
        error: `저장 실패: ${upsertError.message}`,
        hint: upsertError.code === '23514' ? 'CHECK 제약 위반 — emotion_tone 값을 확인하세요' : undefined,
      },
      { status: 500 },
    );
  }

  const fallbacks = results.filter((r) => r.fallback_reason !== null);

  return NextResponse.json({
    ok: true,
    model: CLASSIFIER_MODEL,
    analyzed: results.length,
    fallbacks: fallbacks.length,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      estimated_cost_usd: estimateCostUsd(inputTokens, outputTokens),
    },
    results: results.map((r) => ({
      id: r.id,
      category_slug: r.category_slug,
      emotion_tone: r.emotion_tone,
      summary: r.summary,
      confidence: r.confidence,
      fallback_reason: r.fallback_reason,
    })),
  });
}
