# Cutoff Tracker — Build Plan

Instructions for Claude Code:
- Work through this plan ONE step at a time, in order.
- Before each step, show a short plan of the files you'll create or change.
- After each step, STOP. Summarize what you changed, explain each new file
  simply, and tell me what to test. Wait for me to say "next".
- Steps marked [YOU] are things I do myself; just remind me of them.
- Database changes: add a new numbered file in supabase/migrations/
  (e.g. 003_session.sql, safe to run more than once), AND update
  supabase/schema.sql so a fresh project can be created from it alone.
  I run migrations myself in Supabase: dev first, then prod.
- Write Vitest tests for any logic in lib/.
- Keep code simple and readable, with plain-language comments like the
  existing code. Do not add features, services or libraries not listed here.

## Project summary
Anonymous marks submission for MIT Manipal students. Users pick
semester → branch → subject, enter their marks (breakdown or total only),
and see aggregate stats to estimate grade cutoffs. Later, users add their
actual grade, so the site can learn real cutoffs and predict future ones
with uncertainty ranges.

Stack: Next.js App Router, TypeScript, Tailwind, shadcn/ui, Supabase
(Postgres), Vercel. Small scale: a few hundred users, bursty after exams.

Hard rules:
- No login, no accounts, ever.
- APIs return aggregates only, never individual rows.
- No IP-based rate limiting (campus Wi-Fi shares IP addresses).
- Outlier handling stays as it is: Tukey far-out fences (3 × IQR) in
  lib/stats.ts. Don't tighten it; real low and high scorers must count.
- Mobile-first: most users open links from WhatsApp.

## Already built (do not rebuild)
- Navigation: semester → branch → subject (lib/subjects.ts, app/sem/...).
- Marks form with breakdown (internal 20 / mid-sem 30 / end-sem 50) or
  total-only mode; shared validation and round-up rules in lib/marks.ts.
- POST /api/submit: server-side validation, upsert per
  (browser_id, semester, branch, subject), percentile in the response.
- GET /api/stats: aggregates only, MIN_SUBMISSIONS = 15, outlier exclusion.
- lib/stats.ts, lib/browser-id.ts, lib/saved-submission.ts (prefill +
  "already submitted"), share button, histogram.
- supabase/schema.sql and supabase/migrations/002_anti_spam.sql.

---

## Step 0 — Process setup

0A [YOU]
- Create a second Supabase project `cutoff-dev`; run schema.sql there.
- Vercel env vars: Production = real Supabase keys; Preview + Development
  = cutoff-dev keys. Put dev keys in .env.local.
- GitHub: protect `main` (require PR + passing status checks). From now
  on, merge only through PRs, never `git merge` into main locally.
- GitHub: enable Dependabot security updates.

0B
1. Set up Vitest and a `test` script. Write tests for the EXISTING logic:
   lib/stats.ts (computeStats, removeOutliers, percentBelow; edge cases:
   1 value, identical values, even/odd counts, fewer than 4 values),
   lib/marks.ts (validateMarkText, roundUp, breakdown totals), and
   lib/subjects.ts (parseSemester, findBranch, findSubject).
   If a test reveals a bug, tell me before fixing it.
2. .github/workflows/ci.yml on pull requests and pushes to main: install,
   lint, typecheck, test, and `next build` with dummy env vars.
3. .github/workflows/keepalive.yml: scheduled twice a week, calls
   GET /api/health. Create that endpoint: one trivial Supabase query,
   returns { ok: true }. Explain which secret/URL the workflow needs.
4. Add to AGENTS.md: "Build plan: docs/PLAN.md", plus workflow rules:
   work on branches, never commit secrets, every DB change = new migration
   file + schema.sql update, test logic in lib/.
Explain each workflow file line by line.

## Step 1 — Core fixes

1A. Session + privacy
- Migration 003: add column `session` (text, e.g. "2026-27-odd"), backfill
  existing rows with the current session, then make it NOT NULL.
- lib/session.ts computes it from the date (odd = Jul–Dec,
  even = Jan–Jun). Users never pick it.
- Replace the unique constraint with
  (browser_id, session, semester, branch, subject); update the upsert's
  onConflict. Replace the index with (session, semester, branch, subject).
- getTotals and both API routes filter by the current session.
- Include the session in the localStorage key in lib/saved-submission.ts,
  so last year's entry doesn't prefill this year's form.
- lib/privacy.ts: under 30 submissions, show highest/lowest rounded to the
  nearest 5 (MIN_SUBMISSIONS = 15 stays as is). Apply it in /api/stats.
