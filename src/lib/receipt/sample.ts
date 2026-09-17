import type { ReceiptStats } from './types';

/**
 * 랜딩에 노출되는 영수증.
 *
 * ⚠️ 목업이 아닙니다. 팀원(A)의 2026-09-13 실제 유튜브 시청 기록 94편을
 * Takeout → YouTube Data API → Claude 분류 → computeReceiptStats 를
 * 전부 통과시켜 나온 결과를 그대로 옮겨온 값입니다.
 *
 * 왜 DB 조회가 아니라 하드코딩인가:
 * 심사 기간 동안 이 화면은 무조건 떠야 합니다. DB·API 키·LLM 중 하나라도
 * 죽으면 영수증이 안 나오는 구조를 심사용 첫 화면에 두지 않습니다.
 * 런타임 의존성 0, 비용 0.
 *
 * 값을 갱신하려면 POST /api/receipts/generate 응답의 stats 를 그대로 붙여넣으십시오.
 * 손으로 숫자를 고치지 마십시오 — 퍼센트 합(100)과 count 합계가 깨집니다.
 */
export const sampleReceipt: ReceiptStats = {
  version: 1,
  receipt_no: 1,
  receipt_date: '2026-09-13',
  generated_at: '2026-09-16T13:46:04+09:00',
  totals: {
    total_videos: 94,
    analyzed_videos: 94,
    toned_videos: 80,
    shorts_count: 80,
    longform_count: 14,
    unknown_length_count: 0,
  },
  sessions: {
    count: 4,
    peak_hour: 13,
    longest: {
      start_ts: '2026-09-13T12:24:23+09:00',
      end_ts: '2026-09-13T14:15:15+09:00',
      count: 77,
    },
    list: [
      { start_ts: '2026-09-13T12:24:23+09:00', end_ts: '2026-09-13T14:15:15+09:00', count: 77 },
      { start_ts: '2026-09-13T15:19:25+09:00', end_ts: '2026-09-13T15:27:02+09:00', count: 4 },
      { start_ts: '2026-09-13T23:45:10+09:00', end_ts: '2026-09-13T23:51:41+09:00', count: 9 },
      { start_ts: '2026-09-14T00:35:09+09:00', end_ts: '2026-09-14T00:36:39+09:00', count: 4 },
    ],
  },
  interest_match: { matched: 74, total: 94, pct: 79 },
  categories: [
    { slug: 'humor', name_ko: '유머', emoji: '😂', count: 30, pct: 32 },
    { slug: 'gaming', name_ko: '게임', emoji: '🎮', count: 24, pct: 25 },
    { slug: 'other', name_ko: '기타', emoji: '📦', count: 12, pct: 13 },
    { slug: 'sports', name_ko: '스포츠', emoji: '⚽', count: 11, pct: 12 },
    { slug: 'fitness', name_ko: '운동', emoji: '💪', count: 9, pct: 10 },
    { slug: 'cooking', name_ko: '요리', emoji: '🍳', count: 3, pct: 3 },
    { slug: 'music', name_ko: '음악', emoji: '🎵', count: 2, pct: 2 },
    { slug: 'economy', name_ko: '경제', emoji: '📈', count: 1, pct: 1 },
    { slug: 'news', name_ko: '뉴스', emoji: '📰', count: 1, pct: 1 },
    { slug: 'study', name_ko: '공부', emoji: '📚', count: 1, pct: 1 },
  ],
  emotions: [
    { tone: 'humor', label_ko: '유머', count: 37, pct: 46 },
    { tone: 'informational', label_ko: '정보전달', count: 18, pct: 23 },
    { tone: 'stimulating', label_ko: '자극적', count: 16, pct: 20 },
    { tone: 'inspiring', label_ko: '동기부여', count: 7, pct: 9 },
    { tone: 'healing', label_ko: '힐링', count: 2, pct: 2 },
    { tone: 'anger', label_ko: '분노', count: 0, pct: 0 },
    { tone: 'sad', label_ko: '슬픔', count: 0, pct: 0 },
  ],
  top_channels: [
    { rank: 1, channel_id: 'UCb_1LNvXigeTQO4n89J-aKw', channel_name: '롤드비', count: 4 },
    { rank: 2, channel_id: 'UCEdixbN7er9w3--3v3ResOQ', channel_name: '용쥬르이용주', count: 3 },
    { rank: 3, channel_id: 'UCHFmGZ7iidEFFdc8CWBz0sA', channel_name: '헤이즈', count: 3 },
  ],
  channel_diversity: { unique_channels: 77, new_channels: 47, repeat_channels: 30 },
  title: {
    slug: 'humor',
    emoji: '🎪',
    label: '웃음 페스티벌 단골',
    tags: ['쇼츠 급행열차', '토끼굴 여행자', '취향 정조준'],
  },
  note: '한 번에 77편을 연속으로 봤어요.',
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
  title: null,
  note: null,
};
