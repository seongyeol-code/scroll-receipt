import { distributePercent, ratioPercent } from './percent';
import { computeReceiptStats, receiptDateFor, receiptWindow, type ViewEventRow } from './computeStats';

let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  const ok = a === e;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${a}\n        exp ${e}`}`);
}

console.log('── 퍼센트 분배 (최대잔여법) ──');
// 독립 반올림이면 33+33+33=99 로 깨지는 케이스
check('3등분 합계 100', distributePercent([1, 1, 1]).reduce((a, b) => a + b, 0), 100);
check('3등분 값', distributePercent([1, 1, 1]), [34, 33, 33]);
// 47편 실데이터 형태
check('47편 합계 100', distributePercent([15, 14, 9, 6, 3]).reduce((a, b) => a + b, 0), 100);
check('7분할 합계 100', distributePercent([10, 5, 4, 3, 2, 0, 0]).reduce((a, b) => a + b, 0), 100);
check('7분할 값', distributePercent([10, 5, 4, 3, 2, 0, 0]), [42, 21, 17, 12, 8, 0, 0]);
check('전부 0', distributePercent([0, 0, 0]), [0, 0, 0]);
check('빈 배열', distributePercent([]), []);
check('단일 항목은 100', distributePercent([7]), [100]);
check('ratioPercent 분모 0', ratioPercent(0, 0), 0);
check('ratioPercent 18/24', ratioPercent(18, 24), 75);

console.log('\n── 04시 날짜 경계 ──');
check('09-10 23:50 → 09-10', receiptDateFor('2026-09-10T23:50:00+09:00'), '2026-09-10');
check('09-11 01:30 → 09-10 (새벽은 전날)', receiptDateFor('2026-09-11T01:30:00+09:00'), '2026-09-10');
check('09-11 03:59 → 09-10', receiptDateFor('2026-09-11T03:59:00+09:00'), '2026-09-10');
check('09-11 04:00 → 09-11', receiptDateFor('2026-09-11T04:00:00+09:00'), '2026-09-11');
// UTC 16:30Z = KST 09-11 01:30 → 04시 경계상 09-10 영수증
check('UTC 입력도 KST 로 해석', receiptDateFor('2026-09-10T16:30:00Z'), '2026-09-10');
// UTC 19:30Z = KST 09-11 04:30 → 경계를 넘었으므로 09-11 영수증
check('UTC 입력 경계 직후', receiptDateFor('2026-09-10T19:30:00Z'), '2026-09-11');

function ev(hhmm: string, over: Partial<ViewEventRow> = {}): ViewEventRow {
  return {
    video_id: `v_${hhmm}`,
    watched_at: new Date(`2026-09-10T${hhmm}:00+09:00`).toISOString(),
    channel_id: 'UC_a',
    channel_name: 'A채널',
    is_short: true,
    analyzed: true,
    category_slug: 'dev',
    category_name_ko: '기술 · 개발',
    category_emoji: '💻',
    emotion_tone: 'informational',
    ...over,
  };
}

const base = {
  receiptNo: 1,
  receiptDate: '2026-09-10',
  interests: ['dev'],
  priorChannelIds: new Set<string>(),
  note: null,
  generatedAt: new Date('2026-09-11T03:00:00+09:00'),
};

console.log('\n── receiptWindow (receiptDateFor 의 역함수) ──');
const w = receiptWindow('2026-09-13');
check('시작 = 09-13 04:00 KST', w.startIso, '2026-09-12T19:00:00.000Z');
check('끝 = 09-14 04:00 KST', w.endIso, '2026-09-13T19:00:00.000Z');
// 구간 경계가 receiptDateFor 와 정확히 맞물리는지 왕복 검증
check('시작 시각은 그 날짜에 속함', receiptDateFor(w.startIso), '2026-09-13');
check('끝 1ms 전도 그 날짜', receiptDateFor(new Date(Date.parse(w.endIso) - 1).toISOString()), '2026-09-13');
check('끝 시각은 다음 날짜', receiptDateFor(w.endIso), '2026-09-14');
let threw = false;
try { receiptWindow('아무거나'); } catch { threw = true; }
check('잘못된 날짜는 예외', threw, true);

console.log('\n── 세션 분할 (간격 30분 초과) ──');
const s1 = computeReceiptStats({ ...base, events: [ev('10:00'), ev('10:29'), ev('10:58')] });
check('29분 간격은 한 세션', s1.sessions.count, 1);

