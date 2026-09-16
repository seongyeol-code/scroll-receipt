import Link from 'next/link';
import { ReceiptCard } from '@/components/receipt-card';
import { emptyReceipt } from '@/lib/receipt/sample';
export default function EmptyPreview() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link href="/" className="brand">
          SCROLL RECEIPT ↗
        </Link>
        <span className="muted small">기록 0개 · 미리보기</span>
      </header>
      <div className="empty-preview">
        <ReceiptCard
          stats={emptyReceipt}
          dateLabel={emptyReceipt.receipt_date}
        />
        <Link href="/" className="empty-preview-link">
          ← 샘플 영수증으로 돌아가기
        </Link>
      </div>
    </main>
  );
}
