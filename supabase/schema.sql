-- The full schema, for setting up a NEW project from scratch.
-- Run this once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- (An existing project should run the files in supabase/migrations/ instead.)

create table public.submissions (
  id          bigint generated always as identity primary key,
  session     text     not null,  -- academic session, e.g. '2026-27-odd' (see lib/session.ts)
  semester    smallint not null check (semester between 1 and 8),
  branch      text     not null,  -- branch slug, e.g. 'cs'
  subject     text     not null,  -- subject slug, e.g. 'data-structures'

  -- How the breakdown is split (see lib/marks.ts and data/mark-structure.json):
  --   'theory' = internal 20 + mid-sem 30 + end-sem 50
  --   'lab'    = internal 60 + end-sem 40 (mid-sem is NULL)
  -- NULL when the student used "Total only" mode.
  structure   text check (structure in ('theory', 'lab')),

  -- Already rounded up to whole numbers by the API.
  -- NULL when the student used "Total only" mode.
  -- Loose bounds that fit both structures; the API checks the exact
  -- max marks for the subject's structure.
  internal    smallint check (internal between 0 and 60),
  midsem      smallint check (midsem   between 0 and 30),
  endsem      smallint check (endsem   between 0 and 50),
  total       smallint not null check (total between 0 and 100),

  -- The grade the student got, added after results (theory subjects only).
  -- NULL = no grade given. The API checks it fits the total
  -- (lib/grade-check.ts); the database only allows real grades.
  final_grade text check (final_grade in ('A+', 'A', 'B', 'C', 'D', 'E', 'F')),

  browser_id  uuid        not null,  -- random ID from the student's browser
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),  -- last resubmission

  -- The components must match the structure and add up to the total:
  --   total-only: no structure, no components
  --   theory:     all three components
  --   lab:        internal + end-sem, mid-sem NULL
  constraint components_match_structure check (
    -- A CASE, not ORs: if structure is NULL, `structure = 'theory'` is
    -- "unknown" rather than false, and a CHECK lets "unknown" through.
    -- A NULL structure always lands in ELSE.
    case structure
      when 'theory' then
        internal is not null and midsem is not null and endsem is not null
        and total = internal + midsem + endsem
      when 'lab' then
        internal is not null and midsem is null and endsem is not null
        and total = internal + endsem
      else
        internal is null and midsem is null and endsem is null
    end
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
