import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { ReceiptCard } from '@/components/receipt-card';
import { ReceiptDownload } from '@/components/receipt-download';
import type { ReceiptStats } from '@/lib/receipt';

/**
 * 내 영수증.
 *
 * receipts 테이블에 저장된 stats 를 그대로 렌더한다. 여기서 다시 계산하지 않는다 —
 * 생성 시점의 결과가 영수증이고, 나중에 값이 달라지면 그건 영수증이 아니다.
 */

export const dynamic = 'force-dynamic';

export default async function MyReceipt({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    redirect('/upload');
  }

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) redirect(`/login?next=/receipt/${date}`);

  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from('receipts')
    .select('stats')
    .eq('user_id', auth.user.id)
    .eq('receipt_date', date)
    .maybeSingle();

  const stats = (row?.stats ?? null) as unknown as ReceiptStats | null;

  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
        <div className="header-side">
          <span className="muted small">내 영수증</span>
          <Link className="button" href="/upload">
            다른 날 만들기
          </Link>
        </div>
      </header>

      {stats ? (
        <section className="single-receipt">
          <div className="receipt-wrap">
            <ReceiptCard stats={stats} dateLabel={stats.receipt_date} />
            <ReceiptDownload date={stats.receipt_date} receiptNo={stats.receipt_no} />
          </div>
        </section>
      ) : (
        <section className="narrow-page">
          <p className="eyebrow accent">NOT READY</p>
          <h1>{date} 영수증이 아직 없어요</h1>
          <p className="description">
            시청 기록을 올리면 그날의 영수증을 만들어 드려요.
          </p>
          <Link className="button primary" href="/upload">
            시청 기록 올리기 →
          </Link>
        </section>
      )}
    </main>
  );
}
