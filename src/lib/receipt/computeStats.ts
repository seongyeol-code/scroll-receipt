import { distributePercent, ratioPercent } from './percent';
import { buildTitle } from './title';
import {
  EMOTION_LABEL_KO,
  EMOTION_TONES,
  STATS_VERSION,
  type CategoryStat,
  type ChannelStat,
  type EmotionStat,
  type EmotionTone,
  type ReceiptStats,
  type SessionStat,
} from './types';

/** 한국은 서머타임이 없으므로 고정 오프셋으로 안전하다. */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 하루의 시작 시각(KST). 새벽 스크롤을 전날 영수증에 귀속시키기 위해 04:00 을 쓴다. */
export const DAY_START_HOUR = 4;

/** 이 간격을 초과하면 다른 세션으로 본다. */
const SESSION_GAP_MS = 30 * 60 * 1000;

const CATEGORY_FALLBACK_SLUG = 'other';

/** view_events × videos × categories 조인 결과 한 행. */
export interface ViewEventRow {
  video_id: string;
  /** ISO 8601 */
  watched_at: string;
  channel_id: string | null;
  channel_name: string | null;
  /** videos.is_short (GENERATED). null = duration 미상(라이브 등) */
  is_short: boolean | null;
  /** videos.analyzed_at IS NOT NULL */
  analyzed: boolean;
  category_slug: string | null;
  category_name_ko: string | null;
  category_emoji: string | null;
  emotion_tone: EmotionTone | null;
}

export interface ComputeStatsInput {
  receiptNo: number;
  /** YYYY-MM-DD */
  receiptDate: string;
  events: ViewEventRow[];
  /** profiles.interests — categories.slug 배열 */
  interests: string[];
  /** 이 영수증 날짜 이전에 사용자가 본 적 있는 channel_id 집합 */
  priorChannelIds: ReadonlySet<string>;
  /** LLM 총평. 없으면 null */
  note: string | null;
  /** 테스트 결정성을 위해 주입 가능 */
  generatedAt?: Date;
}

/** UTC 기준 Date 를 KST 벽시계로 옮긴 Date (getUTC* 로 읽으면 KST 값이 나온다). */
function toKstClock(iso: string): Date {
  return new Date(new Date(iso).getTime() + KST_OFFSET_MS);
}

function kstHour(iso: string): number {
  return toKstClock(iso).getUTCHours();
}

/** ISO 문자열을 KST 오프셋 표기로 변환. 예: 2026-09-10T22:10:00+09:00 */
export function toKstIso(iso: string): string {
  const k = toKstClock(iso);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return (
    `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}` +
    `T${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}+09:00`
  );
}

/**
 * 시청 시각이 속한 영수증 날짜(YYYY-MM-DD).
 * KST 04:00 을 하루의 경계로 쓴다 — 새벽 2시 시청은 전날 영수증에 들어간다.
 */
