-- Migration 005: lab subjects
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once: every step either checks first or drops and
-- re-creates the same thing.
--
-- Lab subjects split their 100 marks differently from theory subjects:
--   theory: internal 20 + mid-sem 30 + end-sem 50
--   lab:    internal 60 + end-sem 40 (no separate mid-sem, so it's NULL)
-- The new `structure` column says which one a breakdown row uses. It's NULL
-- for "Total only" rows, which have no components.
--
-- The exact max marks are checked by the API (lib/marks.ts). The database
-- only keeps loose bounds, as a safety net against obviously broken rows.

-- 1. Add the column (empty for now), allowing only 'theory' or 'lab'.
alter table public.submissions
  add column if not exists structure text;

alter table public.submissions
  drop constraint if exists submissions_structure_check;
alter table public.submissions
  add constraint submissions_structure_check
  check (structure in ('theory', 'lab'));

-- 2. Every breakdown row so far is a theory subject (labs weren't supported).
update public.submissions
  set structure = 'theory'
  where structure is null and internal is not null;

-- 3. Loosen the per-component limits to cover both structures.
--    (These names are the ones Postgres gave the original column checks.)
alter table public.submissions
  drop constraint if exists submissions_internal_check;
alter table public.submissions
  add constraint submissions_internal_check
  check (internal between 0 and 60);

alter table public.submissions
  drop constraint if exists submissions_midsem_check;
alter table public.submissions
  add constraint submissions_midsem_check
  check (midsem between 0 and 30);

alter table public.submissions
  drop constraint if exists submissions_endsem_check;
alter table public.submissions
  add constraint submissions_endsem_check
  check (endsem between 0 and 50);

-- 4. Replace "all three components or none" with a rule per structure:
--    - total-only: no structure, no components
--    - theory:     all three, adding up to the total
--    - lab:        internal + end-sem adding up to the total, mid-sem NULL
alter table public.submissions
  drop constraint if exists components_all_or_none;
alter table public.submissions
  drop constraint if exists components_match_structure;
alter table public.submissions
  add constraint components_match_structure check (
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
  );
