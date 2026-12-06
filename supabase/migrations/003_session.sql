-- Migration 003: academic session
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once: every step checks whether it's already done.
--
-- Every submission now belongs to a session, e.g. '2026-27-odd'
-- (odd = July–December, even = January–June). The app works it out from the
-- date; students never pick it. Stats only use the current session, so next
-- year's students don't see this year's marks mixed in.

-- 1. Add the column (empty for now).
alter table public.submissions
  add column if not exists session text;

-- 2. Everything submitted so far is from the current session.
update public.submissions
  set session = '2026-27-odd'
  where session is null;

-- 3. From now on every row must have one.
alter table public.submissions
  alter column session set not null;

-- 4. One row per browser per subject PER SESSION (so a student can submit
--    again next year without replacing this year's entry).
alter table public.submissions
  drop constraint if exists one_per_browser_per_subject;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'one_per_browser_per_session_subject'
  ) then
    alter table public.submissions
      add constraint one_per_browser_per_session_subject
      unique (browser_id, session, semester, branch, subject);
  end if;
end $$;

-- 5. Stats queries now filter by session too, so index that.
drop index if exists public.submissions_subject_idx;

create index if not exists submissions_session_subject_idx
  on public.submissions (session, semester, branch, subject);
