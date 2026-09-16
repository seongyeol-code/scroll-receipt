import type { ReceiptStats } from '@/lib/receipt';
import Link from 'next/link';
import { STATS_VERSION } from '@/lib/receipt/types';
import {
  displayCategories,
  formatReceiptDate,
  sessionMinutes,
} from '@/lib/receipt/presentation';

/** 0 시작 시각 → "22–23시". 23시는 "23–24시". */
function hourRange(hour: number): string {
  return `${hour}–${hour + 1}시`;
}

function receiptNo(no: number): string {
  return `#${String(no).padStart(4, '0')}`;
}

/** 두 시각 사이의 분. 최장 세션 길이 표시용. */

/**
 * 누적 막대. 계약상 pct 합은 항상 100 이므로 너비를 그대로 쓴다.
 * opacity 는 0.3 에서 멈춘다 — 클램프가 없으면 5번째 항목부터 투명해져 사라진다.
 * (카테고리는 최대 13개까지 올 수 있다.)
 */
function StackedBar({ parts }: { parts: { key: string; pct: number }[] }) {
  const visible = parts.filter((p) => p.pct > 0);
  if (visible.length === 0) return null;

  return (
    <div className="category-bar" aria-hidden="true">
      {visible.map((part, index) => (
        <span
          key={part.key}
          style={{
            width: `${part.pct}%`,
            opacity: Math.max(0.3, 1 - index * 0.15),
          }}
        />
      ))}
    </div>
  );
}

