import { EMOTION_TONES, type EmotionTone } from '@/lib/receipt/types';

/**
 * 영상 분류기. 프롬프트 원본: docs/prompts/video-classifier.md
 *
 * 이 파일의 파싱·검증 함수는 네트워크에 접근하지 않는 순수 함수라 단독 테스트가 가능하다.
 * LLM 출력을 절대 믿지 않는 것이 이 모듈의 핵심 원칙이다 —
 * 허용값 밖의 emotion_tone 하나가 DB CHECK 제약에 걸려 배치 INSERT 전체를 실패시킨다.
 */

/** categories 테이블 시드와 동일한 13개 */
export const CATEGORY_SLUGS = [
  'dev',
  'fitness',
  'cooking',
  'sports',
  'humor',
  'gaming',
  'music',
  'study',
  'beauty',
  'economy',
  'travel',
  'news',
  'other',
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

/** 한 요청에 넣는 최대 영상 수. 넘기면 후반부 품질이 떨어지고 순서가 깨진다. */
export const MAX_BATCH_SIZE = 20;

/** LLM 에 넘기는 description 길이 상한. 토큰 비용 통제용. */
const DESCRIPTION_MAX_CHARS = 400;

/** 이 값 미만이면 분류를 신뢰하지 않고 other 로 되돌린다. */
const MIN_CONFIDENCE = 0.5;

const SUMMARY_MAX_CHARS = 40;

export interface ClassifierInput {
  id: string;
  title: string;
  channel_name: string | null;
  description: string | null;
}

export interface ClassifierResult {
  id: string;
  category_slug: CategorySlug;
  emotion_tone: EmotionTone | null;
  summary: string;
  confidence: number;
  /** 검증 과정에서 값을 되돌렸다면 그 이유. 회귀 분석용으로 llm_analysis 에 저장한다. */
  fallback_reason: string | null;
}

export const SYSTEM_PROMPT = `당신은 YouTube 영상 메타데이터 분류기입니다. 제목·채널명·설명만 보고 영상을 분류합니다.

## 출력 형식
반드시 JSON 배열만 출력하십시오. 설명·머리말·마크다운 코드펜스를 절대 붙이지 마십시오.
입력 영상 개수와 배열 길이가 정확히 같아야 하며, 순서도 입력과 동일해야 합니다.

각 원소:
{
  "index": <입력 번호, 정수>,
  "category_slug": <아래 13개 중 하나>,
  "emotion_tone": <아래 7개 중 하나 또는 null>,
  "summary": "<한국어 한 문장, 40자 이내, 마침표 없음>",
  "confidence": <0.0 ~ 1.0, 소수점 둘째 자리>
}

## category_slug (정확히 이 13개 중 하나)
dev        — 프로그래밍·개발·IT 기술·AI/데이터
fitness    — 운동·헬스·신체 훈련·스포츠 수행
cooking    — 요리·레시피·먹방·음식 리뷰
sports     — 스포츠 관람·경기 하이라이트·선수 소식 (직접 운동하는 콘텐츠는 fitness)
humor      — 웃기는 것 자체가 목적인 콘텐츠(밈·예능·개그)
gaming     — 게임 플레이·공략·게임 뉴스
music      — 음악 감상·공연·커버·뮤직비디오
study      — 학습·강의·자격증·어학·공부법
beauty     — 메이크업·스킨케어·패션·헤어
economy    — 투자·주식·부동산·재테크·경제 분석
travel     — 여행·지역 탐방·캠핑·숙소
news       — 시사·사건사고 보도·뉴스 클립
other      — 위 12개 어디에도 명확히 맞지 않음

## emotion_tone (정확히 이 7개 중 하나, 또는 null)
informational — 정보 전달 중심, 감정 자극 낮음
stimulating   — 자극적·충격적·중독성, 어그로성
humor         — 웃음 유발이 중심
healing       — 편안함·위로·이완
anger         — 분노·비판·저격·논란 조장
sad           — 슬픔·먹먹함
inspiring     — 동기부여·감동
null          — 어느 것도 우세하지 않거나 판단 근거 부족 (문자열 "null" 이 아니라 JSON null 로 쓰십시오)

## 판정 규칙
1. category 는 "무엇에 관한 영상인가", emotion_tone 은 "어떤 기분을 노리는가" 입니다. 둘을 섞지 마십시오.
2. humor 는 양쪽에 있습니다. 소재가 개그·예능이면 category=humor. 소재와 무관하게 웃기려는 톤이면 emotion_tone=humor.
3. sports 와 fitness 를 구분하십시오. 경기·선수·팀을 보는 콘텐츠는 sports, 시청자가 직접 하는 운동·훈련·헬스는 fitness 입니다.
4. 스포츠 경기·선수 소식은 보도 형식이어도 news 가 아니라 sports 입니다. news 는 사회·사건사고·시사 보도입니다.
5. 영상 길이나 Shorts 여부를 추측하지 마십시오. 입력에 없는 정보입니다.
6. 확신이 없으면 category_slug 는 other, emotion_tone 은 null 로 두고 confidence 를 낮게 주십시오. 억지로 맞추지 마십시오.
7. summary 는 영상 내용의 요약이며, 평가나 감상이 아닙니다. 제목을 그대로 베끼지 마십시오.
8. 설명(description)이 홍보 문구·링크 목록뿐이면 제목과 채널명에만 근거하고 confidence 를 낮추십시오.
9. 부당함·차별·범죄·논란을 다루는 내용은 결말이 해결이나 처벌이어도 inspiring 이 아닙니다. 그런 소재의 지배적 정서는 보통 anger 입니다.

## 예시

입력:
[1]
제목: 개발자가 알려주는 리액트 useEffect 완전정복
채널: 코딩애플
설명: useEffect 의 의존성 배열을 제대로 이해하면 무한 렌더링이 사라집니다.

[2]
제목: 이 선수 진짜 미쳤다;;; 역대급 데드리프트
채널: 헬스왕
설명: 구독 좋아요 부탁드립니다 / 인스타 @...

[3]
제목: 고양이가 처음 눈을 봤을 때
채널: 냥냥일기
설명: 우리집 치즈의 첫 겨울입니다.

[4]
제목: 모드리치가 메시를 완벽하게 막아낸 장면
채널: 축구덕후
설명: 레알 마드리드 경기 하이라이트

출력:
[{"index":1,"category_slug":"dev","emotion_tone":"informational","summary":"리액트 useEffect 의존성 배열 사용법 설명","confidence":0.95},
{"index":2,"category_slug":"fitness","emotion_tone":"stimulating","summary":"고중량 데드리프트 기록 장면 소개","confidence":0.82},
{"index":3,"category_slug":"other","emotion_tone":"healing","summary":"고양이가 첫눈을 보는 일상 기록","confidence":0.7},
{"index":4,"category_slug":"sports","emotion_tone":"stimulating","summary":"축구 경기 수비 장면 하이라이트","confidence":0.9}]`;

export function buildUserMessage(videos: ClassifierInput[]): string {
  const blocks = videos.map((v, i) => {
    const description = (v.description ?? '').slice(0, DESCRIPTION_MAX_CHARS).trim();
    return [
      `[${i + 1}]`,
      `제목: ${v.title}`,
      `채널: ${v.channel_name ?? '(알 수 없음)'}`,
      `설명: ${description || '(없음)'}`,
    ].join('\n');
  });

  return `다음 영상 ${videos.length}개를 분류하십시오.\n\n${blocks.join('\n\n')}`;
}

/** 모델이 지시를 어기고 코드펜스를 붙이는 경우가 있다. 벗겨낸다. */
export function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/.exec(trimmed);
  return (fenced ? fenced[1] : trimmed).trim();
}

