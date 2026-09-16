import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { UploadFlow } from '@/components/upload-flow';

/**
 * 업로드 화면의 로그인 가드.
 *
 * 화면 자체는 클라이언트 컴포넌트(UploadFlow)다. 여기서 먼저 세션을 확인하는
 * 이유는, 비로그인 상태로 들어온 사람이 Takeout 안내를 읽고 파일을 올리고
 * 파싱까지 끝낸 뒤 마지막 단계에서야 401 을 만나는 일을 막기 위해서다.
 * 몇 분을 쓰게 하고 튕기는 것이 가장 나쁘다.
 */

export const dynamic = 'force-dynamic';

export default async function UploadPage() {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) redirect('/login?next=/upload');

  // 관심분야를 고르지 않은 채로 올리면 영수증의 관심사 일치도가 0% 로 나오고,
  // 사용자는 그 0% 가 "안 맞았다" 인지 "안 골랐다" 인지 알 수 없다.
  // 설명하는 대신 그 상태에 도달하지 못하게 한다.
  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarded_at')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (!profile?.onboarded_at) redirect('/onboarding');

  return <UploadFlow />;
}
