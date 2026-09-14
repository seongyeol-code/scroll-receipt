# SCROLL RECEIPT

> Attention Portfolio Receipt for YouTube consumption.
> 원티드 AI Championship 2026 · 3인 팀

**태그라인**: 오늘 당신이 스크롤해서 얻은 건 무엇인가요?

## 로컬 실행

Node.js 20.9 이상과 pnpm이 필요합니다. 의존성은 `pnpm-lock.yaml`로 관리합니다.

```sh
pnpm install
pnpm dev
```

브라우저에서 http://localhost:3000 을 엽니다. 종료는 터미널에서 Ctrl+C.
현재 랜딩과 샘플 영수증은 API 키 없이 실행됩니다.
로그인, 업로드, 분석, PNG 다운로드는 후속 통합 범위입니다.

- 첫 화면: `src/app/page.tsx`
- 색상·레이아웃: `src/app/globals.css` (`:root`에서 색상을 변경)
- 영수증 화면: `src/components/receipt-card.tsx`
- 임시 데이터 구조·샘플: `src/lib/receipt.ts` (A와 최종 구조 확인 필요)
- 팀 필수 지침: `docs/context/for-teammates.md`

검증: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm format:check`.
작업은 `feat/b-*` 브랜치에서 진행하고, PR 리뷰 후 main에 병합합니다.

## 기술 구성

- **Frontend + API**: Next.js (App Router, TypeScript) on Vercel
- **DB + Auth**: Supabase (Postgres)
- **LLM**: Anthropic Claude API (분류·요약)
- **외부 API**: YouTube Data API v3

## 팀 & 역할

|                 | 담당                                  | 툴          |
| --------------- | ------------------------------------- | ----------- |
| A · 성열 (Lead) | 백엔드 · LLM 파이프라인 · 데이터 처리 | Claude Code |
| B               | 프론트엔드 · Receipt UI · 공유 이미지 | Codex       |
| C               | Takeout 파서 · 인증 · 온보딩          | Codex       |

상세 브리핑: Claude Project 문서 참조.

## 마감

- 원티드 신청: 2026-09-18
- 프로젝트 제출: 2026-09-20
- 데모데이: 2026-10-17
