# 영상 분류 프롬프트 — video-classifier

> 담당: A (김성열) · 작성일 2026-09-14 · 상태: **초안 v0.1 (미검증)**
> 소비처: `POST /api/analyze-batch` → `videos.category_id`, `videos.emotion_tone`, `videos.llm_summary`, `videos.llm_analysis`

---

## 1. 이 프롬프트가 하는 일

YouTube 영상의 **메타데이터만** 보고 (실제 영상 시청 X) 다음 4가지를 판정한다.

| 출력 | 타입 | DB 컬럼 | 제약 |
|---|---|---|---|
| `category_slug` | string | `videos.category_id` (FK 변환) | `categories.slug` 13개 중 **정확히 하나** |
| `emotion_tone` | string \| null | `videos.emotion_tone` | 허용값 7개 중 하나 또는 null (**DB CHECK 제약**) |
| `summary` | string | `videos.llm_summary` | 한국어 1문장, 40자 이내 |
| `confidence` | number | `videos.llm_analysis` | 0.0–1.0 |

**입력**: `title`, `channel_name`, `description`(앞 400자로 절단)
**입력에 없는 것**: 썸네일, 자막, 조회수, 좋아요, 시청 지속시간 → 프롬프트가 이걸 가정하면 안 됨

---

## 2. 배치 구조 (비용 설계)

한 영상 = 한 API 콜로 하면 안 된다.

- 사용자 1명의 하루 시청 ≈ 40~60개
- 콜당 고정 오버헤드(시스템 프롬프트 ~1,200토큰)가 영상당 반복되면 **토큰의 90%가 프롬프트 재전송**
- ANTHROPIC_API_KEY 한도: $5 크레딧 / $20 월 상한 → 낭비 여유 없음

**결정: 한 요청당 영상 20개 배치.**

- 시스템 프롬프트는 1회만 전송, 유저 메시지에 영상 20개를 번호 매겨 나열
- 출력은 입력과 **같은 길이·같은 순서**의 JSON 배열
- 20개를 넘기면 후반부 항목의 품질이 떨어지고 순서 정렬이 깨지는 경향이 있으므로 상한을 둔다
- 배치 단위로 실패 시 재시도. 개별 항목 실패는 `other` / `confidence: 0`으로 폴백

**모델**: 비용상 Haiku 계열(가장 저렴한 등급)이 적합. 정확한 모델 ID는 배포 직전 <https://docs.claude.com/en/docs/about-claude/models> 에서 확인할 것 — 하드코딩하지 말고 `.env`의 `ANTHROPIC_MODEL`로 뺀다.

**캐싱**: `videos`는 사용자 공유 캐시고 `analyzed_at IS NULL`인 행만 분석 대상(`idx_videos_needs_analysis` 인덱스가 이미 이걸 위해 있음). 인기 영상은 첫 사용자 1명만 비용을 낸다.

---

## 3. 분류 체계

### 3.1 category_slug (13개, `categories` 테이블과 1:1)

| slug | 판정 기준 | 대표 예시 |
|---|---|---|
| `dev` | 프로그래밍, 개발, IT 기술, AI/데이터 | 코딩 튜토리얼, 개발자 브이로그, 신기술 리뷰 |
| `fitness` | 운동, 헬스, 신체 훈련, 스포츠 수행 | 3분할 루틴, 데드리프트 자세, 홈트 |
| `cooking` | 요리, 레시피, 먹방, 음식 리뷰 | 자취 요리, 맛집 탐방, 먹방 |
| `politics` | 정치인, 정당, 정책, 선거, 이념 논쟁 | 국회 발언, 정치 시사 토론 |
| `humor` | **웃기는 것 자체가 목적인 콘텐츠** | 밈, 예능 하이라이트, 개그 스케치 |
| `gaming` | 게임 플레이, 공략, 게임 뉴스 | 롤 하이라이트, 신작 리뷰 |
| `music` | 음악 감상·공연·커버·뮤비 | MV, 라이브, 커버, 플레이리스트 |
| `study` | 학습, 강의, 자격증, 어학, 공부법 | 수능 강의, 토익, 스터디윗미 |
| `beauty` | 메이크업, 스킨케어, 패션, 헤어 | 데일리 메이크업, 룩북 |
| `economy` | 투자, 주식, 부동산, 재테크, 경제 분석 | 주식 브리핑, 부동산 전망 |
| `travel` | 여행, 지역 탐방, 캠핑, 숙소 | 일본 여행 브이로그, 차박 |
| `news` | 시사·사건사고 보도, 뉴스 클립 | 뉴스 앵커 리포트, 속보 |
| `other` | 위 12개 어디에도 명확히 안 맞음 | 일상 브이로그, 동물, ASMR, 종교 |

