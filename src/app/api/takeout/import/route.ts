import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { fetchVideoMetadata } from '@/lib/youtube/fetchVideos';
import { receiptDateFor } from '@/lib/receipt/computeStats';

/**
 * POST /api/takeout/import
 *
 * body: {
 *   receiptDate: "2026-09-13",
 *   views: [{ video_id, watched_at }]
 * }
 *
 * 브라우저에서 이미 파싱·필터링된 하루치 시청 기록만 받는다.
 * 시청기록 JSON 전체(5MB, 1만 건 이상)를 서버로 보내지 않는 것이 설계 의도다 —
 * 전송량도 줄지만, 무엇보다 사용자의 전체 시청 이력이 서버로 넘어오지 않는다.
 *
 * 응답의 unanalyzed_ids 로 클라이언트가 analyze-batch 를 이어서 돌린다.
 * 한 요청에서 분류까지 하지 않는 이유: 100편이면 LLM 호출이 5회라
 * 함수 타임아웃에 걸리고, 진행률도 보여줄 수 없다.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** 한 요청당 상한. YouTube 쿼터와 LLM 비용을 통제한다. */
const MAX_VIEWS = 500;

interface IncomingView {
  video_id?: unknown;
  watched_at?: unknown;
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth?.user;
  if (!user) {
    return NextResponse.json({ ok: false, error: '로그인이 필요합니다' }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: '서버에 YOUTUBE_API_KEY 가 설정되지 않았습니다' },
      { status: 500 },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: '본문을 읽을 수 없습니다' }, { status: 400 });
  }

  const receiptDate = typeof body.receiptDate === 'string' ? body.receiptDate : null;
  if (!receiptDate || !/^\d{4}-\d{2}-\d{2}$/.test(receiptDate)) {
    return NextResponse.json(
      { ok: false, error: 'receiptDate 가 필요합니다 (YYYY-MM-DD)' },
      { status: 400 },
    );
  }

  const rawViews = Array.isArray(body.views) ? (body.views as IncomingView[]) : [];
  if (rawViews.length === 0) {
    return NextResponse.json({ ok: false, error: '시청 기록이 비어 있습니다' }, { status: 400 });
  }
  if (rawViews.length > MAX_VIEWS) {
    return NextResponse.json(
      { ok: false, error: `한 번에 최대 ${MAX_VIEWS}건까지 올릴 수 있습니다 (${rawViews.length}건)` },
      { status: 413 },
    );
  }

  // 날짜가 실제로 그 영수증 날짜에 속하는지 서버에서 다시 판정한다.
  // 클라이언트가 보낸 receiptDate 를 그대로 믿으면 다른 날 기록이 섞인다.
  const views = rawViews
    .filter(
      (v): v is { video_id: string; watched_at: string } =>
        typeof v.video_id === 'string' &&
        v.video_id.length > 0 &&
        typeof v.watched_at === 'string' &&
        !Number.isNaN(Date.parse(v.watched_at)),
    )
    .filter((v) => receiptDateFor(v.watched_at) === receiptDate);

  if (views.length === 0) {
    return NextResponse.json(
      { ok: false, error: `${receiptDate} 에 해당하는 기록이 없습니다` },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();

  // ── 1. YouTube 메타데이터 ────────────────────────────────────
  const ids = [...new Set(views.map((v) => v.video_id))];
  let meta;
  try {
    meta = await fetchVideoMetadata(ids, apiKey);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { ok: false, error: `YouTube 조회 실패: ${message}` },
      { status: 502 },
    );
  }

  if (meta.videos.length === 0) {
    return NextResponse.json(
      { ok: false, error: '조회된 영상이 없습니다 (삭제되었거나 비공개인 영상들입니다)' },
      { status: 404 },
    );
  }

  // is_short 는 GENERATED 컬럼이라 절대 보내지 않는다 (타입이 이미 막고 있다).
  const { error: videoError } = await admin.from('videos').upsert(
    meta.videos.map((v) => ({
      id: v.id,
      title: v.title,
      channel_id: v.channel_id,
      channel_name: v.channel_name,
      duration_seconds: v.duration_seconds,
      description: v.description,
      published_at: v.published_at,
    })),
    { onConflict: 'id' },
  );
  if (videoError) {
    return NextResponse.json(
      { ok: false, error: `영상 저장 실패: ${videoError.message}` },
      { status: 500 },
    );
  }

  // ── 2. 시청 이벤트 ───────────────────────────────────────────
  // videos 에 실제로 들어간 영상만 넣는다. 없는 id 는 FK 위반이다.
  const stored = new Set(meta.videos.map((v) => v.id));
  const events = views
    .filter((v) => stored.has(v.video_id))
    .map((v) => ({
      user_id: user.id, // 본문 값이 아니라 세션에서만 가져온다
      video_id: v.video_id,
      watched_at: v.watched_at,
      source: 'takeout' as const,
    }));

  // UNIQUE(user_id, video_id, watched_at) — 같은 파일을 다시 올려도 중복이 안 쌓인다.
  const { error: eventError } = await admin
    .from('view_events')
    .upsert(events, { onConflict: 'user_id,video_id,watched_at', ignoreDuplicates: true });
  if (eventError) {
    return NextResponse.json(
      { ok: false, error: `시청 기록 저장 실패: ${eventError.message}` },
      { status: 500 },
    );
  }

  // ── 3. 아직 분류되지 않은 영상 ───────────────────────────────
  const { data: unanalyzed } = await admin
    .from('videos')
    .select('id')
    .in('id', [...stored])
    .is('analyzed_at', null);

  return NextResponse.json({
    ok: true,
    receipt_date: receiptDate,
    stored_videos: meta.videos.length,
    stored_events: events.length,
    missing_videos: meta.missingIds.length,
    quota_units_used: meta.quotaUnitsUsed,
    unanalyzed_ids: (unanalyzed ?? []).map((v) => v.id),
  });
}
