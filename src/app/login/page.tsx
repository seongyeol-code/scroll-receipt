'use client';
import { useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function Login() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  async function signIn() {
    setPending(true);
    setMessage('');
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/auth/callback',
          // 구글에 이미 로그인된 계정이 하나면 선택 화면을 건너뛰고 그 계정으로
          // 바로 들어간다. 계정을 여러 개 쓰는 사람이 원하는 계정을 고를 수
          // 없게 되므로 매번 선택 화면을 띄운다.
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    } catch {
      setMessage('로그인을 시작하지 못했어요. 잠시 후 다시 시도해주세요.');
      setPending(false);
    }
  }
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
      </header>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow accent">YOUR ATTENTION RECEIPT</p>
          <h1>Google 계정으로 시작해요.</h1>
          <p className="description">
            로그인이 취소되거나 만료되었다면 아래 버튼으로 다시 시작해주세요.
          </p>
          {message && <p role="alert">{message}</p>}
          <button
            type="button"
            className="button primary"
            onClick={signIn}
            disabled={pending}
          >
            {pending ? 'Google로 이동 중…' : 'Google로 계속하기'}
          </button>
          <p className="muted small">
            로그인만으로 시청기록을 가져오지 않아요.
          </p>
        </div>
      </section>
    </main>
  );
}
