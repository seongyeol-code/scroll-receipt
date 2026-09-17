import type {
  CategoryStat,
  EmotionStat,
  EmotionTone,
  ReceiptStats,
  ReceiptTitle,
} from './types';

/**
 * 영수증 칭호.
 *
 * 설계 문서: docs/contracts/receipt-title.md
 *
 * ⚠️ 원칙: 칭호는 무엇을 봤는지를 말하고, 그게 좋은지 나쁜지는 말하지 않는다.
 *    이 제품은 "판단하지 않는다" 를 핵심 주장으로 삼고 있고, 영수증 문구를
 *    만드는 LLM 프롬프트에도 훈계·평가·조언 금지를 박아두었다.
 *    칭호는 그 선을 넘기 가장 쉬운 기능이므로 문구를 추가할 때마다 확인할 것.
 *
 *      ✅ 쇼츠 급행열차 / 토끼굴 여행자 / 뜨거운 이슈 추적자   — 관찰
 *      ❌ 소파 감자 / 중독 주의보 / 지식인 vs 광대            — 평가·서열
 *
 * LLM 을 쓰지 않는 이유: 같은 데이터에 항상 같은 칭호가 나와야 "내 결과" 가 되고,
 * 평가성 표현이 튀어나올 위험을 통제할 수 있다. 비용도 0이다.
 */

/** 관심사 캐릭터. other 는 없다 — 아래 §선정 주석 참조. */
const CHARACTERS: Record<string, { emoji: string; label: string }> = {
  dev: { emoji: '💻', label: '코드 연금술사' },
  fitness: { emoji: '💪', label: '한계 측정가' },
  cooking: { emoji: '🍳', label: '맛 탐험가' },
  sports: { emoji: '⚽', label: '승부의 목격자' },
  humor: { emoji: '😂', label: '웃음 수집가' },
  gaming: { emoji: '🎮', label: '퀘스트 여행자' },
  music: { emoji: '🎵', label: '사운드 항해사' },
  study: { emoji: '📚', label: '지식 채집가' },
  beauty: { emoji: '💄', label: '거울 앞 연구자' },
  economy: { emoji: '📈', label: '숫자 사냥꾼' },
  travel: { emoji: '🧳', label: '국경 없는 산책자' },
  news: { emoji: '📰', label: '이슈 추적자' },
};

/** 감정 톤 수식어. 템플릿 조합에 쓴다. */
const TONE_MODIFIERS: Record<EmotionTone, string> = {
  informational: '분석하는',
  stimulating: '불꽃 튀는',
  humor: '유쾌한',
  healing: '느긋한',
  // "화가 많으시네요" 는 판단이지만 "뜨거운" 은 같은 사실을 평가 없이 말한다.
  anger: '뜨거운',
  sad: '감성적인',
  inspiring: '성장하는',
};

/**
 * 특별 조합. 템플릿이 어색하거나(유머×유머 → "유쾌한 웃음 수집가")
 * 확실히 더 나은 이름이 있는 조합만 손으로 짓는다.
 * 없으면 템플릿이 받으므로 빈칸은 생기지 않는다. 계속 늘려도 된다.
 */
const SPECIAL: Record<string, { emoji: string; label: string }> = {
  'humor:humor': { emoji: '🎪', label: '웃음 페스티벌 단골' },
  'dev:informational': { emoji: '🧠', label: '코드 해부학자' },
  'dev:inspiring': { emoji: '🚀', label: '성장형 코드 연금술사' },
  'study:informational': { emoji: '📖', label: '지식 해부학자' },
  'fitness:inspiring': { emoji: '💪', label: '한계를 넘는 사람' },
  'fitness:stimulating': { emoji: '🔥', label: '아드레날린 수집가' },
  'cooking:healing': { emoji: '🍲', label: '마음까지 데우는 미식가' },
  'gaming:stimulating': { emoji: '⚡', label: '승부욕 충전 게이머' },
  'gaming:humor': { emoji: '🎮', label: '웃으며 클리어하는 사람' },
  'music:sad': { emoji: '🌙', label: '새벽 감성 DJ' },
  'music:healing': { emoji: '🎧', label: '소리로 쉬는 사람' },
  'economy:informational': { emoji: '📈', label: '데이터 사냥꾼' },
  'news:anger': { emoji: '🔥', label: '뜨거운 이슈 추적자' },
  'news:informational': { emoji: '📰', label: '팩트 수집가' },
  'travel:humor': { emoji: '🧳', label: '유쾌한 길 위 산책자' },
  'travel:healing': { emoji: '🏝️', label: '눈으로 떠나는 사람' },
  'sports:inspiring': { emoji: '🏆', label: '성장 서사 수집가' },
  'beauty:informational': { emoji: '💄', label: '성분까지 읽는 사람' },
};

