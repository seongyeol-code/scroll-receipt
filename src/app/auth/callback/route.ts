import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/auth/redirect';

export async function GET(request: NextRequest) {
  const finish = (path: string) => {
    const response = NextResponse.redirect(
      new URL(path, request.nextUrl.origin),
    );
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };
  const code = request.nextUrl.searchParams.get('code');
  if (!code || request.nextUrl.searchParams.has('error'))
    return finish('/login?error=callback');
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return finish('/login?error=callback');
    return finish(
      safeNextPath(
        request.nextUrl.searchParams.get('next'),
        request.nextUrl.origin,
      ),
    );
  } catch {
    return finish('/login?error=callback');
  }
}
