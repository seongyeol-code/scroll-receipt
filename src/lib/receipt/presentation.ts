import type { CategoryStat, ReceiptStats } from './types';

/** Contract 4.2: keep backend labels/percentages and aggregate only the tail. */
export function displayCategories(
  stats: Pick<ReceiptStats, 'categories' | 'totals'>,
): CategoryStat[] {
  const ranked = stats.categories.filter(
    (category) => category.slug !== 'other',
  );
  if (ranked.length === stats.categories.length && ranked.length <= 5)
    return ranked;
  const shown = ranked.slice(0, 4);
  return [
    ...shown,
    {
      slug: '__remainder__',
      name_ko: '그 외',
      emoji: null,
      count:
        stats.totals.total_videos - shown.reduce((sum, c) => sum + c.count, 0),
      pct: 100 - shown.reduce((sum, c) => sum + c.pct, 0),
    },
  ];
}

export function formatReceiptDate(date: string): string {
  return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1.$2.$3');
}

export function sessionMinutes(
  startIso: string,
  endIso: string,
): number | null {
  const elapsed = Date.parse(endIso) - Date.parse(startIso);
  return Number.isFinite(elapsed) && elapsed >= 0
    ? Math.round(elapsed / 60000)
    : null;
}