export function ReceiptCard({
  stats,
  dateLabel,
}: {
  stats: ReceiptStats;
  dateLabel: string;
}) {
  if (stats.version !== STATS_VERSION) {
    return (
      <article className="receipt" id="sample-receipt">
        <h2>새로운 형식의 영수증이에요</h2>
        <p className="muted">이 버전의 영수증은 아직 표시할 수 없어요.</p>
      </article>
    );
  }
  const isEmpty = stats.totals.total_videos === 0;
  const categories = displayCategories(stats);
  const longest = stats.sessions.longest;
  const minutes = longest
    ? sessionMinutes(longest.start_ts, longest.end_ts)
    : null;

  return (
    <article
      className="receipt"
      id="sample-receipt"
      aria-label="샘플 주의력 영수증"
    >
      <header className="receipt-heading">
        <p className="eyebrow">ATTENTION STORE</p>
        <h2>오늘의 스크롤 영수증</h2>
        <p className="muted small">
          {formatReceiptDate(dateLabel)} · {receiptNo(stats.receipt_no)}
        </p>
      </header>

      {isEmpty ? (
        <>
          <hr />
          <div className="receipt-empty">
            <div className="empty-mark" aria-hidden="true">
              —
            </div>
            <p className="eyebrow accent">A FRESH PAGE</p>
            <h3>오늘은 기록된 영상이 없어요</h3>
            <p className="muted">
              아직 이 날짜에 담긴 시청 기록이 없어요.
              <br />
              기록을 가져오면 관심사의 흐름을 정리해 드려요.
            </p>
            <Link
              href="/#how-it-works"
              className="button primary"
              data-export-exclude
            >
              기록 가져오는 방법 보기
            </Link>
            <p className="muted small">
              하루의 기준: 오전 4시부터 다음 날 오전 4시
            </p>
          </div>
          <hr />
          <footer className="receipt-heading">
            <div className="barcode" aria-hidden="true" />
            <p className="eyebrow">THANK YOU FOR YOUR ATTENTION</p>
          </footer>
        </>
      ) : (
        <>
          <hr />
          <dl className="receipt-rows">
            <div>
              <dt>기록된 영상</dt>
              <dd>{stats.totals.total_videos}개</dd>
            </div>
            <div>
              <dt>시청 세션</dt>
              <dd>{stats.sessions.count}회</dd>
            </div>
            {stats.sessions.peak_hour !== null && (
              <div>
                <dt>기록이 가장 많았던 시간대</dt>
                <dd>{hourRange(stats.sessions.peak_hour)}</dd>
              </div>
            )}
            <div>
              <dt>쇼츠 / 일반 영상</dt>
              <dd>
                {stats.totals.shorts_count} / {stats.totals.longform_count}개
              </dd>
            </div>
          </dl>
          {longest && longest.count > 1 && (
            <div className="session-highlight">
              <p className="eyebrow accent">한 세션에 가장 많이</p>
              <strong>{longest.count}편</strong>
              {minutes !== null && (
                <p>첫 기록부터 마지막 기록까지 {minutes}분</p>
              )}
              <p className="muted small">
                실제 시청 시간이 아닌 기록 사이의 간격입니다.
              </p>
            </div>
          )}
          {stats.totals.unknown_length_count > 0 && (
            <p className="muted small">
              길이 미상 영상 {stats.totals.unknown_length_count}개 포함
            </p>
          )}

          <hr />
          <div className="receipt-total">
            <span>관심사 일치도</span>
            <strong>{stats.interest_match.pct}%</strong>
          </div>
          <p className="muted small">
            선택한 관심사와 일치한 영상 {stats.interest_match.matched} /{' '}
            {stats.interest_match.total}개
          </p>

          <hr />
          <p className="eyebrow">ATTENTION BREAKDOWN · 영상 개수 기준</p>
          <StackedBar
            parts={categories.map((c) => ({ key: c.slug, pct: c.pct }))}
          />
          <dl className="receipt-rows category-rows">
            {categories.map((category) => (
              <div key={category.slug}>
                <dt>{category.name_ko}</dt>
                <dd>
                  {category.count}개 / {category.pct}%
                </dd>
              </div>
            ))}
          </dl>
          {categories.some((category) => category.slug === '__remainder__') && (
            <p className="muted small">
              관심사 {categories.length - 1}개 + 그 외{' '}
              {stats.categories.length - categories.length + 1}개 분류
            </p>
          )}

          <hr />
          <p className="eyebrow">영상의 감정 톤</p>
          <p className="muted small">
            분석된 영상 {stats.totals.toned_videos}개 기준 · 사용자의 감정이
            아닌 콘텐츠 분류
          </p>
          <StackedBar
            parts={stats.emotions.map((e) => ({ key: e.tone, pct: e.pct }))}
          />
          <dl className="receipt-rows">
            {stats.emotions.map((emotion) => (
              <div key={emotion.tone}>
                <dt>{emotion.label_ko}</dt>
                <dd>{emotion.count}개</dd>
              </div>
            ))}
          </dl>

          {stats.top_channels.length > 0 && (
            <>
              <hr />
              <p className="eyebrow">자주 찾은 채널</p>
              <dl className="receipt-rows">
                {stats.top_channels.map((channel) => (
                  <div key={channel.channel_id ?? channel.channel_name}>
                    <dt>
                      {String(channel.rank).padStart(2, '0')}{' '}
                      {channel.channel_name}
                    </dt>
                    <dd>{channel.count}개</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          <details className="channel-details">
            <summary>채널 발견 내역 보기</summary>
            <dl className="receipt-rows">
              <div>
                <dt>오늘 본 고유 채널</dt>
                <dd>{stats.channel_diversity.unique_channels}개</dd>
              </div>
              <div>
                <dt>오늘 처음 본 채널</dt>
                <dd>{stats.channel_diversity.new_channels}개</dd>
              </div>
              <div>
                <dt>이전에 본 채널</dt>
                <dd>{stats.channel_diversity.repeat_channels}개</dd>
              </div>
            </dl>
            <p className="muted small">이전 기록과 비교한 고유 채널 수</p>
          </details>

          <hr />
          <footer className="receipt-heading">
            {stats.note && (
              <>
                <p className="eyebrow accent">TODAY&apos;S NOTE</p>
                <p>{stats.note}</p>
              </>
            )}
            <div className="barcode" aria-hidden="true" />
            <p className="eyebrow">THANK YOU FOR YOUR ATTENTION</p>
          </footer>
        </>
      )}
    </article>
  );
}
