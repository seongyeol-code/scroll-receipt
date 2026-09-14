# `receipts.stats` 계약 — v1

> 담당: A (김성열) · 2026-09-14 · 상태: **확정 (B 확인 대기 항목 2개)**
> 예시 데이터: [`receipt-stats.example.json`](./receipt-stats.example.json)
> 타입: `lib/receipt/types.ts` · 계산: `lib/receipt/computeStats.ts`

---

## 0. 이 문서가 정하는 것

`receipts.stats` (jsonb) 에 들어가는 JSON 구조. **A(백엔드)와 B(Receipt UI) 사이의 유일한 계약.**
스캐폴딩·DB·API 가 준비되기 전이라도 B 는 `receipt-stats.example.json` 하나로 UI 를 완성할 수 있다.

예시 JSON 의 숫자는 B 의 디자인 시안 샘플(24개 영상, 관심사 75%, 감정 7종)과 **정확히 일치**한다.
손으로 쓴 게 아니라 실제 계산 함수를 통과시켜 생성했으므로, 목 데이터가 곧 계약 검증이다.

```bash
npx tsx scripts/build-receipt-mock.ts   # 목 재생성 + 시안 숫자 대조
npx tsx lib/receipt/receipt.test.ts     # 계산 로직 엣지 케이스
```

---

## 1. 버전 정책 ⚠️

`receipts.stats` 는 **스냅샷**이다. 한 번 생성된 영수증은 그 시점의 구조를 영원히 갖는다.
나중에 구조를 바꿔도 **과거 영수증은 옛 구조 그대로 DB 에 남아 있다.**

- 최상위에 `version: 1` 을 둔다.
- 구조를 바꿀 때 `STATS_VERSION` 을 올린다.
- 프론트는 `version` 으로 분기하거나, 최소한 모르는 버전에서 죽지 않아야 한다.

이걸 안 하면 제출 후 스키마를 한 번만 바꿔도 과거 영수증이 전부 깨진다.

---

## 2. 전체 구조

```jsonc
{
  "version": 1,
  "receipt_no": 1,                      // 이 사용자의 N번째 영수증. "#0001" 표기용
  "receipt_date": "2026-09-10",         // KST, 04시 경계 (3장 참조)
  "generated_at": "2026-09-11T03:12:00+09:00",

  "totals": {
    "total_videos": 24,                 // "기록된 영상 24개"
    "analyzed_videos": 24,              // LLM 분석 완료 수
    "toned_videos": 24,                 // 감정 톤이 판정된 수 = emotions 분모
    "shorts_count": 20,
    "longform_count": 4,
    "unknown_length_count": 0           // 라이브 등 길이 미상
  },

  "sessions": {
    "count": 4,                         // "시청 세션 4회"
    "peak_hour": 22,                    // 0-23 정수. "기록이 가장 많았던 시간대"
    "longest": { "start_ts": "...", "end_ts": "...", "count": 12 },  // 가장 많이 본 세션
    "list": [ { "start_ts": "...", "end_ts": "...", "count": 12 } ]
  },

  "interest_match": {
    "matched": 18,                      // "18 / 24개" 의 18
    "total": 24,
    "pct": 75                           // "관심사 일치도 75%"
  },

  "categories": [                       // ATTENTION BREAKDOWN. count 내림차순
    { "slug": "dev", "name_ko": "기술 · 개발", "emoji": "💻", "count": 12, "pct": 50 }
  ],

  "emotions": [                         // 영상의 감정 톤. 항상 7개 전부
    { "tone": "informational", "label_ko": "정보전달", "count": 10, "pct": 42 }
  ],

  "top_channels": [                     // 자주 찾은 채널 Top 3
    { "rank": 1, "channel_id": "UC_...", "channel_name": "매일 배우는 개발", "count": 6 }
  ],

  "channel_diversity": {
    "unique_channels": 11,
    "new_channels": 3,
    "repeat_channels": 8
  },

  "note": "오늘은 배움에 가장 많이 눈길이 갔어요."   // TODAY'S NOTE. LLM 생성, 30자 이내, null 가능
}
```

---

## 3. 결정 사항

### 3.1 하루의 경계는 KST **04:00**

자정이 아니다. 새벽 1시 시청은 **전날 영수증**에 들어간다.

