-- 0002 — PostgREST 역할 권한 부여
--
-- 배경:
--   Supabase 프로젝트를 "Automatically expose new tables: OFF" 로 만들었기 때문에
--   새로 만든 테이블에 anon / authenticated / service_role 역할의 GRANT 가
--   자동으로 붙지 않는다. 그 상태에서는 모든 API 요청이
--   `42501 permission denied for table ...` 로 거부된다.
--   (RLS 가 아니라 그 위의 Postgres 권한 레이어 문제다. service_role 도 함께 막힌다면
--    RLS 가 아니라 GRANT 문제라고 판단하면 된다 — service_role 은 RLS 를 우회하므로.)
--
-- 적용: Supabase Dashboard → SQL Editor 에서 실행. 2026-09-14 적용 완료.
--
-- ⚠️ 앞으로 테이블을 추가할 때마다 이 파일에 GRANT 를 같이 추가해야 한다.
--    자동 노출이 꺼져 있는 한 빼먹으면 같은 42501 이 재발한다.

-- 스키마 접근
grant usage on schema public to anon, authenticated, service_role;

-- 테이블 권한.
-- 실제 행 단위 접근 제어는 RLS 가 담당하고, GRANT 는 그 위의 "이 테이블을
-- 건드릴 수 있다" 는 한 겹의 허가다. 둘 다 있어야 통과한다.
grant select                         on public.categories  to anon, authenticated;
grant select                         on public.videos      to anon, authenticated;
grant select, update                 on public.profiles    to authenticated;
grant select, insert, delete         on public.view_events to authenticated;
grant select, insert, update, delete on public.receipts    to authenticated;

-- service_role 은 RLS 를 우회하지만 GRANT 는 별도로 필요하다.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- bigserial PK 의 시퀀스 사용 권한.
-- view_events / receipts 는 bigserial 이라 이 권한이 없으면 INSERT 가 실패한다.
grant usage, select on all sequences in schema public to authenticated;

-- 검증: GET /api/health 가 ok:true 를 반환하고
--       admin.detail 에 "categories 13개" 가 찍히면 정상.
