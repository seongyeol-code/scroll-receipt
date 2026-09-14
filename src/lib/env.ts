/**
 * 공개 환경변수. 브라우저 번들에 포함되어도 안전한 값만 둔다.
 *
 * ⚠️ process.env 접근은 반드시 리터럴 멤버 접근이어야 한다.
 *    Next 는 빌드 시 `process.env.NEXT_PUBLIC_X` 문자열을 통째로 치환하므로
 *    process.env[name] 같은 동적 접근은 클라이언트에서 undefined 가 된다.
 *
 * 서버 전용 키(SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, YOUTUBE_API_KEY)는
 * 이 파일에 두지 않는다. 각 서버 모듈에서 직접 읽는다.
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

/**
 * Supabase 가 키 이름을 PUBLISHABLE_KEY 로 바꿨지만 기존 ANON_KEY 도 계속 동작한다.
 * 프로젝트 생성 시점에 따라 둘 중 하나만 있을 수 있어 양쪽을 모두 지원한다.
 */
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function requireSupabasePublicEnv(): { url: string; anonKey: string } {
  if (!SUPABASE_URL) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL 이 설정되지 않았습니다 (.env.local 확인)');
  }
  if (!SUPABASE_ANON_KEY) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_ANON_KEY (또는 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) 가 설정되지 않았습니다',
    );
  }
  return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY };
}
