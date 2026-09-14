/**
 * 정수 퍼센트 분배 — 최대잔여법(largest remainder / Hare quota).
 *
 * 왜 필요한가:
 *   각 항목을 독립적으로 Math.round 하면 합이 99 또는 101 이 된다.
 *   영수증은 숫자가 맞아떨어져야 진짜처럼 보이는 UI 라서, 합이 100 이 아니면
 *   즉시 가짜 티가 난다. 예: 47편을 7/13/27 로 나누면 14.89 + 27.66 + 57.45
 *   → 반올림 15 + 28 + 57 = 100 (운 좋음), 하지만 3/3/1 같은 조합은 쉽게 깨진다.
 *
 * 규칙:
 *   1. 각 항목의 정확한 몫을 내림(floor)한다.
 *   2. 남은 포인트를 소수부가 큰 순서로 1씩 나눠준다.
 *   3. 소수부가 같으면 원래 count 가 큰 쪽, 그래도 같으면 앞 인덱스가 먼저 받는다.
 *      (정렬이 count 내림차순이므로 결과가 결정적이다.)
 */
export function distributePercent(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return counts.map(() => 0);

  const exact = counts.map((c) => (c * 100) / total);
  const floored = exact.map((v) => Math.floor(v));
  let remaining = 100 - floored.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v), count: counts[i] }))
    .sort((a, b) => b.frac - a.frac || b.count - a.count || a.i - b.i);

  for (let k = 0; k < order.length && remaining > 0; k++) {
    floored[order[k].i] += 1;
    remaining -= 1;
  }

  return floored;
}

/**
 * 단일 비율의 정수 퍼센트. 관심사 일치도처럼 합계 제약이 없는 값에 쓴다.
 * 분모 0 이면 0 을 반환한다.
 */
export function ratioPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator * 100) / denominator);
}
