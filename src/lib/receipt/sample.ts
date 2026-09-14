import type { ReceiptStats } from './types';

/**
 * 디자인·개발용 샘플 영수증.
 *
 * ⚠️ 손으로 수정하지 마십시오.
 * `docs/contracts/receipt-stats.example.json` 과 동일한 값이며,
 * 그 파일은 `npx tsx scripts/build-receipt-mock.ts` 가 실제 계산 함수
 * (computeReceiptStats)를 통과시켜 생성합니다.
 * 값을 바꿔야 하면 스크립트를 고쳐 다시 생성한 뒤 여기에 반영하십시오.
 */
export const sampleReceipt: ReceiptStats = {
  version: 1,
  receipt_no: 1,
  receipt_date: '2026-09-10',
  generated_at: '2026-09-11T03:12:00+09:00',
  totals: {
    total_videos: 24,
    analyzed_videos: 24,
    toned_videos: 24,
    shorts_count: 20,
    longform_count: 4,
    unknown_length_count: 0,
  },
  sessions: {
    count: 4,
    peak_hour: 22,
    longest: {
      start_ts: '2026-09-10T22:10:00+09:00',
      end_ts: '2026-09-10T23:05:00+09:00',
      count: 12,
    },
    list: [
      { start_ts: '2026-09-10T08:12:00+09:00', end_ts: '2026-09-10T08:20:00+09:00', count: 3 },
      { start_ts: '2026-09-10T12:40:00+09:00', end_ts: '2026-09-10T12:58:00+09:00', count: 5 },
      { start_ts: '2026-09-10T19:05:00+09:00', end_ts: '2026-09-10T19:22:00+09:00', count: 4 },
      { start_ts: '2026-09-10T22:10:00+09:00', end_ts: '2026-09-10T23:05:00+09:00', count: 12 },
    ],
  },
  interest_match: { matched: 18, total: 24, pct: 75 },
  categories: [
    { slug: 'dev', name_ko: '기술 · 개발', emoji: '💻', count: 12, pct: 50 },
    { slug: 'music', name_ko: '음악', emoji: '🎧', count: 6, pct: 25 },
    { slug: 'other', name_ko: '일상 · 기타', emoji: '🌿', count: 6, pct: 25 },
  ],
  emotions: [
    { tone: 'informational', label_ko: '정보전달', count: 10, pct: 42 },
    { tone: 'healing', label_ko: '힐링', count: 5, pct: 21 },
    { tone: 'humor', label_ko: '유머', count: 4, pct: 17 },
    { tone: 'inspiring', label_ko: '동기부여', count: 3, pct: 12 },
    { tone: 'stimulating', label_ko: '자극적', count: 2, pct: 8 },
    { tone: 'anger', label_ko: '분노', count: 0, pct: 0 },
    { tone: 'sad', label_ko: '슬픔', count: 0, pct: 0 },
  ],
  top_channels: [
    { rank: 1, channel_id: 'UC_dev_daily', channel_name: '매일 배우는 개발', count: 6 },
    { rank: 2, channel_id: 'UC_playlist', channel_name: '오늘의 플레이리스트', count: 5 },
    { rank: 3, channel_id: 'UC_study_habit', channel_name: '작은 공부 습관', count: 3 },
  ],
  channel_diversity: { unique_channels: 11, new_channels: 3, repeat_channels: 8 },
  note: '오늘은 배움에 가장 많이 눈길이 갔어요.',
};

/** 영상이 하나도 없는 날. 빈 상태 UI 확인용. */
export const emptyReceipt: ReceiptStats = {
  version: 1,
  receipt_no: 2,
  receipt_date: '2026-09-11',
  generated_at: '2026-09-12T03:00:00+09:00',
  totals: {
    total_videos: 0,
    analyzed_videos: 0,
    toned_videos: 0,
    shorts_count: 0,
    longform_count: 0,
    unknown_length_count: 0,
  },
  sessions: { count: 0, peak_hour: null, longest: null, list: [] },
  interest_match: { matched: 0, total: 0, pct: 0 },
  categories: [],
  emotions: [
    { tone: 'informational', label_ko: '정보전달', count: 0, pct: 0 },
    { tone: 'stimulating', label_ko: '자극적', count: 0, pct: 0 },
    { tone: 'humor', label_ko: '유머', count: 0, pct: 0 },
    { tone: 'healing', label_ko: '힐링', count: 0, pct: 0 },
    { tone: 'anger', label_ko: '분노', count: 0, pct: 0 },
    { tone: 'sad', label_ko: '슬픔', count: 0, pct: 0 },
    { tone: 'inspiring', label_ko: '동기부여', count: 0, pct: 0 },
  ],
  top_channels: [],
  channel_diversity: { unique_channels: 0, new_channels: 0, repeat_channels: 0 },
  note: null,
};
