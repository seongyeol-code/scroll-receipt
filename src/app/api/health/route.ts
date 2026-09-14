import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

/**
 * 개발 전용 진단 엔드포인트.  GET /api/health
 *
 * 확인하는 것:
 *  1. Next 16 에서 @supabase/ssr 의 쿠키 어댑터(await cookies + getAll/setAll)가 동작하는지
 *  2. anon 클라이언트로 Supabase 에 연결되는지 (RLS 적용 경로)
 *  3. service_role 클라이언트로 연결되는지 (RLS 우회 경로)
 *  4. categories 시드 13개가 실제로 들어가 있는지
 *  5. 필요한 환경변수 6개가 존재하는지 (값은 절대 노출하지 않고 존재 여부만)
 *
 * 프로덕션에서는 404 를 반환한다. 진단 정보는 공개 대상이 아니다.
 */

export const dynamic = 'force-dynamic';

type CheckResult = {
  ok: boolean;
  detail: string;
};

async function checkAnonConnection(): Promise<CheckResult> {
  try {
    const supabase = await createSupabaseServerClient();
    // categories 의 SELECT 정책은 "로그인 사용자 전체" 라서
    // 비로그인 상태에서는 0행이 정상이다. 에러가 없으면 연결은 성공한 것.
    const { error } = await supabase.from('categories').select('slug').limit(1);
    if (error) return { ok: false, detail: `${error.code ?? ''} ${error.message}`.trim() };
    return { ok: true, detail: '연결 성공 (RLS 적용 경로)' };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

async function checkAdminConnection(): Promise<CheckResult> {
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from('categories')
      .select('slug')
      .order('sort_order', { ascending: true });

    if (error) return { ok: false, detail: `${error.code ?? ''} ${error.message}`.trim() };

    const slugs = (data ?? []).map((row) => row.slug);
    return {
      ok: slugs.length === 13,
      detail: `categories ${slugs.length}개 — ${slugs.join(', ')}`,
    };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

async function checkSession(): Promise<CheckResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      // 비로그인 상태의 정상 응답이다. 쿠키 어댑터 자체는 동작했다는 뜻.
      return { ok: true, detail: `비로그인 (${error.message})` };
    }
    return { ok: true, detail: data.user ? `로그인됨: ${data.user.id}` : '비로그인' };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

export async function GET() {
  if (process.env.NODE_ENV === 'production') {
    return new NextResponse('Not Found', { status: 404 });
  }

  // 값은 절대 담지 않는다. 존재 여부만.
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    YOUTUBE_API_KEY: Boolean(process.env.YOUTUBE_API_KEY),
    ANTHROPIC_API_KEY: Boolean(process.env.ANTHROPIC_API_KEY),
  };

  const [anon, admin, session] = await Promise.all([
    checkAnonConnection(),
    checkAdminConnection(),
    checkSession(),
  ]);

  const checks = { anon, admin, session };
  const allOk =
    Object.values(env).every(Boolean) && Object.values(checks).every((c) => c.ok);

  return NextResponse.json(
    {
      ok: allOk,
      runtime: {
        node: process.version,
        env: process.env.NODE_ENV,
      },
      env,
      checks,
    },
    { status: allOk ? 200 : 503 },
  );
}
