-- 0003 — categories: politics → sports 교체
--
-- 근거 (2026-09-14, 실데이터 94편 중 20편 LLM 분류 결과):
--   · politics 0건. 83일치 시청기록 어디에도 정치 콘텐츠가 사실상 없다.
--   · 반면 스포츠 콘텐츠가 갈 곳이 없어 새고 있었다:
--       "모드리치가 메시를 다룬 장면"(축구)        → news  로 오분류
--       "유영우 선수 팬 만난 반응"(쇼트트랙)        → other 로 오분류
--     fitness 는 "직접 운동 수행" 이라 스포츠 관람을 담지 못한다.
--   · politics 는 영수증 PNG 를 SNS 에 공유할 때 사용자의 정치 성향이
--     그대로 노출되는 문제도 있다. 시사·사건사고는 news 가 이미 담당한다.
--
-- 방식: 행을 DELETE + INSERT 하지 않고 UPDATE 한다.
--   videos.category_id 가 categories.id 를 FK 로 참조하므로 id 가 바뀌면 참조가 깨진다.
--   politics 를 참조하는 영상이 0건이라 이 방식이 안전하다.
--
-- 적용: Supabase Dashboard → SQL Editor

-- ── 1) 안전 확인. 0 이 아니면 아래 UPDATE 를 실행하지 말 것 ──────────────
select count(*) as politics_videos
from public.videos v
join public.categories c on c.id = v.category_id
where c.slug = 'politics';

-- ── 2) 교체 ────────────────────────────────────────────────────────────
update public.categories
set slug = 'sports',
    name_ko = '스포츠',
    emoji = '⚽'
where slug = 'politics';

-- ── 3) 확인. 13행이 나오고 politics 가 없어야 한다 ──────────────────────
select id, slug, name_ko, emoji, sort_order
from public.categories
order by sort_order;

-- ── 4) 이미 분석된 영상 초기화 ─────────────────────────────────────────
-- 카테고리 체계가 바뀌었으므로 기존 분류 결과는 무효다.
-- analyzed_at 을 NULL 로 되돌리면 analyze-batch 가 다시 집어간다.
-- (videos 는 사용자 공유 캐시라 이 초기화는 전체 사용자에게 영향을 준다.
--  제출 전 MVP 단계라 문제없지만, 운영 중이라면 프롬프트 버전별 재분석 전략이 필요하다.)
update public.videos
set analyzed_at = null,
    category_id = null,
    emotion_tone = null,
    llm_summary = null,
    llm_analysis = null
where analyzed_at is not null;

-- 확인: 미분석 영상 수가 전체와 같아야 한다
select count(*) filter (where analyzed_at is null) as unanalyzed,
       count(*)                                    as total
from public.videos;