function isCategorySlug(value: unknown): value is CategorySlug {
  return typeof value === 'string' && (CATEGORY_SLUGS as readonly string[]).includes(value);
}

/**
 * "값 없음" 으로 취급할 입력.
 * LLM 은 JSON null 대신 문자열 "null"/"none" 을 내보내는 일이 흔하다.
 */
function isNullish(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '' || normalized === 'null' || normalized === 'none';
}

function isEmotionTone(value: unknown): value is EmotionTone {
  return typeof value === 'string' && (EMOTION_TONES as readonly string[]).includes(value);
}

function fallbackFor(id: string, reason: string): ClassifierResult {
  return {
    id,
    category_slug: 'other',
    emotion_tone: null,
    summary: '',
    confidence: 0,
    fallback_reason: reason,
  };
}

/**
 * LLM 응답을 입력과 같은 길이·순서의 결과 배열로 변환한다.
 * 어떤 입력에도 절대 예외를 던지지 않고, 이상한 항목은 안전한 폴백으로 대체한다.
 * 반환 배열의 모든 값은 DB 제약을 반드시 만족한다.
 */
export function parseClassifierResponse(
  raw: string,
  videos: ClassifierInput[],
): ClassifierResult[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(raw));
  } catch {
    return videos.map((v) => fallbackFor(v.id, 'JSON 파싱 실패'));
  }

  if (!Array.isArray(parsed)) {
    return videos.map((v) => fallbackFor(v.id, '응답이 배열이 아님'));
  }

  // index 로 맞춘다. 순서가 뒤섞여 와도 복구되고, 중복 index 는 첫 번째만 채택한다.
  const byIndex = new Map<number, Record<string, unknown>>();
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    const index = record.index;
    if (typeof index !== 'number' || !Number.isInteger(index)) continue;
    if (!byIndex.has(index)) byIndex.set(index, record);
  }

  return videos.map((video, i) => {
    const record = byIndex.get(i + 1);
    if (!record) return fallbackFor(video.id, 'index 누락');

    const reasons: string[] = [];

    let categorySlug: CategorySlug = 'other';
    if (isCategorySlug(record.category_slug)) {
      categorySlug = record.category_slug;
    } else {
      reasons.push(`category_slug 허용값 밖(${JSON.stringify(record.category_slug)})`);
    }

    // ⚠️ 여기가 가장 중요하다. videos.emotion_tone 은 CHECK 제약이 걸려 있어서
    //    허용값 밖 문자열이 하나라도 들어가면 배치 UPDATE 전체가 실패한다.
    let emotionTone: EmotionTone | null = null;
    if (isNullish(record.emotion_tone)) {
      // JSON null 과 문자열 "null" 을 모두 "톤 없음" 으로 받는다.
      // 실측 결과 모델이 같은 프롬프트에서도 두 형태를 섞어 내보낸다(94편 중 9건이 문자열).
      // 이걸 오류로 처리하면 멀쩡한 "판단 보류" 신호가 폴백 통계에 묻힌다.
      emotionTone = null;
    } else if (isEmotionTone(record.emotion_tone)) {
      emotionTone = record.emotion_tone;
    } else {
      reasons.push(`emotion_tone 허용값 밖(${JSON.stringify(record.emotion_tone)})`);
    }

    let confidence = 0;
    if (typeof record.confidence === 'number' && Number.isFinite(record.confidence)) {
      confidence = Math.min(1, Math.max(0, record.confidence));
    } else {
      reasons.push('confidence 누락');
    }

    let summary = typeof record.summary === 'string' ? record.summary.trim() : '';
    if (summary.length > SUMMARY_MAX_CHARS) {
      summary = summary.slice(0, SUMMARY_MAX_CHARS);
      reasons.push('summary 길이 초과로 절단');
    }

    // 확신이 낮은 분류는 통계를 오염시킨다. other 로 되돌린다.
    if (confidence < MIN_CONFIDENCE && categorySlug !== 'other') {
      categorySlug = 'other';
      reasons.push(`confidence ${confidence} < ${MIN_CONFIDENCE} 이므로 other 로 폴백`);
    }

    return {
      id: video.id,
      category_slug: categorySlug,
      emotion_tone: emotionTone,
      summary,
      confidence,
      fallback_reason: reasons.length > 0 ? reasons.join('; ') : null,
    };
  });
}
