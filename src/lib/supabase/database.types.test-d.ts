/**
 * 타입 레벨 검증. 런타임 테스트가 아니라 `tsc --noEmit` 으로 돌린다.
 * @ts-expect-error 가 붙은 줄에서 에러가 "발생하지 않으면" 컴파일이 실패한다.
 * 즉 이 파일이 통과한다는 건 잘못된 코드가 실제로 막힌다는 뜻이다.
 */
import type { TablesInsert, TablesUpdate, Tables } from './database.types';

// ── videos.emotion_tone: CHECK 제약 7개만 허용 ──────────────────
const okTone: TablesInsert<'videos'> = { id: 'v1', title: 't', emotion_tone: 'healing' };

// @ts-expect-error LLM 이 허용값 밖 문자열을 뱉으면 컴파일 타임에 막혀야 한다
const badTone: TablesInsert<'videos'> = { id: 'v1', title: 't', emotion_tone: 'excited' };

// ── videos.is_short: GENERATED 컬럼은 쓸 수 없다 ────────────────
// @ts-expect-error is_short 는 duration_seconds 에서 파생된다. 직접 넣으면 안 된다.
const badGenerated: TablesInsert<'videos'> = { id: 'v1', title: 't', is_short: true };

// @ts-expect-error UPDATE 도 마찬가지
const badGeneratedUpdate: TablesUpdate<'videos'> = { is_short: false };

// ── videos.title 은 NOT NULL ───────────────────────────────────
// @ts-expect-error title 없이 INSERT 불가
const missingTitle: TablesInsert<'videos'> = { id: 'v1' };

// ── view_events.source: 3개 값만 ───────────────────────────────
const okSource: TablesInsert<'view_events'> = {
  user_id: 'u', video_id: 'v', watched_at: '2026-09-10T00:00:00Z', source: 'takeout',
};
const badSource: TablesInsert<'view_events'> = {
  user_id: 'u', video_id: 'v', watched_at: '2026-09-10T00:00:00Z',
  // @ts-expect-error 오타나 임의 값은 막힌다
  source: 'youtube',
};

// ── categories 는 애플리케이션에서 쓰기 금지 ────────────────────
// @ts-expect-error Insert 가 never 이므로 어떤 값도 대입할 수 없다
const badCategoryInsert: TablesInsert<'categories'> = { slug: 'x' };

// ── Row 타입은 읽기용으로 정상 동작 ────────────────────────────
function readRow(v: Tables<'videos'>): boolean | null {
  return v.is_short; // GENERATED 컬럼도 읽기는 된다
}

export { okTone, badTone, badGenerated, badGeneratedUpdate, missingTitle, okSource, badSource, badCategoryInsert, readRow };
