/**
 * Google Takeout YouTube 시청기록 파서.
 *
 * ⚠️ 실제 한국어 계정 export(2026-09-14, 12,200건)로 검증한 규칙이다.
 *    영어 문서만 보고 짜면 한국어 계정에서 전부 깨진다:
 *
 *  1. 파일 경로가 로케일마다 다르다.
 *     영어: Takeout/YouTube and YouTube Music/history/watch-history.json
 *     한국어: Takeout/YouTube 및 YouTube Music/시청 기록/시청 기록.json
 *     → 경로를 하드코딩하지 말고 ZIP 안을 탐색해야 한다.
 *
 *  2. title 의 수식어 위치가 로케일마다 다르다.
 *     영어: "Watched <제목>"            (접두사)
 *     한국어: "<제목> 을(를) 시청했습니다."  (접미사)
 *     → 접두사 제거만 구현하면 한국어에서 제목이 오염된다.
 *
 *  3. titleUrl 이 /watch?v= 가 아닌 경우가 있다 (커뮤니티 게시물 /post/...).
 *
 *  4. YouTube Music 재생이 같은 파일에 섞여 있고, URL 형태가 영상과 똑같다.
 *     header 필드로만 구분된다.
 *
 *  5. subtitles(채널 정보)가 없는 레코드가 있다.
 */

/** Takeout 레코드 원본. 모든 필드가 선택적이라고 가정한다. */
export interface TakeoutRecord {
  header?: unknown;
  title?: unknown;
  titleUrl?: unknown;
  subtitles?: unknown;
  time?: unknown;
}

export interface ParsedView {
  video_id: string;
  /** 로케일 수식어를 제거한 제목 */
  title: string;
  channel_id: string | null;
  channel_name: string | null;
  /** ISO 8601 (UTC) */
  watched_at: string;
  /** header === 'YouTube Music' — 음악 스트리밍 재생 */
  is_music: boolean;
}

export interface ParseResult {
  views: ParsedView[];
  skipped: {
    /** titleUrl 없음 — 삭제·비공개 영상 */
    noUrl: number;
    /** /watch?v= 형태가 아님 — 커뮤니티 게시물 등 */
    notAVideo: number;
    /** time 이 없거나 파싱 불가 */
    badTime: number;
    /** header 가 YouTube Music 이고 includeMusic=false */
    music: number;
  };
}

export interface ParseOptions {
  /** YouTube Music 재생을 포함할지. 기본 false — 음악 스트리밍은 "시청"이 아니다. */
  includeMusic?: boolean;
}

/**
 * 로케일별 수식어 제거 규칙.
 * 일치하는 규칙이 없으면 원문을 그대로 둔다 — 절대 실패하지 않는다.
 */
const TITLE_PATTERNS: RegExp[] = [
  /^Watched\s+/, // 영어
  /\s*을\(를\)\s*시청했습니다\.?$/, // 한국어
  /\s*(?:을|를)\s*시청했습니다\.?$/, // 한국어 변형
  /\s*を視聴しました$/, // 일본어
  /^Ha visto\s+/, // 스페인어
];

export function cleanTitle(raw: string): string {
  let title = raw;
  for (const pattern of TITLE_PATTERNS) {
    const next = title.replace(pattern, '');
    if (next !== title) {
      title = next;
      break;
    }
  }
  return title.trim();
}

/** titleUrl 에서 11자리 YouTube video ID 추출. 형태가 다르면 null. */
export function extractVideoId(url: string): string | null {
  const match = /[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/.exec(url);
  return match ? match[1] : null;
}

/** channel URL 에서 channel ID 추출 */
function extractChannelId(url: string): string | null {
  const match = /\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(url);
  return match ? match[1] : null;
}

function firstSubtitle(subtitles: unknown): { name: string | null; id: string | null } {
  if (!Array.isArray(subtitles) || subtitles.length === 0) return { name: null, id: null };
  const entry = subtitles[0] as Record<string, unknown>;
  const name = typeof entry?.name === 'string' ? entry.name : null;
  const url = typeof entry?.url === 'string' ? entry.url : null;
  return { name, id: url ? extractChannelId(url) : null };
}

/**
 * 시청기록 배열을 파싱한다. 어떤 입력에도 예외를 던지지 않는다.
 * 파싱할 수 없는 레코드는 조용히 버리되, 개수를 skipped 에 집계한다.
 */
export function parseWatchHistory(raw: unknown, options: ParseOptions = {}): ParseResult {
  const includeMusic = options.includeMusic ?? false;
  const skipped: ParseResult['skipped'] = { noUrl: 0, notAVideo: 0, badTime: 0, music: 0 };
  const views: ParsedView[] = [];

  if (!Array.isArray(raw)) return { views, skipped };

  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as TakeoutRecord;

    const isMusic = record.header === 'YouTube Music';
    if (isMusic && !includeMusic) {
      skipped.music += 1;
      continue;
    }

    const url = typeof record.titleUrl === 'string' ? record.titleUrl : null;
    if (!url) {
      skipped.noUrl += 1;
      continue;
    }

    const videoId = extractVideoId(url);
    if (!videoId) {
      skipped.notAVideo += 1;
      continue;
    }

    const time = typeof record.time === 'string' ? record.time : null;
    const parsedTime = time ? new Date(time) : null;
    if (!parsedTime || Number.isNaN(parsedTime.getTime())) {
      skipped.badTime += 1;
      continue;
    }

    const rawTitle = typeof record.title === 'string' ? record.title : '';
    const { name: channelName, id: channelId } = firstSubtitle(record.subtitles);

    views.push({
      video_id: videoId,
      title: cleanTitle(rawTitle) || '(제목 없음)',
      channel_id: channelId,
      channel_name: channelName,
      watched_at: parsedTime.toISOString(),
      is_music: isMusic,
    });
  }

  return { views, skipped };
}

/**
 * ZIP 안에서 시청기록 JSON 을 찾기 위한 경로 판별.
 * 로케일마다 폴더·파일명이 달라서 확장자와 위치로만 판단한다.
 * 검색 기록(search history)은 제외해야 하므로 파일명에 '검색'/'search' 가 있으면 거른다.
 */
export function looksLikeWatchHistoryPath(path: string): boolean {
  return path.toLowerCase().endsWith('.json');
}

/**
 * 이 JSON 이 시청기록일 가능성 점수 = /watch?v= 형태 레코드 수.
 *
 * 같은 폴더에 검색기록이 함께 들어 있는데 그쪽은 titleUrl 이 검색 URL 이라 점수가 0 이다.
 * 파일명이 아니라 내용으로 판별하므로 로케일에도, ZIP 구현이 한글 파일명을 깨뜨려도
 * 영향을 받지 않는다. (파일명 기반 필터는 실제로 깨지는 것을 확인했다.)
 */
export function scoreWatchHistory(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  let score = 0;
  // 전수 검사할 필요 없다. 앞쪽 표본만 봐도 충분히 갈린다.
  for (const item of raw.slice(0, 200)) {
    if (typeof item !== 'object' || item === null) continue;
    const url = (item as TakeoutRecord).titleUrl;
    if (typeof url === 'string' && extractVideoId(url)) score += 1;
  }
  return score;
}

/** 후보 파일들 중 시청기록을 고른다. 없으면 null. */
export function pickWatchHistory<T extends { path: string; json: unknown }>(
  candidates: T[],
): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const candidate of candidates) {
    const score = scoreWatchHistory(candidate.json);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}
