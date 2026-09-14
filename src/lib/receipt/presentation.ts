import type { CategoryStat, ReceiptStats } from './types';

/** Contract 4.2: keep backend labels/percentages and aggregate only the tail. */
export function displayCategories(
  stats: Pick<ReceiptStats, 'categories' | 'totals'>,
): CategoryStat[] {
  if (stats.categories.length <= 5) return stats.categories;
  const shown = stats.categories.slice(0, 4);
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

export function sessionMinutes(
  startIso: string,
  endIso: string,
): number | null {
  const elapsed = Date.parse(endIso) - Date.parse(startIso);
  return Number.isFinite(elapsed) && elapsed >= 0
    ? Math.round(elapsed / 60000)
    : null;
}