이유: 이 서비스의 핵심 장면이 "밤에 스크롤하다 정신 차려보니 새벽"인데, 자정으로 자르면 그 세션이
두 영수증으로 쪼개져 서사가 죽는다. 인수인계 문서의 stats 예시에도 `23:47 → 00:12` 세션이 있었다.

```
2026-09-10 04:00:00 KST  ≤  receipt_date "2026-09-10"  <  2026-09-11 04:00:00 KST
```

구현: `receiptDateFor(watched_at)` — `(KST 시각 - 4시간)` 의 날짜.
한국은 서머타임이 없으므로 고정 오프셋 +09:00 으로 안전하다.

### 3.2 세션은 영상 간 간격 **30분 초과**로 분리

- 30분 **이하** = 같은 세션 (정확히 30분은 붙인다)
- `sessions.list` 는 시간순
- `sessions.count` = 리스트 길이

### 3.2-1 `sessions.longest` — 가장 많이 본 세션

영수증에서 가장 강한 숫자다. 실데이터가 그걸 증명했다.

A 의 2026-09-13 실측: 총 94편 중 **77편이 한 세션(12:24~14:15, 110분)** 에 몰려 있었다.
평균 86초에 한 편. `count: 4` 만 보여주면 이 사실이 통째로 사라진다.

- 동점이면 이른 세션
- 영상이 없으면 `null`
- 프론트는 `end_ts - start_ts` 로 소요 시간을 계산해 "77편 · 110분" 형태로 쓴다

### 3.3 `peak_hour` 는 정수 0–23

- 문자열 `"22-23시"` 가 아니라 숫자 `22` 를 내려준다. 표기는 프론트 책임.
- 동점이면 **이른 시각**
- 영상 0개면 `null`

### 3.4 퍼센트는 정수, **합계 100을 백엔드가 보장**

`categories` 와 `emotions` 의 `pct` 합은 항상 정확히 100 이다 (전체가 0인 경우 제외).

독립적으로 반올림하면 합이 99나 101이 된다. 영수증은 숫자가 맞아떨어져야 진짜처럼 보이는 UI 라서,
합이 안 맞으면 즉시 가짜 티가 난다. 그래서 **최대잔여법(largest remainder)** 으로 보정한다.

`interest_match.pct` 는 합계 제약이 없으므로 단순 반올림이다.

### 3.5 `emotions` 는 **항상 7개 전부**

`count: 0` 인 톤도 배열에 남는다. B 시안이 "분노 0개 / 슬픔 0개" 줄을 유지하기 때문.
정렬은 count 내림차순, 동점이면 `EMOTION_TONES` 선언 순서.

7종은 `videos.emotion_tone` 의 CHECK 제약과 동일하다:

| tone | label_ko |
|---|---|
| `informational` | 정보전달 |
| `stimulating` | 자극적 |
| `humor` | 유머 |
| `healing` | 힐링 |
| `anger` | 분노 |
| `sad` | 슬픔 |
| `inspiring` | 동기부여 |

`label_ko` 를 JSON 에 함께 내려주는 이유: `categories` 와 달리 감정 톤은 별도 테이블이 없어서
한국어 표기가 DB 에 존재하지 않는다. 프론트 하드코딩을 막으려면 백엔드가 같이 보내야 한다.

### 3.6 `categories` 는 `count: 0` 인 항목을 **넣지 않는다**

`emotions` 와 반대다. 감정은 7종 고정 목록이지만 카테고리는 13개(변경 예정)라서
0인 줄을 전부 그리면 영수증이 무의미하게 길어진다.

### 3.7 분류 실패는 `other` 로 흡수

`category_slug` 가 NULL 인 영상(분석 실패·미분석)은 `other` 로 합산한다.
LLM 파이프라인의 폴백 규칙(`confidence < 0.5 → other`)과 동일한 취급이라 일관된다.

단 **관심사 일치(`interest_match.matched`)에는 포함하지 않는다.** 모르는 걸 일치로 세면 안 된다.

### 3.8 길이 미상 영상

라이브 스트림은 YouTube 가 duration 을 `"P0D"` 로 준다. 이걸 0초로 파싱하면
`is_short (duration_seconds <= 60)` 가 `true` 가 되어 **라이브가 전부 Shorts 로 집계된다.**

→ `duration_seconds` 를 NULL 로 두고, `unknown_length_count` 로 따로 센다.

```
shorts_count + longform_count + unknown_length_count === total_videos   // 항상 성립
```