export function receiptDateFor(iso: string): string {
  const shifted = new Date(toKstClock(iso).getTime() - DAY_START_HOUR * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())}`;
}

/**
 * 영수증 날짜에 해당하는 시각 구간을 UTC ISO 로 돌려준다.
 * receiptDateFor 의 역함수 — DB 쿼리의 watched_at 범위 조건에 쓴다.
 *
 *   receiptWindow('2026-09-13')
 *     → 2026-09-13 04:00 KST 이상 ~ 2026-09-14 04:00 KST 미만
 */
export function receiptWindow(receiptDate: string): { startIso: string; endIso: string } {
  const start = new Date(`${receiptDate}T${String(DAY_START_HOUR).padStart(2, '0')}:00:00+09:00`);
  if (Number.isNaN(start.getTime())) {
    throw new Error(`잘못된 날짜 형식입니다: ${receiptDate} (YYYY-MM-DD 이어야 함)`);
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function buildSessions(sorted: ViewEventRow[]): SessionStat[] {
  if (sorted.length === 0) return [];

  const sessions: SessionStat[] = [];
  let startIso = sorted[0].watched_at;
  let endIso = sorted[0].watched_at;
  let count = 1;

  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1].watched_at).getTime();
    const cur = new Date(sorted[i].watched_at).getTime();

    if (cur - prev > SESSION_GAP_MS) {
      sessions.push({ start_ts: toKstIso(startIso), end_ts: toKstIso(endIso), count });
      startIso = sorted[i].watched_at;
      count = 0;
    }
    endIso = sorted[i].watched_at;
    count += 1;
  }
  sessions.push({ start_ts: toKstIso(startIso), end_ts: toKstIso(endIso), count });
  return sessions;
}

function buildCategories(events: ViewEventRow[]): CategoryStat[] {
  // 분류 실패(category_slug NULL)는 other 로 흡수한다.
  // LLM 파이프라인의 폴백 규칙(confidence < 0.5 → other)과 동일한 취급.
  const byslug = new Map<string, { name_ko: string; emoji: string | null; count: number }>();

  for (const e of events) {
    const slug = e.category_slug ?? CATEGORY_FALLBACK_SLUG;
    const entry = byslug.get(slug);
    if (entry) {
      entry.count += 1;
    } else {
      byslug.set(slug, {
        name_ko: e.category_name_ko ?? '기타',
        emoji: e.category_emoji ?? null,
        count: 1,
      });
    }
  }

  const rows = [...byslug.entries()]
    .map(([slug, v]) => ({ slug, ...v }))
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));

  const pcts = distributePercent(rows.map((r) => r.count));
  return rows.map((r, i) => ({
    slug: r.slug,
    name_ko: r.name_ko,
    emoji: r.emoji,
    count: r.count,
    pct: pcts[i],
  }));
}

function buildEmotions(events: ViewEventRow[]): EmotionStat[] {
  const counts = new Map<EmotionTone, number>(EMOTION_TONES.map((t) => [t, 0]));
  for (const e of events) {
    if (e.emotion_tone && counts.has(e.emotion_tone)) {
      counts.set(e.emotion_tone, counts.get(e.emotion_tone)! + 1);
    }
  }

  // 0 인 톤도 줄을 유지한다 (B 시안이 "분노 0개" 를 표시함).
  const rows = EMOTION_TONES.map((tone) => ({ tone, count: counts.get(tone)! })).sort(
    (a, b) =>
      b.count - a.count || EMOTION_TONES.indexOf(a.tone) - EMOTION_TONES.indexOf(b.tone),
  );

  const pcts = distributePercent(rows.map((r) => r.count));
  return rows.map((r, i) => ({
    tone: r.tone,
    label_ko: EMOTION_LABEL_KO[r.tone],
    count: r.count,
    pct: pcts[i],
  }));
}

function buildChannels(events: ViewEventRow[]): {
  top: ChannelStat[];
  uniqueCount: number;
  ids: Set<string>;
} {
  const byKey = new Map<string, { id: string | null; name: string; count: number }>();

  for (const e of events) {
    // channel_id 가 없는 영상(삭제 채널 등)은 이름으로 묶는다.
    const key = e.channel_id ?? `name:${e.channel_name ?? ''}`;
    if (!e.channel_id && !e.channel_name) continue;

    const entry = byKey.get(key);
    if (entry) entry.count += 1;
    else byKey.set(key, { id: e.channel_id, name: e.channel_name ?? '(알 수 없음)', count: 1 });
  }

  const sorted = [...byKey.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'),
  );

  return {
    top: sorted.slice(0, 3).map((c, i) => ({
      rank: i + 1,
      channel_id: c.id,
      channel_name: c.name,
      count: c.count,
    })),
    uniqueCount: sorted.length,
    ids: new Set(sorted.map((c) => c.id).filter((id): id is string => Boolean(id))),
  };
}

function buildPeakHour(events: ViewEventRow[]): number | null {
  if (events.length === 0) return null;

  const byHour = new Array<number>(24).fill(0);
  for (const e of events) byHour[kstHour(e.watched_at)] += 1;

  let peak = 0;
  for (let h = 1; h < 24; h++) {
    // 동점이면 이른 시각을 유지한다 (> 가 아니라 >= 를 쓰면 늦은 시각으로 밀린다).
    if (byHour[h] > byHour[peak]) peak = h;
  }
  return peak;
}

/**
 * view_events 조인 결과로부터 receipts.stats 를 계산한다.
 * 순수 함수 — DB·네트워크에 접근하지 않으므로 단독 테스트가 가능하다.
 */
export function computeReceiptStats(input: ComputeStatsInput): ReceiptStats {
  const { receiptNo, receiptDate, events, interests, priorChannelIds, note } = input;
  const generatedAt = input.generatedAt ?? new Date();

  const sorted = [...events].sort(
    (a, b) => new Date(a.watched_at).getTime() - new Date(b.watched_at).getTime(),
  );

  const total = sorted.length;
  const interestSet = new Set(interests);
  const matched = sorted.filter(
    (e) => e.category_slug !== null && interestSet.has(e.category_slug),
  ).length;

  const channels = buildChannels(sorted);
  let newChannels = 0;
  for (const id of channels.ids) if (!priorChannelIds.has(id)) newChannels += 1;

  // 칭호는 완성된 통계를 입력으로 받으므로 먼저 만들어 두고 마지막에 얹는다.
  const built: ReceiptStats = {
    version: STATS_VERSION,
    receipt_no: receiptNo,
    receipt_date: receiptDate,
    generated_at: toKstIso(generatedAt.toISOString()),

    totals: {
      total_videos: total,
      analyzed_videos: sorted.filter((e) => e.analyzed).length,
      toned_videos: sorted.filter((e) => e.emotion_tone !== null).length,
      shorts_count: sorted.filter((e) => e.is_short === true).length,
      longform_count: sorted.filter((e) => e.is_short === false).length,
      unknown_length_count: sorted.filter((e) => e.is_short === null).length,
    },

    sessions: (() => {
      const list = buildSessions(sorted);
      // 동점이면 이른 세션. list 가 시간순이므로 > 비교로 자연히 유지된다.
      let longest: SessionStat | null = null;
      for (const session of list) {
        if (!longest || session.count > longest.count) longest = session;
      }
      return { count: list.length, peak_hour: buildPeakHour(sorted), longest, list };
    })(),

    interest_match: {
      matched,
      total,
      pct: ratioPercent(matched, total),
    },

    categories: buildCategories(sorted),
    emotions: buildEmotions(sorted),

    top_channels: channels.top,
    channel_diversity: {
      unique_channels: channels.uniqueCount,
      new_channels: newChannels,
      repeat_channels: channels.uniqueCount - newChannels,
    },

    note,
  };

  return { ...built, title: buildTitle(built) };
}
