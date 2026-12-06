-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.

create table public.submissions (
  id          bigint generated always as identity primary key,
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

  -- Either all three components are filled in (and add up to the total),
  -- or none are (total-only mode).
  constraint components_all_or_none check (
    (internal is null and midsem is null and endsem is null)
    or (internal is not null and midsem is not null and endsem is not null
        and total = internal + midsem + endsem)
  ),

  -- One submission per browser per subject; re-submitting replaces it.
  constraint one_per_browser_per_subject
    unique (browser_id, semester, branch, subject)
);

-- Speeds up "all submissions for this subject" queries for the stats later.
create index submissions_subject_idx
  on public.submissions (semester, branch, subject);

-- Row Level Security ON with no policies = the public (anon/publishable key)
-- can't read, insert, update or delete anything. Only the server, using the
-- secret key, can touch this table, because the secret key bypasses RLS.
alter table public.submissions enable row level security;

-- Belt and braces: also remove the default table permissions for the public roles.
revoke all on public.submissions from anon, authenticated;
