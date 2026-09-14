/**
 * YouTube contentDetails.duration (ISO 8601) 파싱.
 *
 * 주의: 라이브 스트림/예정 영상은 "P0D"를 반환한다.
 * 이걸 0초로 파싱하면 videos.is_short (duration_seconds <= 60) 가
 * true 로 계산되어 라이브 방송이 전부 Shorts 로 집계된다.
 * 따라서 P0D 는 null 을 반환하고, 호출자는 duration_seconds 를 NULL 로 둔다.
 * (NULL <= 60 은 NULL 이므로 is_short 도 NULL 이 되어 집계에서 자연히 빠진다.)
 */

// P[n]D T [n]H [n]M [n]S  — 초는 소수점을 가질 수 있다 (예: PT1M30.5S)
const ISO8601_DURATION =
  /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

export function parseIso8601Duration(input: string | null | undefined): number | null {
  if (!input) return null;

  const match = ISO8601_DURATION.exec(input.trim());
  if (!match) return null;

  const [, weeks, days, hours, minutes, seconds] = match;

  // T 구간이 통째로 없으면(P0D, P1D 등) 라이브 또는 비정상 값으로 간주한다.
  // 실제 업로드 영상은 항상 T 구간을 가진다 (최소 PT1S).
  if (!hours && !minutes && !seconds) return null;

  const total =
    Number(weeks ?? 0) * 604800 +
    Number(days ?? 0) * 86400 +
    Number(hours ?? 0) * 3600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);

  // 소수점 초는 버린다 (DB 컬럼이 int).
  return Math.floor(total);
}

/** 라이브 스트림/예정 영상 여부. duration 이 P0D 인 경우. */
export function isLiveDuration(input: string | null | undefined): boolean {
  return input?.trim() === 'P0D';
}