### 3.2 emotion_tone (7개 + null)

영상이 시청자에게 **주로 유발하려는 정서**. 주제가 아니라 **톤**이다.

| 값 | 정의 |
|---|---|
| `informational` | 정보 전달이 중심, 감정 자극이 낮음 |
| `stimulating` | 자극적·충격적·중독성. 어그로 썸네일, 자극적 제목, 짧은 호흡 |
| `humor` | 웃음 유발이 중심 |
| `healing` | 편안함·위로·이완 (ASMR, 잔잔한 브이로그, 자연) |
| `anger` | 분노·비판·저격·논란 조장 |
| `sad` | 슬픔·먹먹함·감정적 무게 |
| `inspiring` | 동기부여·감동·의욕 고취 |
| `null` | 위 7개 중 어느 것도 우세하지 않거나, 판단할 정보가 부족 |

---

## 4. 모호성 해소 규칙 (중요)

이 4개를 프롬프트에 명시하지 않으면 출력이 흔들린다.

1. **`humor`가 카테고리에도 감정에도 있다.**
   → 카테고리 `humor`는 **소재가 개그·예능**일 때. 감정 `humor`는 **어떤 소재든 웃기려는 톤**일 때.
   → 개그 영상이면 둘 다 `humor`가 정상. 반대로 코딩 강의를 웃기게 만든 영상은 `category=dev`, `emotion=humor`.

2. **`news` vs `politics`**
   → 정치인·정책·선거가 **주된 소재**면 `politics`. 사건사고·재난·일반 보도면 `news`.

3. **`news` vs `informational`**
   → `news`는 카테고리, `informational`은 톤. 뉴스 클립은 대개 `category=news`, `emotion=informational` 또는 `stimulating`.

4. **Shorts 보정 금지.**
   → 입력에 길이 정보가 없다. 영상이 Shorts인지 추측하지 말고, 그걸 근거로 `stimulating`을 주지 마라. `is_short`는 DB에서 `duration_seconds`로 자동 계산된다.

5. **확신이 없으면 낮은 confidence + `other`/`null`.**
   → 억지로 12개 카테고리에 끼워맞추면 Receipt 통계가 오염된다. `confidence < 0.5`면 파이프라인에서 `other`로 강제 폴백.

---

## 5. 프롬프트 본문 (v0.1)

### 5.1 System

```
당신은 YouTube 영상 메타데이터 분류기입니다. 제목·채널명·설명만 보고 영상을 분류합니다.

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
politics   — 정치인·정당·정책·선거·이념 논쟁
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
null          — 어느 것도 우세하지 않거나 판단 근거 부족

## 판정 규칙
1. category는 "무엇에 관한 영상인가", emotion_tone은 "어떤 기분을 노리는가"입니다. 둘을 섞지 마십시오.
2. humor는 양쪽에 있습니다. 소재가 개그·예능이면 category=humor. 소재와 무관하게 웃기려는 톤이면 emotion_tone=humor.
3. 정치인·정책·선거가 주된 소재면 politics, 일반 사건사고 보도면 news입니다.
4. 영상 길이나 Shorts 여부를 추측하지 마십시오. 입력에 없는 정보입니다.
5. 확신이 없으면 category_slug는 other, emotion_tone은 null로 두고 confidence를 낮게 주십시오. 억지로 맞추지 마십시오.
6. summary는 영상 내용의 요약이며, 평가나 감상이 아닙니다. 제목을 그대로 베끼지 마십시오.
7. 설명(description)이 홍보 문구·링크 목록뿐이면 제목과 채널명에만 근거하고 confidence를 낮추십시오.
```

### 5.2 User (배치)

