import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { computeReceiptStats, receiptWindow, type ViewEventRow } from '@/lib/receipt/computeStats';
import { generateReceiptNote } from '@/lib/llm/note';
import type { EmotionToneValue } from '@/lib/supabase/database.types';
import type { Json } from '@/lib/supabase/database.types';

/**
 * POST /api/receipts/generate
 *
 * body: { "receiptDate": "2026-09-13", "userId"?: "...", "note"?: true }
 *   receiptDate — KST 04시 경계 기준 날짜
 *   userId      — 개발 환경에서만 허용. 운영에서는 로그인 사용자로 고정된다.
 *   note        — TODAY'S NOTE 를 LLM 으로 생성할지 (기본 true, 실패해도 영수증은 나온다)
 *
 * 설계 노트: Supabase 중첩 select(`videos(...)`) 를 쓰지 않고 쿼리를 나눠 JS 에서 합친다.
 * database.types.ts 를 손으로 써서 Relationships 가 비어 있기 때문에 중첩 select 는
 * 타입 추론이 안 된다. 하루치는 수백 행 규모라 나눠 조회해도 비용이 무시할 만하다.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** 이전 시청 이력에서 채널을 모을 때의 상한. 신규/재방문 채널 판정에만 쓴다. */
const PRIOR_EVENTS_CAP = 5000;
const ID_CHUNK = 200;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function POST(request: Request) {
  const isDev = process.env.NODE_ENV !== 'production';

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // 본문 없이 호출하면 아래에서 receiptDate 누락으로 잡힌다.
  }

  const receiptDate = typeof body.receiptDate === 'string' ? body.receiptDate : null;
  if (!receiptDate || !/^\d{4}-\d{2}-\d{2}$/.test(receiptDate)) {
    return NextResponse.json(
      { ok: false, error: 'receiptDate 가 필요합니다 (YYYY-MM-DD)' },
      { status: 400 },
    );
  }

  // 운영에서는 남의 영수증을 만들 수 없다. 개발에서만 userId 를 직접 지정할 수 있다.
  const requestedUserId = typeof body.userId === 'string' ? body.userId : null;
  const userId = auth?.user?.id ?? (isDev ? requestedUserId : null);
  if (!userId) {
    return NextResponse.json(
      { ok: false, error: '로그인이 필요합니다 (개발 환경에서는 userId 를 body 로 넘길 수 있습니다)' },
      { status: 401 },
    );
  }

  const wantNote = body.note !== false;
  const { startIso, endIso } = receiptWindow(receiptDate);
  const admin = createSupabaseAdminClient();

  // ── 1. 그날의 시청 이벤트 ────────────────────────────────────
  const { data: events, error: eventError } = await admin
    .from('view_events')
    .select('video_id, watched_at')
    .eq('user_id', userId)
    .gte('watched_at', startIso)
    .lt('watched_at', endIso)
    .order('watched_at', { ascending: true });

  if (eventError) {
    return NextResponse.json(
      { ok: false, error: `시청 이벤트 조회 실패: ${eventError.message}` },
      { status: 500 },
    );
  }
  if (!events || events.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: `${receiptDate} 에 시청 기록이 없습니다`,
        window: { from: startIso, to: endIso },
      },
      { status: 404 },
    );
  }

  // ── 2. 영상 메타 ─────────────────────────────────────────────
  const videoIds = [...new Set(events.map((e) => e.video_id))];
  const videoRows: {
    id: string;
    channel_id: string | null;
    channel_name: string | null;
    is_short: boolean | null;
    analyzed_at: string | null;
    emotion_tone: EmotionToneValue | null;
    category_id: number | null;
  }[] = [];

  for (const ids of chunk(videoIds, ID_CHUNK)) {
    const { data, error } = await admin
      .from('videos')
      .select('id, channel_id, channel_name, is_short, analyzed_at, emotion_tone, category_id')
      .in('id', ids);
    if (error) {
      return NextResponse.json(
        { ok: false, error: `영상 조회 실패: ${error.message}` },
        { status: 500 },
      );
    }
    if (data) videoRows.push(...data);
  }
  const videoById = new Map(videoRows.map((v) => [v.id, v]));

  // ── 3. 카테고리 ──────────────────────────────────────────────
  const { data: categories, error: categoryError } = await admin
    .from('categories')
    .select('id, slug, name_ko, emoji');
  if (categoryError || !categories) {
    return NextResponse.json(
      { ok: false, error: `카테고리 조회 실패: ${categoryError?.message}` },
      { status: 500 },
    );
  }
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  // ── 4. 관심분야 ──────────────────────────────────────────────
  const { data: profile } = await admin
    .from('profiles')
    .select('interests')
    .eq('id', userId)
    .maybeSingle();
  const interests = profile?.interests ?? [];

  // ── 5. 이전에 본 적 있는 채널 (신규/재방문 판정용) ───────────
  const priorChannelIds = new Set<string>();
  const { data: priorEvents } = await admin
    .from('view_events')
    .select('video_id')
    .eq('user_id', userId)
    .lt('watched_at', startIso)
    .limit(PRIOR_EVENTS_CAP);

  if (priorEvents && priorEvents.length > 0) {
    const priorIds = [...new Set(priorEvents.map((e) => e.video_id))];
    for (const ids of chunk(priorIds, ID_CHUNK)) {
      const { data } = await admin.from('videos').select('channel_id').in('id', ids);
      for (const row of data ?? []) {
        if (row.channel_id) priorChannelIds.add(row.channel_id);
      }
    }
  }

  // ── 6. 영수증 번호 ───────────────────────────────────────────
  const { count: priorReceipts } = await admin
    .from('receipts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .lt('receipt_date', receiptDate);
  const receiptNo = (priorReceipts ?? 0) + 1;

  // ── 7. 계산 ──────────────────────────────────────────────────
  const rows: ViewEventRow[] = events.map((event) => {
    const video = videoById.get(event.video_id);
    const category = video?.category_id != null ? categoryById.get(video.category_id) : undefined;
    return {
      video_id: event.video_id,
      watched_at: event.watched_at,
      channel_id: video?.channel_id ?? null,
      channel_name: video?.channel_name ?? null,
      is_short: video?.is_short ?? null,
      analyzed: Boolean(video?.analyzed_at),
      category_slug: category?.slug ?? null,
      category_name_ko: category?.name_ko ?? null,
      category_emoji: category?.emoji ?? null,
      emotion_tone: video?.emotion_tone ?? null,
    };
  });

  const stats = computeReceiptStats({
    receiptNo,
    receiptDate,
    events: rows,
    interests,
    priorChannelIds,
    note: null,
  });

  // ── 8. TODAY'S NOTE (실패해도 진행) ──────────────────────────
  if (wantNote) {
    stats.note = await generateReceiptNote(stats);
  }

  // ── 9. 저장 ──────────────────────────────────────────────────
  const { error: saveError } = await admin.from('receipts').upsert(
    {
      user_id: userId,
      receipt_date: receiptDate,
      stats: stats as unknown as Json,
    },
    { onConflict: 'user_id,receipt_date' },
  );

  if (saveError) {
    return NextResponse.json(
      { ok: false, error: `영수증 저장 실패: ${saveError.message}` },
      { status: 500 },
    );
  }

  const missingVideos = videoIds.filter((id) => !videoById.has(id));

  return NextResponse.json({
    ok: true,
    receipt_date: receiptDate,
    window: { from: startIso, to: endIso },
    warnings: {
      // videos 에 없는 영상 — 시드가 불완전하면 통계가 비어 보인다.
      missing_videos: missingVideos.length,
      // 아직 LLM 분석이 안 된 영상 — 카테고리·감정이 비어 통계가 왜곡된다.
      unanalyzed_videos: stats.totals.total_videos - stats.totals.analyzed_videos,
      interests_empty: interests.length === 0,
    },
    stats,
  });
}
