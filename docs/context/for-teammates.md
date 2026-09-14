# SCROLL RECEIPT — 팀원(B·C)용 AI 에이전트 컨텍스트

> 이 문서는 B·C가 Codex(또는 다른 AI)와 작업 시작할 때 **첫 프롬프트에 통째로 붙여넣거나 워크스페이스 지침에 등록**해야 함.
> Codex는 프로젝트 히스토리를 몰라서 이 컨텍스트 없이는 스키마 벗어난 코드를 만듦.

---

## 1. 프로젝트 한 문장

사용자의 유튜브 시청기록(Google Takeout 업로드)을 AI로 분석해서 "**주의력 사용 내역서(Receipt)**"를 발행하는 웹앱. 스크린타임 앱과 달리 시간이 아니라 관심의 방향을 보여줌. 원티드 AI Championship 2026, 9/20 마감.

## 2. 기술 스택 (확정)

- **프론트 + API**: Next.js 14+ (App Router), TypeScript, Tailwind CSS
- **DB + Auth**: Supabase (PostgreSQL, Google OAuth 전용)
- **LLM**: Anthropic Claude API
- **외부 API**: YouTube Data API v3
- **배포**: Vercel (main 브랜치 자동 배포)

## 3. DB 스키마 (이미 마이그레이션 적용됨 — 임의 변경 금지)

**5개 테이블. 컬럼명·타입 그대로 참조. 변경 필요하면 A(성열)에게 요청.**

### profiles
- `id uuid PK` (auth.users FK)
- `display_name text`
- `avatar_url text`
- `interests text[]` — categories.slug 배열 (예: `['dev', 'fitness']`)
- `onboarded_at timestamptz` — nullable, 온보딩 완료 시각
- `created_at`, `updated_at`

### categories (13개 seed 완료)
- `id serial PK`
- `slug text unique` — 값 목록: `dev, fitness, cooking, politics, humor, gaming, music, study, beauty, economy, travel, news, other`
- `name_ko text`
- `emoji text`
- `sort_order int`

### videos (사용자 공유 캐시)
- `id text PK` — YouTube video ID
- `title text` (NOT NULL)
- `channel_id text`, `channel_name text`
- `duration_seconds int`
- `is_short boolean` — **GENERATED (duration_seconds <= 60), 직접 INSERT/UPDATE 하지 마**
- `description text`
- `published_at timestamptz`
- `category_id int` FK → categories
- `emotion_tone text` — **CHECK 제약. 허용 값만: `informational, stimulating, humor, healing, anger, sad, inspiring` (또는 NULL)**
- `llm_summary text`, `llm_analysis jsonb`
- `analyzed_at timestamptz` — NULL = 아직 분석 안 됨

### view_events
- `id bigserial PK`
- `user_id uuid` FK → auth.users
- `video_id text` FK → videos
- `watched_at timestamptz`
- `source text` — 값: `takeout | quick_preview | extension`
- **UNIQUE(user_id, video_id, watched_at)** — 재업로드 시 ON CONFLICT DO NOTHING

### receipts
- `id bigserial PK`
- `user_id uuid` FK
- `receipt_date date`
- `stats jsonb` — {total_videos, categories, top_channels, sessions, ...}
- **UNIQUE(user_id, receipt_date)** — 재생성은 ON CONFLICT DO UPDATE

## 4. 보안 규칙 (필수)

### 환경변수 접두어
`.env.local`에 6개 값. 접두어로 노출 범위 결정:

- `NEXT_PUBLIC_*` = **브라우저에서 접근 가능** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- **접두어 없음** = **서버 전용, 절대 클라이언트 코드에 임포트 X**:
  - `SUPABASE_SERVICE_ROLE_KEY` (RLS 우회 권한, 노출 시 DB 전체 뚫림)
  - `ANTHROPIC_API_KEY` (LLM 비용 폭탄)
  - `YOUTUBE_API_KEY`
  - `SUPABASE_DB_PASSWORD`

### RLS (Row Level Security)
모든 테이블에 활성화됨.
- **브라우저(anon key)**: 본인 데이터만 접근 가능 (`view_events`, `receipts` 등에 `auth.uid() = user_id` 정책)
- **서버(service_role)**: 전권. `videos` 벌크 UPSERT·LLM 분석 등은 반드시 서버에서
- **RLS 정책 변경은 A만 함**

## 5. Supabase 클라이언트 사용 규칙

### 브라우저 컴포넌트에서
```typescript
import { createBrowserClient } from '@supabase/ssr'
const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)
```

