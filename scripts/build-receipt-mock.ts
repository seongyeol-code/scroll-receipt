/**
 * B 시안의 샘플 숫자와 정확히 일치하는 목 영수증 JSON 을 생성한다.
 *
 *   npx tsx scripts/build-receipt-mock.ts
 *   → docs/contracts/receipt-stats.example.json
 *
 * 목 데이터를 손으로 쓰지 않고 실제 계산 함수를 통과시켜 만드는 이유:
 * 손으로 쓴 목은 계산 로직과 조용히 어긋난다. 이렇게 만들면 목이 곧 계약 검증이다.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { computeReceiptStats, type ViewEventRow } from '../src/lib/receipt/computeStats';
import type { EmotionTone } from '../src/lib/receipt/types';

/** KST 벽시계 → ISO(UTC) */
function kst(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+09:00`).toISOString();
}

const D = '2026-09-10';

interface Spec {
  channel_id: string;
  channel_name: string;
  slug: 'dev' | 'music' | 'other';
  name_ko: string;
  emoji: string;
  tones: EmotionTone[]; // 길이 = 이 채널의 영상 수
  shorts: number; // 이 중 Shorts 개수
}

const SPECS: Spec[] = [
  {
    channel_id: 'UC_dev_daily',
    channel_name: '매일 배우는 개발',
    slug: 'dev',
    name_ko: '기술 · 개발',
    emoji: '💻',
    tones: ['informational', 'informational', 'informational', 'informational', 'inspiring', 'humor'],
    shorts: 5,
  },
  {
    channel_id: 'UC_playlist',
    channel_name: '오늘의 플레이리스트',
    slug: 'music',
    name_ko: '음악',
    emoji: '🎧',
    tones: ['healing', 'healing', 'healing', 'healing', 'stimulating'],
    shorts: 4,
  },
  {
    channel_id: 'UC_study_habit',
    channel_name: '작은 공부 습관',
    slug: 'dev',
    name_ko: '기술 · 개발',
    emoji: '💻',
    tones: ['informational', 'informational', 'inspiring'],
    shorts: 3,
  },
  {
    channel_id: 'UC_devnote',
    channel_name: '개발자 노트',
    slug: 'dev',
    name_ko: '기술 · 개발',
    emoji: '💻',
    tones: ['informational', 'informational'],
    shorts: 1,
  },
  {
    channel_id: 'UC_code_spoon',
    channel_name: '코드 한 스푼',
    slug: 'dev',
    name_ko: '기술 · 개발',
    emoji: '💻',
    tones: ['humor'],
    shorts: 1,
  },
  {
    channel_id: 'UC_night_radio',
    channel_name: '밤의 라디오',
    slug: 'music',
    name_ko: '음악',
    emoji: '🎧',
    tones: ['informational'],
    shorts: 1,
  },
  {
    channel_id: 'UC_cat_day',
    channel_name: '고양이의 하루',
    slug: 'other',
    name_ko: '일상 · 기타',
    emoji: '🌿',
    tones: ['healing', 'humor'],
    shorts: 2,
  },
  {
    channel_id: 'UC_jachwi',
    channel_name: '자취 기록',
    slug: 'other',
    name_ko: '일상 · 기타',
    emoji: '🌿',
    tones: ['informational'],
    shorts: 1,
  },
  {
    channel_id: 'UC_scenery',
    channel_name: '오늘의 풍경',
    slug: 'other',
    name_ko: '일상 · 기타',
    emoji: '🌿',
    tones: ['inspiring'],
    shorts: 0,
  },
  {
    channel_id: 'UC_quiet_room',
    channel_name: '조용한 방',
    slug: 'other',
    name_ko: '일상 · 기타',
    emoji: '🌿',
    tones: ['stimulating'],
    shorts: 1,
  },
  {
    channel_id: 'UC_walk_log',
    channel_name: '산책일지',
    slug: 'other',
    name_ko: '일상 · 기타',
    emoji: '🌿',
    tones: ['humor'],
    shorts: 1,
  },
];

/** 4개 세션의 시각표. 합계 24개, 22시대가 최다가 되도록 배치. */
const TIMELINE: string[] = [
  // S1 출근길 3개
  '08:12', '08:16', '08:20',
  // S2 점심 5개
  '12:40', '12:44', '12:48', '12:52', '12:58',
  // S3 저녁 4개
  '19:05', '19:11', '19:17', '19:22',
  // S4 밤 12개 (22시대 10개 + 23시대 2개)
  '22:10', '22:15', '22:20', '22:25', '22:30',
  '22:35', '22:41', '22:46', '22:51', '22:57',
  '23:01', '23:05',
];

function buildEvents(): ViewEventRow[] {
  const flat: Omit<ViewEventRow, 'watched_at'>[] = [];

  for (const s of SPECS) {
    s.tones.forEach((tone, i) => {
      flat.push({
        video_id: `${s.channel_id}_v${i + 1}`,
        channel_id: s.channel_id,
        channel_name: s.channel_name,
        is_short: i < s.shorts,
        analyzed: true,
        category_slug: s.slug,
        category_name_ko: s.name_ko,
        category_emoji: s.emoji,
        emotion_tone: tone,
      });
    });
  }

  if (flat.length !== TIMELINE.length) {
    throw new Error(`영상 ${flat.length}개 vs 시각 ${TIMELINE.length}개 — 개수가 맞지 않습니다`);
  }

  // 채널이 하루 종일 섞여 나오도록 인터리브한다.
  const order = [...flat.keys()].sort((a, b) => (a * 7) % flat.length - (b * 7) % flat.length);
  return order.map((idx, i) => ({ ...flat[idx], watched_at: kst(D, TIMELINE[i]) }));
}

const events = buildEvents();

// 11개 채널 중 8개는 전에 본 적 있음 → 신규 3
const priorChannelIds = new Set(SPECS.slice(0, 8).map((s) => s.channel_id));

const stats = computeReceiptStats({
  receiptNo: 1,
  receiptDate: D,
  events,
  interests: ['dev', 'music'],
  priorChannelIds,
  note: '오늘은 배움에 가장 많이 눈길이 갔어요.',
  generatedAt: new Date('2026-09-11T03:12:00+09:00'),
});

// ── B 시안 숫자와 대조 ────────────────────────────────────────
const expectations: Array<[string, unknown, unknown]> = [
  ['기록된 영상', stats.totals.total_videos, 24],
  ['분석된 영상(톤)', stats.totals.toned_videos, 24],
  ['시청 세션', stats.sessions.count, 4],
  ['피크 시간대', stats.sessions.peak_hour, 22],
  ['관심사 일치 분자', stats.interest_match.matched, 18],
  ['관심사 일치율', stats.interest_match.pct, 75],
  ['카테고리 줄 수', stats.categories.length, 3],
  ['기술·개발 개수', stats.categories[0].count, 12],
  ['기술·개발 %', stats.categories[0].pct, 50],
  ['감정 줄 수', stats.emotions.length, 7],
  ['정보전달', stats.emotions[0].count, 10],
  ['힐링', stats.emotions[1].count, 5],
  ['유머', stats.emotions[2].count, 4],
  ['동기부여', stats.emotions[3].count, 3],
  ['자극적', stats.emotions[4].count, 2],
  ['Top1 채널', stats.top_channels[0].channel_name, '매일 배우는 개발'],
  ['Top1 개수', stats.top_channels[0].count, 6],
  ['Top2 개수', stats.top_channels[1].count, 5],
  ['Top3 개수', stats.top_channels[2].count, 3],
  ['고유 채널', stats.channel_diversity.unique_channels, 11],
  ['신규 채널', stats.channel_diversity.new_channels, 3],
  ['재방문 채널', stats.channel_diversity.repeat_channels, 8],
  ['카테고리 % 합', stats.categories.reduce((a, c) => a + c.pct, 0), 100],
  ['감정 % 합', stats.emotions.reduce((a, e) => a + e.pct, 0), 100],
];

let failed = 0;
for (const [label, actual, expected] of expectations) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(16)} ${String(actual).padEnd(22)} (기대 ${expected})`);
}

if (failed > 0) {
  console.error(`\n❌ ${failed}건 불일치 — 목 데이터를 쓰지 않습니다`);
  process.exit(1);
}

const out = resolve(process.cwd(), 'docs/contracts/receipt-stats.example.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(stats, null, 2) + '\n', 'utf8');
console.log(`\n✅ 전체 일치 — ${out} 생성`);
