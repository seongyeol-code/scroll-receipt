import { parseIso8601Duration } from './duration';
import {
  YouTubeApiError,
  YouTubeQuotaExceededError,
  type FetchVideosResult,
  type YouTubeVideoMeta,
} from './types';

const API_URL = 'https://www.googleapis.com/youtube/v3/videos';

/** videos.list 가 한 번에 받는 최대 ID 수. API 하드 리밋. */
const MAX_IDS_PER_REQUEST = 50;

/** description 저장 길이 상한. LLM 입력은 여기서 다시 400자로 자른다. */
const DESCRIPTION_MAX_CHARS = 2000;

interface YouTubeApiItem {
  id: string;
  snippet?: {
    title?: string;
    channelId?: string;
    channelTitle?: string;
    description?: string;
    publishedAt?: string;
  };
  contentDetails?: { duration?: string };
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function requestBatch(ids: string[], apiKey: string): Promise<YouTubeApiItem[]> {
  const url = new URL(API_URL);
  url.searchParams.set('part', 'snippet,contentDetails');
  url.searchParams.set('id', ids.join(','));
  url.searchParams.set('maxResults', String(MAX_IDS_PER_REQUEST));
  url.searchParams.set('key', apiKey);

  const MAX_ATTEMPTS = 3;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });

    if (res.ok) {
      const json = (await res.json()) as { items?: YouTubeApiItem[] };
      return json.items ?? [];
    }

    const body = await res.text();

    // 403 은 쿼터 초과 / 키 제한 둘 다 쓴다. 본문으로 구분한다.
    if (res.status === 403) {
      if (body.includes('quotaExceeded') || body.includes('dailyLimitExceeded')) {
        throw new YouTubeQuotaExceededError();
      }
      // 키 제한(referrer/IP)·API 비활성화는 재시도해도 소용없다.
      throw new YouTubeApiError('YouTube API 접근이 거부되었습니다', 403, body);
    }

    // 400 = 잘못된 ID 형식 등. 재시도 무의미.
    if (res.status === 400) {
      throw new YouTubeApiError('YouTube API 요청이 잘못되었습니다', 400, body);
    }

    // 429 / 5xx 만 재시도한다.
    lastError = new YouTubeApiError(`YouTube API 오류 (${res.status})`, res.status, body);
    if (attempt < MAX_ATTEMPTS) await sleep(500 * 2 ** (attempt - 1));
  }

  throw lastError ?? new Error('YouTube API 요청 실패');
}

function toVideoMeta(item: YouTubeApiItem): YouTubeVideoMeta | null {
  const title = item.snippet?.title;
  // videos.title 은 NOT NULL. 제목 없는 응답은 버린다.
  if (!item.id || !title) return null;

  const description = item.snippet?.description ?? null;

  return {
    id: item.id,
    title,
    channel_id: item.snippet?.channelId ?? null,
    channel_name: item.snippet?.channelTitle ?? null,
    duration_seconds: parseIso8601Duration(item.contentDetails?.duration),
    description: description ? description.slice(0, DESCRIPTION_MAX_CHARS) : null,
    published_at: item.snippet?.publishedAt ?? null,
  };
}

/**
 * video ID 목록의 메타데이터를 50개씩 배치 조회한다.
 *
 * - 중복 ID 는 제거된다.
 * - 삭제·비공개 영상은 응답에 아예 없으므로 missingIds 로 반환된다.
 * - 쿼터: videos.list 는 요청당 1 유닛. 기본 일일 한도 10,000 유닛이므로
 *   이론상 하루 500,000 영상까지 조회 가능하다. 병목은 쿼터가 아니다.
 */
export async function fetchVideoMetadata(
  videoIds: string[],
  apiKey: string,
): Promise<FetchVideosResult> {
  if (!apiKey) throw new Error('YOUTUBE_API_KEY 가 설정되지 않았습니다');

  const uniqueIds = [...new Set(videoIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { videos: [], missingIds: [], quotaUnitsUsed: 0 };
  }

  const videos: YouTubeVideoMeta[] = [];
  const found = new Set<string>();
  let quotaUnitsUsed = 0;

  for (const batch of chunk(uniqueIds, MAX_IDS_PER_REQUEST)) {
    const items = await requestBatch(batch, apiKey);
    quotaUnitsUsed += 1;

    for (const item of items) {
      const meta = toVideoMeta(item);
      if (!meta) continue;
      videos.push(meta);
      found.add(meta.id);
    }
  }

  return {
    videos,
    missingIds: uniqueIds.filter((id) => !found.has(id)),
    quotaUnitsUsed,
  };
}