```
다음 영상 {N}개를 분류하십시오.

[1]
제목: {title}
채널: {channel_name}
설명: {description 앞 400자}

[2]
제목: ...
채널: ...
설명: ...

... (최대 20개)
```

### 5.3 Few-shot (system 말미에 붙일 예시)

```
## 예시

입력:
[1]
제목: 개발자가 알려주는 리액트 useEffect 완전정복
채널: 코딩애플
설명: useEffect의 의존성 배열을 제대로 이해하면 무한 렌더링이 사라집니다.

[2]
제목: 이 선수 진짜 미쳤다;;; 역대급 데드리프트
채널: 헬스왕
설명: 구독 좋아요 부탁드립니다 / 인스타 @...

[3]
제목: 고양이가 처음 눈을 봤을 때
채널: 냥냥일기
설명: 우리집 치즈의 첫 겨울입니다.

출력:
[{"index":1,"category_slug":"dev","emotion_tone":"informational","summary":"리액트 useEffect 의존성 배열 사용법 설명","confidence":0.95},
{"index":2,"category_slug":"fitness","emotion_tone":"stimulating","summary":"고중량 데드리프트 기록 장면 소개","confidence":0.82},
{"index":3,"category_slug":"other","emotion_tone":"healing","summary":"고양이가 첫눈을 보는 일상 기록","confidence":0.7}]
```

---

## 6. 파이프라인 측 방어 코드 (프롬프트를 믿지 말 것)

LLM 출력을 DB에 넣기 전 **반드시** 통과시킬 검증:

```ts
const CATEGORY_SLUGS = ['dev','fitness','cooking','politics','humor','gaming',
  'music','study','beauty','economy','travel','news','other'] as const;
const EMOTION_TONES = ['informational','stimulating','humor','healing',
  'anger','sad','inspiring'] as const;
```

1. 배열 길이 ≠ 입력 개수 → 배치 전체 재시도(1회), 재실패 시 개별 폴백
2. `index` 누락·중복 → 해당 항목 폴백
3. `category_slug`가 13개 밖 → `other`, `confidence = 0`
4. `emotion_tone`이 7개 밖 → `null` (**DB CHECK 제약에 걸려 INSERT 전체가 실패함. 반드시 사전 차단**)
5. `confidence < 0.5` → `category_slug = 'other'`로 강제
6. `summary` 길이 > 40 → 절단
7. 코드펜스(```json)가 붙어 나오면 벗겨내고 파싱 — 모델이 지시를 어길 수 있음

**`llm_analysis` jsonb에 저장할 것**: 원본 응답, 사용 모델 ID, 프롬프트 버전, 폴백 적용 여부. 나중에 프롬프트 개선 시 회귀 비교용.

---

## 7. 검증 계획 (미실행)

**샘플**: A의 Takeout `watch-history.json`에서 30개 추출
- 13개 카테고리를 가능한 한 고르게 커버
- Shorts·롱폼 섞기
- **모호 케이스 5개 의도적 포함** (예: 개그톤 코딩 영상, 정치 소재 예능, 광고성 설명문)

**절차**
1. 30개에 대해 A가 정답 라벨을 수동 작성 (`category_slug`, `emotion_tone`)
2. 프롬프트 실행 → 출력 비교
3. 측정: category 정확도, emotion 정확도, `other` 남발률, 평균 confidence
4. **합격선: category ≥ 85%, emotion ≥ 70%** (emotion은 본질적으로 주관적이라 기준을 낮게 잡음)
5. 미달 시 오분류 케이스를 few-shot에 추가 → 재측정

**검증 스크립트는 Next.js 스캐폴딩과 무관하게 단독 `tsx` 스크립트로 먼저 작성 가능.**

---

## 8. 미결 사항

- [ ] `emotion_tone` 7개 분류 체계를 B와 공유 — Receipt UI에 감정 분포를 어떻게 그릴지에 따라 값이 바뀔 수 있음
- [ ] `description` 절단 길이 400자 적정성 — 실데이터로 토큰 비용 측정 후 조정
- [ ] 배치 20개 상한의 실제 품질 한계 검증
- [ ] Upstage Solar 병행 사용 여부 (저비용 대량 처리) — MVP에서는 보류 권장, 모델 2개는 검증 부담 2배
