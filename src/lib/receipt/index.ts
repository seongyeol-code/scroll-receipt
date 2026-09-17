/**
 * `@/lib/receipt` 진입점.
 *
 * 기존 `src/lib/receipt.ts` 를 대체한다. import 경로(`@/lib/receipt`)는 그대로라
 * 이 파일을 쓰는 컴포넌트는 수정할 필요가 없다.
 *
 * 계약 문서: docs/contracts/receipt-stats.md
 */
export {
  STATS_VERSION,
  EMOTION_TONES,
  EMOTION_LABEL_KO,
  type EmotionTone,
  type CategoryStat,
  type EmotionStat,
  type ChannelStat,
  type SessionStat,
  type ReceiptStats,
  type ReceiptTitle,
} from './types';

export { sampleReceipt, emptyReceipt } from './sample';

export { distributePercent, ratioPercent } from './percent';

export { buildTitle, type TitleInput } from './title';

export {
  computeReceiptStats,
  receiptDateFor,
  receiptWindow,
  toKstIso,
  DAY_START_HOUR,
  type ViewEventRow,
  type ComputeStatsInput,
} from './computeStats';
