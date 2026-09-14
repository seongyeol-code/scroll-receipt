import type { ReceiptStats } from '@/lib/receipt';

export function ReceiptCard({
  stats,
  dateLabel,
}: {
  stats: ReceiptStats;
  dateLabel: string;
}) {
  return (
    <article
      className="receipt"
      id="sample-receipt"
      aria-label="샘플 주의력 영수증"
    >
      <header className="receipt-heading">
        <p className="eyebrow">ATTENTION STORE</p>
        <h2>오늘의 스크롤 영수증</h2>
        <p className="muted small">{dateLabel} · SAMPLE #001</p>
      </header>
      <hr />
      <dl className="receipt-rows">
        <div>
          <dt>기록된 영상</dt>
          <dd>{stats.total_videos}개</dd>
        </div>
        <div>
          <dt>시청 세션</dt>
          <dd>{stats.sessions.length}회</dd>
        </div>
        <div>
          <dt>쇼츠 / 일반 영상</dt>
          <dd>
            {stats.shorts_count} / {stats.longform_count}개
          </dd>
        </div>
      </dl>
      <hr />
      <div className="receipt-total">
        <span>관심사 일치도</span>
        <strong>{stats.interest_match_pct}%</strong>
      </div>
      <p className="muted small">선택한 관심사와 일치하는 영상의 비율</p>
      <hr />
      <p className="eyebrow">ATTENTION BREAKDOWN · 영상 개수 기준</p>
      <div className="category-bar" aria-hidden="true">
        {stats.categories.map((category, index) => (
          <span
            key={category.slug}
            style={{ width: `${category.pct}%`, opacity: 1 - index * 0.25 }}
          />
        ))}
      </div>
      <dl className="receipt-rows">
        {stats.categories.map((category) => (
          <div key={category.slug}>
            <dt>{category.name_ko}</dt>
            <dd>
              {category.count}개 / {category.pct}%
            </dd>
          </div>
        ))}
      </dl>
      <details className="channel-details">
        <summary>채널 발견 내역 보기</summary>
        <dl className="receipt-rows">
          <div>
            <dt>오늘 처음 본 채널</dt>
            <dd>{stats.new_channels_count}개</dd>
          </div>
          <div>
            <dt>이전에 본 채널</dt>
            <dd>{stats.repeat_channels_count}개</dd>
          </div>
        </dl>
        <p className="muted small">이전 기록과 비교한 고유 채널 수 · 샘플</p>
      </details>
      <hr />
      <footer className="receipt-heading">
        <p>오늘의 관심사를 한 장에 담았어요.</p>
        <div className="barcode" aria-hidden="true" />
        <p className="eyebrow">THANK YOU FOR YOUR ATTENTION</p>
      </footer>
    </article>
  );
}
