// UI contract from the team context. Final API shape must be confirmed with A.
export type ReceiptStats = {
  total_videos: number;
  shorts_count: number;
  longform_count: number;
  sessions: { start_ts: string; end_ts: string; count: number }[];
  categories: {
    slug: string;
    name_ko: string;
    emoji: string;
    count: number;
    pct: number;
  }[];
  top_channels: { channel_name: string; count: number }[];
  new_channels_count: number;
  repeat_channels_count: number;
  interest_match_pct: number;
};

export const sampleReceipt: ReceiptStats = {
  total_videos: 24,
  shorts_count: 18,
  longform_count: 6,
  sessions: [
    {
      start_ts: '2026-09-10T08:00:00+09:00',
      end_ts: '2026-09-10T08:12:00+09:00',
      count: 4,
    },
    {
      start_ts: '2026-09-10T12:00:00+09:00',
      end_ts: '2026-09-10T12:20:00+09:00',
      count: 5,
    },
    {
      start_ts: '2026-09-10T18:00:00+09:00',
      end_ts: '2026-09-10T18:10:00+09:00',
      count: 3,
    },
    {
      start_ts: '2026-09-10T22:00:00+09:00',
      end_ts: '2026-09-10T22:40:00+09:00',
      count: 12,
    },
  ],
  categories: [
    { slug: 'dev', name_ko: '개발', emoji: '💻', count: 12, pct: 50 },
    { slug: 'music', name_ko: '음악', emoji: '🎵', count: 6, pct: 25 },
    { slug: 'other', name_ko: '기타', emoji: '📌', count: 6, pct: 25 },
  ],
  top_channels: [{ channel_name: '샘플 개발 채널', count: 6 }],
  new_channels_count: 3,
  repeat_channels_count: 5,
  interest_match_pct: 75,
};
