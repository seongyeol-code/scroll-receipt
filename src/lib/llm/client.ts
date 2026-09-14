import 'server-only';

import Anthropic from '@anthropic-ai/sdk';

/**
 * 분류에 쓰는 모델. 기본값은 가장 저렴한 Haiku 계열.
 * 모델 ID 는 바뀔 수 있으므로 하드코딩하지 않고 .env 로 덮어쓸 수 있게 둔다.
 * 최신 목록: https://platform.claude.com/docs/en/models/overview
 */
export const CLASSIFIER_MODEL =
  process.env.ANTHROPIC_MODEL ?? 'claude-haiku-4-5-20251001';

/** 2026-09 기준 Haiku 4.5 단가 (USD / 100만 토큰). 비용 추정용. */
const PRICE_PER_MTOK = { input: 1, output: 5 };

export function estimateCostUsd(inputTokens: number, outputTokens: number): number {
  const usd =
    (inputTokens / 1_000_000) * PRICE_PER_MTOK.input +
    (outputTokens / 1_000_000) * PRICE_PER_MTOK.output;
  return Number(usd.toFixed(6));
}

export function createAnthropicClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY 가 설정되지 않았습니다 (서버 전용)');
  }
  return new Anthropic({ apiKey });
}
