import {
  parseClassifierResponse,
  stripCodeFence,
  buildUserMessage,
  MAX_BATCH_SIZE,
  CATEGORY_SLUGS,
  type ClassifierInput,
} from './classifier';
import { EMOTION_TONES } from '@/lib/receipt/types';

let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  const ok = a === e;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n        got ${a}\n        exp ${e}`}`);
}

const videos: ClassifierInput[] = [
  { id: 'v1', title: '리액트 강의', channel_name: '코딩애플', description: 'useEffect 설명' },
  { id: 'v2', title: '데드리프트', channel_name: '헬스왕', description: null },
  { id: 'v3', title: '고양이', channel_name: null, description: '치즈의 첫 겨울' },
];

console.log('── 정상 응답 ──');
const good = JSON.stringify([
  { index: 1, category_slug: 'dev', emotion_tone: 'informational', summary: '리액트 설명', confidence: 0.95 },
  { index: 2, category_slug: 'fitness', emotion_tone: 'stimulating', summary: '데드리프트', confidence: 0.82 },
  { index: 3, category_slug: 'other', emotion_tone: 'healing', summary: '고양이 일상', confidence: 0.7 },
]);
const r1 = parseClassifierResponse(good, videos);
check('길이 = 입력 개수', r1.length, 3);
check('id 매핑', r1.map((r) => r.id), ['v1', 'v2', 'v3']);
check('카테고리', r1.map((r) => r.category_slug), ['dev', 'fitness', 'other']);
check('폴백 없음', r1.every((r) => r.fallback_reason === null), true);

console.log('\n── ⚠️ emotion_tone 허용값 밖 (DB CHECK 제약 방어) ──');
const badTone = JSON.stringify([
  { index: 1, category_slug: 'dev', emotion_tone: 'excited', summary: 's', confidence: 0.9 },
  { index: 2, category_slug: 'dev', emotion_tone: 'EXCITED', summary: 's', confidence: 0.9 },
  { index: 3, category_slug: 'dev', emotion_tone: 123, summary: 's', confidence: 0.9 },
]);
const r2 = parseClassifierResponse(badTone, videos);
check('전부 null 로 중화', r2.map((r) => r.emotion_tone), [null, null, null]);
check('이유 기록됨', r2.every((r) => r.fallback_reason?.includes('emotion_tone')), true);

console.log('\n── ⚠️ 문자열 "null" 은 값 없음으로 받는다 (실측 94편 중 9건) ──');
const strNull = JSON.stringify([
  { index: 1, category_slug: 'dev', emotion_tone: 'null', summary: 's', confidence: 0.9 },
  { index: 2, category_slug: 'dev', emotion_tone: 'NULL', summary: 's', confidence: 0.9 },
  { index: 3, category_slug: 'dev', emotion_tone: '', summary: 's', confidence: 0.9 },
]);
const rn = parseClassifierResponse(strNull, videos);
check('전부 null 로 해석', rn.map((r) => r.emotion_tone), [null, null, null]);
check('폴백으로 세지 않음', rn.every((r) => r.fallback_reason === null), true);
check('카테고리는 유지', rn.map((r) => r.category_slug), ['dev', 'dev', 'dev']);

console.log('\n── category_slug 허용값 밖 ──');
const badCat = JSON.stringify([
  { index: 1, category_slug: 'technology', emotion_tone: null, summary: 's', confidence: 0.9 },
  { index: 2, category_slug: '', emotion_tone: null, summary: 's', confidence: 0.9 },
  { index: 3, category_slug: null, emotion_tone: null, summary: 's', confidence: 0.9 },
]);
const r3 = parseClassifierResponse(badCat, videos);
check('전부 other', r3.map((r) => r.category_slug), ['other', 'other', 'other']);

