import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

/**
 * POST /api/profile/interests
 * body: { slugs: string[] }
 *
 * 관심분야를 profiles.interests 에 저장하고 onboarded_at 을 채운다.
 *
 * slug 는 categories 테이블과 대조해 검증한다. 하드코딩하지 않는다 —
 * 최근 politics 가 sports 로 교체된 적이 있고, 또 바뀔 수 있다.
 */

export const dynamic = 'force-dynamic';

const MAX_INTERESTS = 13;

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth?.user;
  if (!user) {
    return NextResponse.json({ ok: false, error: '로그인이 필요합니다' }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // 아래에서 slugs 누락으로 잡힌다
  }

  const requested = Array.isArray(body.slugs)
    ? body.slugs.filter((s): s is string => typeof s === 'string')
    : null;
  if (!requested || requested.length === 0) {
    return NextResponse.json(
      { ok: false, error: '관심분야를 하나 이상 선택해주세요' },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();

  // 실재하는 slug 만 통과시킨다. 존재하지 않는 값이 들어가면
  // 관심사 일치도 계산이 조용히 어긋난다.
  const { data: categories, error: categoryError } = await admin
    .from('categories')
    .select('slug');
  if (categoryError || !categories) {
    return NextResponse.json(
      { ok: false, error: `카테고리 조회 실패: ${categoryError?.message}` },
      { status: 500 },
    );
  }

  const valid = new Set(categories.map((c) => c.slug));
  const slugs = [...new Set(requested)].filter((s) => valid.has(s)).slice(0, MAX_INTERESTS);
  if (slugs.length === 0) {
    return NextResponse.json(
      { ok: false, error: '유효한 관심분야가 없습니다' },
      { status: 400 },
    );
  }

  // user_id 는 세션에서만 가져온다. 본문의 값은 믿지 않는다.
  const { error } = await admin
    .from('profiles')
    .update({ interests: slugs, onboarded_at: new Date().toISOString() })
    .eq('id', user.id);

  if (error) {
    return NextResponse.json(
      { ok: false, error: `저장 실패: ${error.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, interests: slugs });
}
