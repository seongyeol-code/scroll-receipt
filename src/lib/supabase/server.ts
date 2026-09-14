import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { requireSupabasePublicEnv } from '@/lib/env';
import type { Database } from './database.types';

/**
 * 서버 컴포넌트 · Route Handler 용 Supabase 클라이언트.
 *
 * Next 16 주의사항:
 * - `cookies()` 는 Promise 다. 반드시 await. (15에서 허용되던 동기 접근은 16에서 제거됨)
 * - 쿠키 어댑터는 getAll / setAll 만 쓴다. 개별 get/set/remove 는 지원 중단.
 *
 * anon key + 사용자 세션 쿠키를 쓰므로 RLS 가 그대로 적용된다.
 * RLS 를 우회해야 하는 벌크 작업은 createSupabaseAdminClient 를 쓸 것.
 */
export async function createSupabaseServerClient() {
  const { url, anonKey } = requireSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // 서버 컴포넌트에서는 쿠키 쓰기가 막혀 있다.
          // 세션 갱신은 proxy(구 middleware)가 담당하므로 여기서는 무시해도 된다.
        }
      },
    },
  });
}