### 서버 컴포넌트 / API Route에서
```typescript
import { createServerClient } from '@supabase/ssr'
// 또는 벌크 작업용:
import { createClient } from '@supabase/supabase-js'
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!   // 절대 브라우저 X
)
```

## 6. Auth 흐름

- **Google OAuth만**. 이메일/비번 회원가입 UI 만들지 마
- Supabase 대시보드에서 Google Provider 활성화 (C 담당)
- 회원가입 시 `profiles` row가 트리거로 자동 생성 — **클라이언트/서버에서 명시 INSERT 하지 마**
- 온보딩(관심분야 선택)은 profiles.onboarded_at NULL 여부로 판단

## 7. 데이터 흐름 (C 담당)

Takeout 업로드 → Receipt 생성 순서:

1. 사용자가 `watch-history.json` 업로드 (파일 큼 → 스트리밍 파싱 권장)
2. 각 항목에서 추출:
   - video ID: `titleUrl`에서 `v=` 파라미터
   - `time` (ISO 8601)
   - `title`
   - `subtitles[0].name` → channel_name
3. video ID를 50개씩 배치로 **YouTube Data API v3** 호출 → duration, description, categoryId
4. `videos` UPSERT (ON CONFLICT (id) DO UPDATE SET ...) — 메타만 저장
5. `view_events` INSERT (ON CONFLICT DO NOTHING)
6. LLM 분류 큐 트리거 → analyzed_at IS NULL인 videos 배치 처리 (A의 API 호출)

## 8. Receipt 데이터 구조 (B가 UI 만들 때 참고)

`receipts.stats` jsonb 예상 구조 (최종은 A가 확정):

```json
{
  "total_videos": 47,
  "shorts_count": 41,
  "longform_count": 6,
  "sessions": [
    {"start_ts": "2026-09-10T23:47:00+09:00", "end_ts": "2026-09-11T00:12:00+09:00", "count": 18}
  ],
  "categories": [
    {"slug": "humor", "name_ko": "유머", "emoji": "😂", "count": 15, "pct": 32}
  ],
  "top_channels": [
    {"channel_name": "채널명", "count": 8}
  ],
  "new_channels_count": 3,
  "repeat_channels_count": 8,
  "interest_match_pct": 12,
  "emotion_distribution": {
    "stimulating": 22, "humor": 15, "informational": 6, "healing": 4
  }
}
```

필드명·구조 확정은 A와 B 통합 미팅(Day 4)에서.

## 9. 코딩 컨벤션

- **린트·포맷**: ESLint + Prettier (C 초기 설정, 팀 전원 자동 적용)
- **브랜치**: `feat/b-*` (B), `feat/c-*` (C), `feat/a-*` (A)
- **PR**: main 직접 push 금지. 최소 1명 리뷰 후 병합
- **커밋 메시지**: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`)
- **한글 코멘트 OK**, 변수·함수명은 영문
- **파일 경로 규칙**: Next.js 스캐폴딩 후 확정. 지금은 App Router 기본 구조 준수

## 10. 절대 만들지 말 것 (스코프 컷)

- **Chrome 확장** — v2 로드맵. MVP는 웹앱만
- **시청 지속시간(분) 표시** — Takeout에 없는 데이터. 대신 영상 개수·카테고리 강조
- **Instagram Reels 지원** — MVP는 YouTube Shorts만
- **커스텀 로그인 UI** — Google OAuth만
- **자동 receipt 생성 크론잡** — v2. MVP는 사용자 요청 시 생성
- **공개 share URL** — v2. MVP는 PNG 다운로드 공유

## 11. AI 에이전트에게 물어볼 때 팁

Codex 시작할 때:
1. **이 문서 전문을 시스템 프롬프트/워크스페이스 지침에 등록**
2. 자기 담당 파트 명시 ("나는 B, 프론트엔드·Receipt UI 담당")
3. 오늘 태스크 명시 ("Takeout 파서 API route 구현" 등)
4. 관련 파일이 있으면 함께 컨텍스트로 첨부

## 12. 소통 채널·주기

- 매일 저녁 15분 스크럼 (카톡·통화): 오늘 한 것 / 내일 할 것 / 막힌 것
- 스키마·API 변경 필요 시 A에게 카톡 즉시 요청
- Day 4 (9/13) 첫 통합 미팅 — 이때까지 각자 파트 스켈레톤 완성 목표

## 13. 문서 링크

- 대회 브리핑 v2 전문: Claude Project 문서 `팀 브리핑 v2 — SCROLL RECEIPT`
- 리포 요약: `docs/BRIEFING.md`
- Supabase 스키마 SQL 히스토리: Supabase Dashboard → SQL Editor → Saved queries
