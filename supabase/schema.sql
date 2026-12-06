-- The full schema, for setting up a NEW project from scratch.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- (An existing project should run the files in supabase/migrations/ instead.)

create table public.submissions (
  id          bigint generated always as identity primary key,
  session     text     not null,  -- academic session, e.g. '2026-27-odd' (see lib/session.ts)
  semester    smallint not null check (semester between 1 and 8),
  branch      text     not null,  -- branch slug, e.g. 'cs'
  subject     text     not null,  -- subject slug, e.g. 'data-structures'

  -- Already rounded up to whole numbers by the API.
  -- NULL when the student used "Total only" mode.
  internal    smallint check (internal between 0 and 20),
  midsem      smallint check (midsem   between 0 and 30),
  endsem      smallint check (endsem   between 0 and 50),
  total       smallint not null check (total between 0 and 100),

  browser_id  uuid        not null,  -- random ID from the student's browser
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),  -- last resubmission

  -- Either all three components are filled in (and add up to the total),
  -- or none are (total-only mode).
  constraint components_all_or_none check (
    (internal is null and midsem is null and endsem is null)
    or (internal is not null and midsem is not null and endsem is not null
        and total = internal + midsem + endsem)
  ),

  -- One submission per browser per subject per session; re-submitting
  -- in the same session replaces it.
  constraint one_per_browser_per_session_subject
    unique (browser_id, session, semester, branch, subject)
);

-- Speeds up "all submissions for this subject this session" queries for the stats.
create index submissions_session_subject_idx
  on public.submissions (session, semester, branch, subject);

-- Row Level Security ON with no policies = the public (anon/publishable key)
-- can't read, insert, update or delete anything. Only the server, using the
-- secret key, can touch this table, because the secret key bypasses RLS.
alter table public.submissions enable row level security;

-- Belt and braces: also remove the default table permissions for the public roles.
revoke all on public.submissions from anon, authenticated;

-- Rate limiting (see supabase/migrations/002_anti_spam.sql for details).
create table public.submit_attempts (
  id          bigint generated always as identity primary key,
  ip_hash     text        not null,
  created_at  timestamptz not null default now()
);
create index submit_attempts_ip_time_idx
  on public.submit_attempts (ip_hash, created_at);
alter table public.submit_attempts enable row level security;
revoke all on public.submit_attempts from anon, authenticated;