---

## 4. 프론트(B) 사용 규칙

### 4.1 카테고리 이름을 코드에 박지 말 것

`name_ko` 를 그대로 렌더링한다. 카테고리 목록은 아직 확정이 아니고 변경될 예정이라,
하드코딩하면 카테고리 하나 바뀔 때마다 UI 코드를 고쳐야 한다.

### 4.2 상위 N개만 표시할 때 "기타" 계산

`categories` 는 **전체**를 내려준다. 상위 3개만 그리고 싶으면:

```ts
const shown = stats.categories.slice(0, 3);
const restPct = 100 - shown.reduce((a, c) => a + c.pct, 0);
const restCount = stats.totals.total_videos - shown.reduce((a, c) => a + c.count, 0);
```

전체 합이 정확히 100 이므로 이 뺄셈은 항상 맞는다.

### 4.3 이모지

`emoji` 를 내려주지만 종이 영수증 미학에는 안 맞을 수 있다. 안 쓰면 무시하면 된다.
공유 PNG 에서만 쓰는 것도 방법. `null` 일 수 있으므로 없을 때를 처리할 것.

### 4.4 빈 영수증

`total_videos: 0` 인 날:

- `categories: []`, `top_channels: []`, `sessions.list: []`
- `sessions.peak_hour: null`
- `emotions` 는 **7줄 유지**, 전부 `count: 0, pct: 0`
- `interest_match: { matched: 0, total: 0, pct: 0 }`

감정 막대가 전부 0인 화면이 그려지므로, 빈 상태 UI 를 따로 만들지 안 만들지 정해야 한다.

---

## 4-1. 실데이터 검증 (2026-09-14)

A 의 Takeout 2026-09-13 분으로 파이프라인 전체를 관통시킨 결과.
Takeout 파싱 → YouTube Data API → LLM 분류 → 영수증 생성까지 실제로 동작함.

```
총 94편 · 분석 94 · 톤 판정 80 · Shorts 80 / 롱폼 14
세션 4회, 최장 77편(110분), 피크 13시
관심사 일치 74/94 = 79%
카테고리 10종: 유머 32%, 게임 25%, 기타 13%, 스포츠 12%, 운동 10%,
              요리 3%, 음악 2%, 경제·뉴스·공부 각 1%
감정 5종: 유머 46%, 정보전달 23%, 자극적 20%, 동기부여 9%, 힐링 2%
고유 채널 77 (Top1 롤드비 4편)
```

정합성 전부 통과: 카테고리 % 합 100, 감정 count 합 = toned_videos(80), 감정 % 합 100.

**이 검증으로 드러난 것**

1. **카테고리가 10줄까지 나온다.** 시안은 3줄 기준이었다.
   상위 N개 + 기타 합산 규칙(4.2절)이 선택이 아니라 필수가 됐다.
2. **최장 세션이 핵심 숫자다.** 3.2-1 절 참조.
3. `channel_diversity.new_channels` 가 77(전부 신규)로 나온다.
   이 사용자의 이전 시청 이력이 DB 에 없기 때문이다. 버그가 아니라 데이터 부족이며,
   실제 서비스에서 전체 기록을 올리면 자연히 해소된다.

---

## 5. B 확인 대기 2건

1. **`categories` 표시 줄 수** — 상위 몇 개까지 그리고 나머지를 "기타"로 합칠지.
   제안: 상위 4개 + 기타 1줄 = 최대 5줄.
2. **빈 영수증 화면** — 별도 빈 상태 디자인이 필요한지.

---

## 6. 아직 확정 아닌 것

- **카테고리 13개 목록.** `politics` 는 공유 PNG 에 정치 성향이 노출되는 문제로 제거 예정(→ `news` 흡수).
  추가 후보(`동물·펫`, `일상 브이로그`, `스포츠 관람`, `예능·드라마`)는 A 의 Takeout 실데이터로
  `other` 비율을 측정한 뒤 결정한다. **카테고리가 바뀌어도 이 계약의 구조는 바뀌지 않는다.**
- **`note` 생성 프롬프트.** `docs/prompts/video-classifier.md` 와 별도 프롬프트로 뺄지,
  분류 배치 마지막에 이어붙일지 미정.
- `sessions.list` 를 UI 가 실제로 쓸지. 안 쓰면 v2 에서 뺀다.
