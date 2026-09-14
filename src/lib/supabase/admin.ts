import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '@/lib/env';
import type { Database } from './database.types';

/**
 * service_role 키를 쓰는 관리자 클라이언트. **RLS 를 전부 우회한다.**
 *
 * 쓰는 곳: videos 벌크 UPSERT, LLM 분석 결과 기록처럼 시스템이 수행하는 작업.
 * 쓰면 안 되는 곳: 사용자 요청을 그대로 반영하는 경로. 거기서는 서버 클라이언트를 쓴다.
 *
 * `server-only` 임포트 덕분에 클라이언트 컴포넌트에서 이 파일을 import 하면
 * 빌드가 실패한다 — 키가 브라우저 번들에 실려 나가는 사고를 컴파일 타임에 막는다.
 */
export function createSupabaseAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL 이 설정되지 않았습니다');
  }
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY 가 설정되지 않았습니다 (서버 전용)');
  }

  return createClient<Database>(SUPABASE_URL, serviceRoleKey, {
    auth: {
      // 서버 프로세스에는 로그인 세션이라는 개념이 없다.
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
