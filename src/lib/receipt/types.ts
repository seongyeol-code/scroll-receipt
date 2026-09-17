/**
 * receipts.stats (jsonb) 계약 타입.
 * 계약 문서: docs/contracts/receipt-stats.md
 *
 * ⚠️ receipts.stats 는 스냅샷이다. 과거에 생성된 영수증은 과거 구조를 그대로 갖고 있다.
 *    구조를 바꿀 때는 STATS_VERSION 을 올리고, 프론트는 version 으로 분기해야 한다.
 */

export const STATS_VERSION = 1;

/** videos.emotion_tone CHECK 제약과 동일한 7개. 순서는 UI 기본 정렬과 무관. */
export const EMOTION_TONES = [
  'informational',
  'stimulating',
  'humor',
  'healing',
  'anger',
  'sad',
  'inspiring',
] as const;

export type EmotionTone = (typeof EMOTION_TONES)[number];

/** 영수증에 찍히는 한국어 라벨. B 시안 문구와 1:1. */
export const EMOTION_LABEL_KO: Record<EmotionTone, string> = {
  informational: '정보전달',
  stimulating: '자극적',
  humor: '유머',
  healing: '힐링',
  anger: '분노',
  sad: '슬픔',
  inspiring: '동기부여',
};

export interface CategoryStat {
  slug: string;
  name_ko: string;
  /** 영수증 본문에서는 쓰지 않을 수 있다. 공유 PNG 용도. null 가능. */
  emoji: string | null;
  count: number;
  /** 정수. categories 배열 전체의 pct 합은 항상 정확히 100 (영상 0개면 배열이 빈다). */
  pct: number;
}

export interface EmotionStat {
  tone: EmotionTone;
  label_ko: string;
  count: number;
  /** 분모는 totals.toned_videos. 배열 전체 합은 100 (톤 판정 0개면 전부 0). */
  pct: number;
}

export interface ChannelStat {
  rank: number;
  channel_id: string | null;
  channel_name: string;
  count: number;
}

export interface SessionStat {
  /** ISO 8601, KST 오프셋 포함 */
  start_ts: string;
  end_ts: string;
  count: number;
}

/**
 * 영수증 칭호. 관심사 × 감정 톤으로 정하고, 행동 축은 태그로 붙는다.
 * 규칙과 문구는 src/lib/receipt/title.ts 에 있다.
 */
export interface ReceiptTitle {
  /** 캐릭터 이미지 파일명에 쓰는 키. categories.slug 또는 'multiverse' */
  slug: string;
  emoji: string;
  /** "웃음 페스티벌 단골", "분석하는 코드 연금술사" */
  label: string;
  /** 행동 축 태그. 0~3개. 조건을 못 채우면 빈 배열이다. */
  tags: string[];
}

export interface ReceiptStats {
  /** 스키마 버전. 프론트는 이 값으로 분기한다. */
  version: number;

  /** 해당 사용자의 N번째 영수증. 영수증 상단 "#0001" 표기용. */
  receipt_no: number;
  /** YYYY-MM-DD (KST, 04:00 경계 — 계약 문서 3장 참조) */
  receipt_date: string;
  /** 이 스냅샷을 만든 시각. ISO 8601 KST */
  generated_at: string;

  totals: {
    /** 그날 기록된 영상 수. "기록된 영상 24개" */
    total_videos: number;
    /** LLM 분석이 끝난 영상 수 (videos.analyzed_at IS NOT NULL) */
    analyzed_videos: number;
    /**
     * 감정 톤이 판정된 영상 수. emotions 배열의 분모다.
     * 분석은 됐지만 톤을 확정하지 못한 영상(emotion_tone NULL)이 있으므로
     * analyzed_videos 와 다를 수 있다.
     * B 시안의 "분석된 영상 24개 기준" 캡션은 이 값을 쓴다.
     */
    toned_videos: number;
    shorts_count: number;
    longform_count: number;
    /** duration 을 알 수 없는 영상 (라이브 스트림 등). shorts/longform 어느 쪽도 아니다. */
    unknown_length_count: number;
  };

  sessions: {
    count: number;
    /** 0–23 (KST). 영상이 없으면 null. 동점이면 이른 시각. */
    peak_hour: number | null;
    /**
     * 가장 많은 영상을 본 세션. 영상이 없으면 null. 동점이면 이른 세션.
     *
     * 실데이터에서 이 값이 영수증의 핵심 숫자로 드러났다:
     * 어떤 하루는 94편 중 77편이 한 세션(110분)에 몰려 있었다.
     * "세션 4회" 만 보여주면 그 사실이 사라진다.
     */
    longest: SessionStat | null;
    list: SessionStat[];
  };

  interest_match: {
    /** 관심사와 일치한 영상 수. "18 / 24개" 의 18 */
    matched: number;
    /** 분모. totals.total_videos 와 같다. "18 / 24개" 의 24 */
    total: number;
    /** 정수 퍼센트. "관심사 일치도 75%" */
    pct: number;
  };

  /** count 내림차순. count 0 인 카테고리는 포함하지 않는다. */
  categories: CategoryStat[];

  /** 항상 7개 전부. count 0 도 포함한다 (B 시안이 "분노 0개" 줄을 유지함). count 내림차순. */
  emotions: EmotionStat[];

  /** 상위 3개. 동점이면 이름 가나다순. */
  top_channels: ChannelStat[];

  channel_diversity: {
    unique_channels: number;
    /** 이 영수증 날짜 이전 기록에 없던 채널 수 */
    new_channels: number;
    repeat_channels: number;
  };

  /**
   * 칭호. 영상이 없는 날은 null.
   *
   * 선택 필드인 이유: 이미 저장된 v1 영수증에는 이 값이 없다. STATS_VERSION 을
   * 올리면 프론트의 버전 분기가 기존 영수증을 전부 "표시할 수 없음" 으로
   * 떨어뜨린다. 필드를 더하는 것은 하위 호환이므로 버전은 1 을 유지한다.
   */
  title?: ReceiptTitle | null;

  /** TODAY'S NOTE. LLM 생성, 30자 이내. 생성 실패 시 null. */
  note: string | null;
}