const s2 = computeReceiptStats({ ...base, events: [ev('10:00'), ev('10:31')] });
check('31분 간격은 두 세션', s2.sessions.count, 2);

const s3 = computeReceiptStats({ ...base, events: [ev('10:00'), ev('10:30')] });
check('정확히 30분은 한 세션', s3.sessions.count, 1);

const s4 = computeReceiptStats({
  ...base,
  events: [ev('23:00'), ev('10:00'), ev('10:05')], // 입력 순서가 뒤섞여도
});
check('입력 순서 무관하게 정렬', s4.sessions.count, 2);
check('세션 시각은 KST 표기', s4.sessions.list[0].start_ts, '2026-09-10T10:00:00+09:00');

console.log('\n── 최장 세션 ──');
const L = computeReceiptStats({
  ...base,
  events: [ev('10:00'), ev('11:00'), ev('11:05'), ev('11:10'), ev('20:00')],
});
check('세션 3개', L.sessions.count, 3);
check('최장 세션 편수', L.sessions.longest?.count, 3);
check('최장 세션 시작', L.sessions.longest?.start_ts, '2026-09-10T11:00:00+09:00');
const tie = computeReceiptStats({ ...base, events: [ev('10:00'), ev('20:00')] });
check('동점이면 이른 세션', tie.sessions.longest?.start_ts, '2026-09-10T10:00:00+09:00');
check('빈 영수증은 null', computeReceiptStats({ ...base, events: [] }).sessions.longest, null);

console.log('\n── peak_hour ──');
const p1 = computeReceiptStats({
  ...base,
  events: [ev('09:00'), ev('09:10'), ev('22:00'), ev('22:10'), ev('22:20')],
});
check('최다 시간대', p1.sessions.peak_hour, 22);

const p2 = computeReceiptStats({ ...base, events: [ev('09:00'), ev('22:00')] });
check('동점이면 이른 시각', p2.sessions.peak_hour, 9);

console.log('\n── 빈 영수증 ──');
const empty = computeReceiptStats({ ...base, events: [] });
check('total 0', empty.totals.total_videos, 0);
check('peak_hour null', empty.sessions.peak_hour, null);
check('세션 0', empty.sessions.count, 0);
check('카테고리 빈 배열', empty.categories, []);
check('감정은 7줄 유지', empty.emotions.length, 7);
check('감정 전부 0%', empty.emotions.every((e) => e.pct === 0 && e.count === 0), true);
check('일치율 0 (0으로 나누기 방지)', empty.interest_match.pct, 0);
check('Top 채널 빈 배열', empty.top_channels, []);

console.log('\n── 분류 실패 / 미상 길이 ──');
const messy = computeReceiptStats({
  ...base,
  events: [
    ev('10:00', { category_slug: null, category_name_ko: null, emotion_tone: null, analyzed: false }),
    ev('10:05', { is_short: null }), // 라이브 스트림
    ev('10:10'),
  ],
});
check('미분류는 other 로 흡수', messy.categories.some((c) => c.slug === 'other'), true);
check('카테고리 % 합 100', messy.categories.reduce((a, c) => a + c.pct, 0), 100);
check('analyzed_videos', messy.totals.analyzed_videos, 2);
check('toned_videos', messy.totals.toned_videos, 2);
check('길이 미상은 shorts/longform 어디에도 없음', messy.totals.unknown_length_count, 1);
check(
  'shorts+longform+unknown = total',
  messy.totals.shorts_count + messy.totals.longform_count + messy.totals.unknown_length_count,
  messy.totals.total_videos,
);
check('미분류는 관심사 일치에서 제외', messy.interest_match.matched, 2);

console.log('\n── 채널 신규/재방문 ──');
const ch = computeReceiptStats({
  ...base,
  priorChannelIds: new Set(['UC_a']),
  events: [ev('10:00', { channel_id: 'UC_a' }), ev('10:05', { channel_id: 'UC_b', channel_name: 'B채널' })],
});
check('고유 채널 2', ch.channel_diversity.unique_channels, 2);
check('신규 1', ch.channel_diversity.new_channels, 1);
check('재방문 1', ch.channel_diversity.repeat_channels, 1);

console.log(failed === 0 ? '\n✅ 전체 통과' : `\n❌ ${failed}건 실패`);
process.exit(failed === 0 ? 0 : 1);
