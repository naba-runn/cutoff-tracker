-- Migration 006: final grade
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run more than once: every step either checks first or drops and
-- re-creates the same thing.
--
-- After results, students can add the grade they got (theory subjects only).
-- NULL = no grade given yet; every existing row stays NULL.
-- Whether the grade fits the total, and that labs never get one, is checked
-- by the API (lib/grade-check.ts). The database only allows real grades.

-- 1. Add the column (empty for now).
alter table public.submissions
  add column if not exists final_grade text;

-- 2. Only real grades. (A CHECK lets NULL through, so "no grade yet" is fine.)
alter table public.submissions
  drop constraint if exists submissions_final_grade_check;
alter table public.submissions
  add constraint submissions_final_grade_check
  check (final_grade in ('A+', 'A', 'B', 'C', 'D', 'E', 'F'));
