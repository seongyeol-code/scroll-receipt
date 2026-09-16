import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  // 외부 사이트에서 사용자의 세션을 종료시키는 요청을 거부한다.
  if (request.headers.get('origin') !== request.nextUrl.origin) {
    return new Response('Forbidden', { status: 403 });
  }
  let path = '/';
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) path = '/login?error=signout';
  } catch {
    path = '/login?error=signout';
  }
  const response = NextResponse.redirect(
    new URL(path, request.nextUrl.origin),
    303,
  );
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
