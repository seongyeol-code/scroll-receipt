import 'server-only';

import { createAnthropicClient, CLASSIFIER_MODEL } from './client';
import type { ReceiptStats } from '@/lib/receipt/types';

/**
 * 영수증 하단 TODAY'S NOTE 한 줄을 생성한다.
 *
 * 실패해도 영수증 생성 전체를 막지 않는다 — 항상 null 을 돌려주고 끝낸다.
 * note 는 장식이지 데이터가 아니다. LLM 이 죽었다고 영수증이 안 나오면 안 된다.
 *
 * 통계 요약만 넘기므로 입력이 매우 짧다 (배치 분류 1회의 1/10 미만).
 */

/** 프롬프트에서 모델에게 요구하는 길이. */
const NOTE_TARGET_CHARS = 35;
/** 실제로 허용하는 상한. 모델이 조금 넘겨도 문장을 살릴 여유를 둔다. */
const NOTE_HARD_MAX = 45;

/**
 * 길이 초과 시 문장을 통째로 버리지 않고 자연스러운 경계에서 끊는다.
 *
 * 예전에는 그냥 slice(0, 30) 이라 "하루를 나눴" 처럼 단어 중간이 잘렸다.
 * 잘린 문장은 안 나오느니만 못하다.
 */
function trimToSentence(text: string): string {
  if (text.length <= NOTE_HARD_MAX) return text;

  const head = text.slice(0, NOTE_HARD_MAX);

  // 1) 상한 안에 문장 끝이 있으면 거기서 끊는다
  const sentenceEnd = Math.max(
    head.lastIndexOf('.'),
    head.lastIndexOf('!'),
    head.lastIndexOf('?'),
  );
  if (sentenceEnd >= 10) return head.slice(0, sentenceEnd + 1);

  // 2) 없으면 마지막 띄어쓰기에서 끊고 말줄임을 붙인다
  const space = head.lastIndexOf(' ');
  if (space >= 10) return `${head.slice(0, space)}…`;

  return `${head}…`;
}

const SYSTEM_PROMPT = `당신은 사용자의 하루 유튜브 시청 통계를 보고 영수증 하단에 들어갈 한 줄 문구를 씁니다.

규칙:
- 한국어 한 문장, ${NOTE_TARGET_CHARS}자 이내
- 마침표로 끝냅니다
- 관찰만 합니다. 훈계·평가·조언을 하지 마십시오.
  ("그만 보세요", "시간 낭비", "줄이는 게 좋겠어요" 같은 표현 금지)
- 가장 두드러진 사실 하나만 고릅니다
- 문구만 출력하십시오. 따옴표·설명·머리말을 붙이지 마십시오.

좋은 예:
오늘은 배움에 가장 많이 눈길이 갔어요.
웃음이 하루의 절반을 차지했어요.
밤 11시에 가장 오래 머물렀어요.`;

function buildSummary(stats: ReceiptStats): string {
  const top = stats.categories
    .slice(0, 3)
    .map((c) => `${c.name_ko} ${c.pct}%`)
    .join(', ');
  const topTone = stats.emotions.find((e) => e.count > 0);

  return [
    `총 ${stats.totals.total_videos}편 (Shorts ${stats.totals.shorts_count}, 롱폼 ${stats.totals.longform_count})`,
    `주요 카테고리: ${top || '없음'}`,
    topTone ? `가장 많은 감정 톤: ${topTone.label_ko}` : null,
    stats.sessions.peak_hour !== null ? `가장 많이 본 시간대: ${stats.sessions.peak_hour}시` : null,
    `시청 세션 ${stats.sessions.count}회`,
    stats.sessions.longest
      ? `한 번에 가장 많이 본 구간: ${stats.sessions.longest.count}편 연속`
      : null,
    `관심사 일치도 ${stats.interest_match.pct}%`,
    stats.top_channels[0] ? `가장 자주 본 채널: ${stats.top_channels[0].channel_name}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateReceiptNote(stats: ReceiptStats): Promise<string | null> {
  if (stats.totals.total_videos === 0) return null;

  try {
    const anthropic = createAnthropicClient();
    const message = await anthropic.messages.create({
      model: CLASSIFIER_MODEL,
      max_tokens: 128,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildSummary(stats) }],
    });

    const text = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('')
      .trim()
      .replace(/^["'`]|["'`]$/g, '') // 모델이 따옴표로 감싸는 경우가 있다
      .trim();

    if (!text) return null;
    return trimToSentence(text);
  } catch {
    // 총평은 없어도 영수증은 나와야 한다.
    return null;
  }
}
