-- Migration 002: anti-spam
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once: every step checks whether it's already done.

-- 1. updated_at: when the row was last changed. On a resubmission the API
--    replaces the row and sets this to now(); created_at keeps the original time.
alter table public.submissions
  add column if not exists updated_at timestamptz not null default now();

-- 2. One row per browser per subject. schema.sql already created this
--    constraint, so this only adds it if it's somehow missing.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'one_per_browser_per_subject'
  ) then
    alter table public.submissions
      add constraint one_per_browser_per_subject
      unique (browser_id, semester, branch, subject);
  end if;
end $$;

-- 3. Rate limiting: one row per successful submit, holding a HASH of the
--    sender's IP address (never the IP itself) and the time.
--    Deliberately NOT linked to submissions, so an IP can't be tied to marks.
--    Rows older than an hour are deleted by the API as it goes.
create table if not exists public.submit_attempts (
  id          bigint generated always as identity primary key,
  ip_hash     text        not null,
  created_at  timestamptz not null default now()
);

create index if not exists submit_attempts_ip_time_idx
  on public.submit_attempts (ip_hash, created_at);

-- Same lock-down as submissions: only the server (secret key) can use it.
alter table public.submit_attempts enable row level security;
revoke all on public.submit_attempts from anon, authenticated;