- Tests for lib/session.ts (semester boundaries) and lib/privacy.ts.

1B. Replace IP rate limiting with Turnstile
- Remove lib/rate-limit.ts and its use in /api/submit. Migration 004 drops
  the submit_attempts table; remove it from schema.sql.
- Add Cloudflare Turnstile (invisible) to the form, verified server-side
  in /api/submit before saving.
- Add the Turnstile keys to .env.example with where to get them.
- Explain what browser_id + Turnstile + validation stop, and what they can't.

1C. Lab subjects
How marks work (every subject totals 100):
- Theory subjects (always the same): internal 20, mid-sem 30, end-sem 50.
- Lab subjects (names containing "Lab"): internal 60 (lab mid-sem counts
  inside internal), end-sem 40. No separate mid-sem field.
- Integrated labs are part of their theory course and need no handling.

Changes:
- data/mark-structure.json defines two structures, "theory" and "lab"
  (components with labels and max marks). lib/marks.ts reads it; remove
  the hardcoded COMPONENTS. A helper decides if a subject is a lab.
- Form: lab subjects show only Internal (/60) and End-sem (/40), with a
  hint "Lab mid-sem is included in internal". Theory subjects unchanged.
  Total-only mode stays available for everyone.
- API: pick the structure from the subject (never trust the browser for
  this) and validate each component against its max marks. For labs,
  midsem is stored as null.
- Migration: add column `structure` ('theory' | 'lab', nullable for
  total-only rows); backfill existing breakdown rows with 'theory';
  replace the per-component CHECK constraints with loose bounds
  (internal 0–60, midsem 0–30, endsem 0–50) since exact limits are
  checked in the API; update the "components add up to total" constraint
  so a lab row (internal + endsem, midsem null) is valid. Update schema.sql.
- Stats unchanged: totals are always out of 100.
- Tests: validation for both structures, lab detection, totals for lab rows.

1D. Privacy page + launch prep
- Short /privacy page: we collect marks, session, semester, branch,
  subject and an anonymous browser ID; no names, no registration numbers,
  no tracking cookies; only aggregates are shown.
- Footer: Privacy link + "Report a problem" (opens a new GitHub issue).
- Verify no secret reaches the browser and `npm run build` has no errors
  or warnings.

## Step 2 — Launch

2A. Sharing
- Check the existing share button uses the Web Share API on phones
  (fallback: copy link) with text like "Help predict the [subject]
  cutoff — anonymous, 30 seconds: [link]". Adjust if not.
- Dynamic Open Graph images (opengraph-image.tsx) for subject pages:
  subject, semester/branch, and "N submissions — avg X" or "N of 15 needed".
  Proper titles and descriptions. Tell me how to test the WhatsApp preview.

2B [YOU] Submit own marks, get 3–4 friends to submit, post in section
groups one subject at a time, watch production data for a few days.

## Step 3 — Polish

3A. Replace the template README: the problem, a Mermaid architecture
diagram, how stats, rounding, outliers and privacy thresholds work,
anti-spam design and limits, tech choices and why, dev/prod database
setup, local setup, credit to PixelHalide/rankpredictor for subject data.

3B. (Optional, only if I ask) Faultline error monitoring integration.

## Step 4 — After results

4A. Actual grades
- Nullable final_grade (A+, A, B, C, D, E, F).
- lib/config.ts: RESULTS_OPEN = false. When true, subject pages with an
  existing entry from this browser show "Results out? Add the grade you
  got", which updates the same row.

4B. Learned cutoffs
- lib/cutoffs.ts: from (total, final_grade) pairs, for each boundary find
  the lowest total with the higher grade and the highest total with the
  lower grade; report the cutoff as that range. Only report if ≥5 people
  have each of the two grades.
- "Past cutoffs" section on subject pages for previous sessions.
- Tests incl. overlapping ranges.

4C. Prediction ranges
[YOU] Before this step, tell Claude the college's grading rule.
- lib/prediction.ts: the rule as a pure function.
- Bootstrap: resample current submissions 1000×, apply the rule, report
  the 10th–90th percentile range per cutoff.
- Confidence label from sample size (low/medium/high).
- If a past session has learned cutoffs, show how far the prediction was
  from reality.
- "How this works" section explaining the method simply.
- Tests for lib/prediction.ts.

## Ongoing [YOU]
- Every step: new branch → PR → CI green → test the Vercel preview on
  your phone → merge.
- After each results season: export the submissions table to CSV.
