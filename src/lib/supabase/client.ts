import { createBrowserClient } from '@supabase/ssr';
import { requireSupabasePublicEnv } from '@/lib/env';
import type { Database } from './database.types';

/**
 * 브라우저(클라이언트 컴포넌트)용 Supabase 클라이언트.
 * anon key 를 쓰므로 RLS 가 적용된다 — 본인 데이터만 접근 가능.
 */
export function createSupabaseBrowserClient() {
  const { url, anonKey } = requireSupabasePublicEnv();
  return createBrowserClient<Database>(url, anonKey);
}
