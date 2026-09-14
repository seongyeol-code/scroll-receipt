/** videos 테이블에 넣기 직전 형태. 컬럼명은 DB 스키마와 1:1. */
export interface YouTubeVideoMeta {
  /** videos.id — YouTube video ID */
  id: string;
  /** videos.title — NOT NULL */
  title: string;
  /** videos.channel_id */
  channel_id: string | null;
  /** videos.channel_name */
  channel_name: string | null;
  /**
   * videos.duration_seconds
   * null = 라이브 스트림이거나 duration 파싱 실패.
   * is_short 는 DB GENERATED 컬럼이므로 절대 직접 넣지 않는다.
   */
  duration_seconds: number | null;
  /** videos.description */
  description: string | null;
  /** videos.published_at */
  published_at: string | null;
}

export interface FetchVideosResult {
  /** 성공적으로 조회된 영상 */
  videos: YouTubeVideoMeta[];
  /**
   * 요청했으나 응답에 없던 ID.
   * 삭제·비공개·지역차단 영상. view_events 에 넣으면 FK 위반이므로 반드시 스킵한다.
   */
  missingIds: string[];
  /** 소비한 쿼터 유닛 (videos.list = 요청당 1) */
  quotaUnitsUsed: number;
}

export class YouTubeQuotaExceededError extends Error {
  constructor(message = 'YouTube Data API 일일 쿼터를 초과했습니다') {
    super(message);
    this.name = 'YouTubeQuotaExceededError';
  }
}

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = 'YouTubeApiError';
  }
}
