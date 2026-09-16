import Link from 'next/link';
import { ReceiptCard } from '@/components/receipt-card';
import { sampleReceipt } from '@/lib/receipt';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/env';
import type { User } from '@supabase/supabase-js';
import { ReceiptDownload } from '@/components/receipt-download';
import { formatReceiptDate } from '@/lib/receipt/presentation';

export const dynamic = 'force-dynamic';

export default async function Home() {
  let user: User | null = null;
  let onboarded = false;
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarded_at')
        .eq('id', user.id)
        .maybeSingle();
      onboarded = Boolean(profile?.onboarded_at);
    }
  }

  // 비로그인 → 로그인 후 온보딩으로. 온보딩을 마쳤으면 바로 업로드로.
  const startHref = !user
    ? '/login?next=/onboarding'
    : onboarded
      ? '/upload'
      : '/onboarding';
  return (
    <main className="site-shell">
      <a className="skip-link" href="#intro">
        본문으로 건너뛰기
      </a>
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
        <div className="header-side">
          <span className="muted small">
            실제 시청 기록 · {formatReceiptDate(sampleReceipt.receipt_date)}
          </span>
          {user ? (
            <form action="/auth/signout" method="post">
              <span>
                {typeof user.user_metadata.full_name === 'string'
                  ? user.user_metadata.full_name
                  : (user.email ?? '사용자')}{' '}
              </span>
              <button className="button" type="submit">
                로그아웃
              </button>
            </form>
          ) : (
            <Link className="button" href="/login">
              로그인
            </Link>
          )}
        </div>
      </header>
      <section className="hero" id="intro" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow accent">YOUR DAILY ATTENTION RECEIPT</p>
          <h1 id="hero-title">
            스크롤은 끝났고,
            <br />
            취향은 남았어요.
          </h1>
          <p className="description">
            오늘 본 영상들에 담긴 나의 관심사.
            <br />
            유튜브 시청 기록을 한 장의 영수증으로 만나보세요.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link className="button primary" href={startHref}>
              내 영수증 만들기 →
            </Link>
            <a className="button" href="#sample-receipt">
              실제 샘플 예시
            </a>
          </div>
          <p className="muted small mt-4">
            아래 영수증은 실제 시청 기록 94편을 AI가 분석한 결과예요.
            <br />
            Google Takeout 으로 내 기록을 받으면 5분이면 만들 수 있어요.
          </p>
        </div>
        <div className="receipt-wrap">
          <ReceiptCard
            stats={sampleReceipt}
            dateLabel={sampleReceipt.receipt_date}
          />
          <ReceiptDownload
            date={sampleReceipt.receipt_date}
            receiptNo={sampleReceipt.receipt_no}
          />
        </div>
      </section>
      <section
        id="how-it-works"
        className="how-it-works"
        aria-label="서비스 이용 방법"
      >
        <div>
          <p className="eyebrow accent">01 / BRING</p>
          <h2>본 영상을 가져오세요</h2>
          <p>
            구글 Takeout 으로 받은
            <br />
            유튜브 시청 기록을 올려요.
          </p>
        </div>
        <div>
          <p className="eyebrow accent">02 / DISCOVER</p>
          <h2>관심사의 흐름을 읽어요</h2>
          <p>
            AI가 제목·설명·채널을 분석해
            <br />
            13개 관심사와 감정 톤으로 정리해요.
          </p>
        </div>
        <div>
          <p className="eyebrow accent">03 / KEEP</p>
          <h2>한 장으로 남겨두세요</h2>
          <p>
            나의 하루를 영수증으로 확인하고
            <br />
            이미지로 저장해 공유해요.
          </p>
        </div>
      </section>
      <footer className="site-footer">
        SCROLL RECEIPT · 주의력의 방향을 기록합니다.
        <br />위 영수증은 2026년 9월 13일 제작자의 실제 시청 기록 94편을 분석한
        결과입니다. 시청 기록을 올리면 내 영수증도 만들 수 있어요.
        <br />
        <Link href="/privacy">개인정보처리방침</Link>
      </footer>
    </main>
  );
}