/** 뚜렷한 1위가 없을 때. */
const MULTIVERSE = { slug: 'multiverse', emoji: '🌈', label: '취향 멀티버스 여행자' };

/** 1위가 이 비중 미만이면 멀티버스. */
const MIN_TOP_PCT = 25;
/** 1위 / 2위 가 이 배수 미만이면 멀티버스 — 32% vs 31% 는 취향이 아니다. */
const MIN_LEAD_RATIO = 1.2;
/** 태그 최대 개수. */
const MAX_TAGS = 3;

function ratio(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

/**
 * 행동 축 태그. 조건을 만족하는 것만, 위에서부터 최대 3개.
 *
 * 칭호(관심사×톤)와 층을 나눈 이유: 쇼츠 비율 같은 행동 축을 칭호로 쓰면
 * 쇼츠 위주 사용자가 많아 대부분이 같은 칭호를 받는다. 태그는 겹쳐도 되는
 * 물건이므로 여기로 내린다.
 */
function buildTags(stats: TitleInput): string[] {
  const { totals, sessions, interest_match, categories, channel_diversity } = stats;
  const total = totals.total_videos;
  const unique = channel_diversity.unique_channels;
  const candidates: [boolean, string][] = [
    [ratio(totals.shorts_count, total) >= 0.85, '쇼츠 급행열차'],
    [ratio(totals.longform_count, total) >= 0.5, '롱폼 정주행'],
    [
      sessions.longest !== null &&
        sessions.longest.count >= 15 &&
        ratio(sessions.longest.count, total) >= 0.5,
      '토끼굴 여행자',
    ],
    [interest_match.pct >= 70, '취향 정조준'],
    [categories.filter((c) => c.slug !== 'other' && c.pct >= 8).length >= 5, '관심사 뷔페'],
    [unique >= 10 && ratio(channel_diversity.new_channels, unique) >= 0.7, '채널 탐험가'],
    [unique > 0 && ratio(channel_diversity.repeat_channels, unique) >= 0.5, '단골 지킴이'],
    [sessions.peak_hour !== null && sessions.peak_hour <= 4, '심야 항해'],
    [sessions.peak_hour !== null && sessions.peak_hour >= 5 && sessions.peak_hour <= 8, '아침 첫 스크롤'],
  ];

  // 조건을 못 채우면 태그가 하나도 없을 수 있다. 억지로 채우지 않는다.
  return candidates.filter(([on]) => on).map(([, label]) => label).slice(0, MAX_TAGS);
}

export type TitleInput = Pick<
  ReceiptStats,
  'totals' | 'sessions' | 'interest_match' | 'categories' | 'emotions' | 'channel_diversity'
>;

/**
 * 칭호를 만든다. 영상이 하나도 없으면 null (빈 영수증에는 칭호를 붙이지 않는다).
 */
export function buildTitle(stats: TitleInput): ReceiptTitle | null {
  if (stats.totals.total_videos === 0) return null;

  // ── 관심사 1위 ──────────────────────────────────────────────
  // other 는 제외한다. 분류에 실패한 영상이 모이는 통이지 취향이 아니다.
  // other 가 1위인 사용자는 우리 분류가 가장 안 먹힌 사용자이므로,
  // 그에게 칭호를 지어주면 분류 실패를 성격으로 포장하는 셈이 된다.
  const ranked: CategoryStat[] = stats.categories.filter((c) => c.slug !== 'other');
  const top = ranked[0];
  const second = ranked[1];

  const hasClearTop =
    top !== undefined &&
    CHARACTERS[top.slug] !== undefined &&
    top.pct >= MIN_TOP_PCT &&
    (second === undefined || second.pct === 0 || top.pct / second.pct >= MIN_LEAD_RATIO);

  const tags = buildTags(stats);

  if (!hasClearTop) {
    return { slug: MULTIVERSE.slug, emoji: MULTIVERSE.emoji, label: MULTIVERSE.label, tags };
  }

  const character = CHARACTERS[top.slug];

  // ── 감정 톤 1위 ─────────────────────────────────────────────
  const topTone: EmotionStat | undefined = stats.emotions.find((e) => e.count > 0);
  if (!topTone) {
    // 톤이 하나도 판정되지 않았다. 수식어 없이 캐릭터만.
    return { slug: top.slug, emoji: character.emoji, label: character.label, tags };
  }

  const special = SPECIAL[`${top.slug}:${topTone.tone}`];
  if (special) {
    return { slug: top.slug, emoji: special.emoji, label: special.label, tags };
  }

  return {
    slug: top.slug,
    emoji: character.emoji,
    label: `${TONE_MODIFIERS[topTone.tone]} ${character.label}`,
    tags,
  };
}
