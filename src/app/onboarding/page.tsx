import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { InterestPicker } from '@/components/interest-picker';

/**
 * 관심분야 온보딩.
 *
 * profiles.interests 가 비어 있으면 영수증의 "관심사 일치도"가 항상 0% 로
 * 나온다. 업로드보다 먼저 지나가야 하는 단계다.
 *
 * 카테고리는 DB 에서 읽는다. 하드코딩하면 분류 체계가 바뀔 때 조용히 어긋난다.
 */

export const dynamic = 'force-dynamic';

export default async function Onboarding() {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) redirect('/login?next=/onboarding');

  const admin = createSupabaseAdminClient();
  const [{ data: categories }, { data: profile }] = await Promise.all([
    admin.from('categories').select('slug, name_ko, emoji, sort_order').order('sort_order'),
    admin.from('profiles').select('interests').eq('id', auth.user.id).maybeSingle(),
  ]);

  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
        <span className="muted small">1 / 2 · 관심분야</span>
      </header>

      <section className="narrow-page">
        <p className="eyebrow accent">YOUR INTERESTS</p>
        <h1>어떤 주제에 관심이 있나요?</h1>
        <p className="description">
          고른 주제와 실제로 본 영상이 얼마나 겹치는지 영수증에 표시돼요.
          <br />
          맞히려고 고르지 말고, 관심 있는 대로 골라주세요.
        </p>

        <InterestPicker
          categories={categories ?? []}
          initial={profile?.interests ?? []}
          nextHref="/upload"
        />

        <p className="muted small">언제든 다시 바꿀 수 있어요.</p>
      </section>
    </main>
  );
}
