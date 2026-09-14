import { parseIso8601Duration, isLiveDuration } from './duration';

const cases: Array<[string | null | undefined, number | null, string]> = [
  ['PT30S', 30, 'Shorts 전형 (30초)'],
  ['PT1M', 60, '정확히 60초 — is_short 경계값 (true)'],
  ['PT1M1S', 61, '61초 — is_short 경계값 (false)'],
  ['PT4M13S', 253, '일반 롱폼'],
  ['PT1H2M3S', 3723, '1시간 이상'],
  ['PT2H', 7200, '분·초 없음'],
  ['PT1M30.5S', 90, '소수점 초는 버림'],
  ['P1DT2H', 93600, '하루 넘는 아카이브 영상'],
  ['PT0S', 0, '0초 영상'],
  ['P0D', null, '⚠️ 라이브 스트림 — 0 이 되면 안 됨'],
  ['P1D', null, 'T 구간 없음 — 비정상'],
  ['', null, '빈 문자열'],
  [null, null, 'null'],
  [undefined, null, 'undefined'],
  ['garbage', null, '파싱 불가'],
];

let failed = 0;
for (const [input, expected, label] of cases) {
  const actual = parseIso8601Duration(input);
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${JSON.stringify(input)?.padEnd(14)} -> ${String(actual).padEnd(8)} (기대 ${String(expected)})  ${label}`,
  );
}

// is_short 파생 규칙 재현 검증: duration_seconds <= 60
const shortCheck: Array<[string, boolean | null]> = [
  ['PT30S', true],
  ['PT1M', true],
  ['PT1M1S', false],
  ['P0D', null],
];
console.log('\n-- is_short (duration_seconds <= 60) 파생 검증 --');
for (const [input, expected] of shortCheck) {
  const d = parseIso8601Duration(input);
  const isShort = d === null ? null : d <= 60;
  const ok = isShort === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${input.padEnd(8)} -> is_short=${String(isShort)}`);
}

console.log(`\nisLiveDuration('P0D') = ${isLiveDuration('P0D')}`);
console.log(failed === 0 ? '\n✅ 전체 통과' : `\n❌ ${failed}건 실패`);
process.exit(failed === 0 ? 0 : 1);