console.log('\n── confidence 규칙 ──');
const lowConf = JSON.stringify([
  { index: 1, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 0.49 },
  { index: 2, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 0.5 },
  { index: 3, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 1.8 },
]);
const r4 = parseClassifierResponse(lowConf, videos);
check('0.49 → other 폴백', r4[0].category_slug, 'other');
check('0.50 → 유지', r4[1].category_slug, 'dev');
check('1.8 → 1 로 클램프', r4[2].confidence, 1);

console.log('\n── 코드펜스 / 깨진 JSON ──');
check('```json 벗기기', stripCodeFence('```json\n[1,2]\n```'), '[1,2]');
check('``` 벗기기', stripCodeFence('```\n[1]\n```'), '[1]');
check('펜스 없으면 그대로', stripCodeFence('  [1]  '), '[1]');
const fenced = parseClassifierResponse('```json\n' + good + '\n```', videos);
check('펜스 붙은 응답도 정상 파싱', fenced.map((r) => r.category_slug), ['dev', 'fitness', 'other']);

const broken = parseClassifierResponse('이건 JSON이 아닙니다', videos);
check('깨진 JSON → 전부 폴백', broken.map((r) => r.category_slug), ['other', 'other', 'other']);
check('깨져도 길이 유지', broken.length, 3);
check('깨져도 id 유지', broken.map((r) => r.id), ['v1', 'v2', 'v3']);

console.log('\n── 개수·순서 불일치 ──');
const short = parseClassifierResponse(
  JSON.stringify([{ index: 1, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 0.9 }]),
  videos,
);
check('응답이 모자라도 길이 유지', short.length, 3);
check('빠진 항목은 폴백', short[2].fallback_reason, 'index 누락');

const shuffled = parseClassifierResponse(
  JSON.stringify([
    { index: 3, category_slug: 'music', emotion_tone: null, summary: 's', confidence: 0.9 },
    { index: 1, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 0.9 },
    { index: 2, category_slug: 'gaming', emotion_tone: null, summary: 's', confidence: 0.9 },
  ]),
  videos,
);
check('순서 뒤섞여도 index 로 복구', shuffled.map((r) => r.category_slug), ['dev', 'gaming', 'music']);

const dup = parseClassifierResponse(
  JSON.stringify([
    { index: 1, category_slug: 'dev', emotion_tone: null, summary: 's', confidence: 0.9 },
    { index: 1, category_slug: 'music', emotion_tone: null, summary: 's', confidence: 0.9 },
  ]),
  videos,
);
check('중복 index 는 첫 번째 채택', dup[0].category_slug, 'dev');

console.log('\n── 이상한 타입 ──');
const weird = parseClassifierResponse(JSON.stringify({ not: 'an array' }), videos);
check('객체 응답 → 전부 폴백', weird.length, 3);
const nulls = parseClassifierResponse(JSON.stringify([null, 'x', 42]), videos);
check('원소가 객체가 아니면 폴백', nulls.every((r) => r.category_slug === 'other'), true);

console.log('\n── summary 절단 ──');
const longSummary = parseClassifierResponse(
  JSON.stringify([{ index: 1, category_slug: 'dev', emotion_tone: null, summary: 'ㄱ'.repeat(60), confidence: 0.9 }]),
  [videos[0]],
);
check('40자로 절단', longSummary[0].summary.length, 40);

console.log('\n── 프롬프트 구성 ──');
const msg = buildUserMessage(videos);
check('개수 명시', msg.includes('영상 3개를 분류'), true);
check('채널 없으면 표기 대체', msg.includes('(알 수 없음)'), true);
check('설명 없으면 표기 대체', msg.includes('(없음)'), true);

console.log('\n── 상수 정합성 ──');
check('카테고리 13개', CATEGORY_SLUGS.length, 13);
check('감정 7개', EMOTION_TONES.length, 7);
check('배치 상한 20', MAX_BATCH_SIZE, 20);

console.log(failed === 0 ? '\n✅ 전체 통과' : `\n❌ ${failed}건 실패`);
process.exit(failed === 0 ? 0 : 1);
