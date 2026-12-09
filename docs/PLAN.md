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
- No outlier removal: every valid submission counts; trolling is handled
  by validation, browser_id, Turnstile and manual deletion.
- Mobile-first: most users open links from WhatsApp.

## Already built (do not rebuild)
- Navigation: semester → branch → subject (lib/subjects.ts, app/sem/...).
- Marks form with breakdown (internal 20 / mid-sem 30 / end-sem 50) or
  total-only mode; shared validation and round-up rules in lib/marks.ts.
- POST /api/submit: server-side validation, upsert per
  (browser_id, semester, branch, subject), percentile in the response.
- GET /api/stats: aggregates only, MIN_SUBMISSIONS = 15.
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
   lib/stats.ts (computeStats, percentBelow; edge cases:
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
- Grades: labs use fixed cutoffs (A+ 90, A 80, B 70, C 60, D 50, E 40),
  not the class-average rule. Lab pages show a "Grade cutoffs" card (even
  when marks are closed) and the student's exact grade; /api/stats sends
  `prediction: null` for labs. LAB_CUTOFFS in lib/prediction.ts.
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

2B. Prediction ranges (moved here from Step 4C: it only needs marks, not
grades, so it ships before launch)
The grading rule (from a Desmos graph by u/Super382946,
desmos.com/calculator/lpjvq1sdv4; credited on the page), per grade:
  cutoff = ceil(min(hi, max(lo, mean + k × sd)))
  A+: k=2.0,  lo=75, hi=90      C: k=-0.7, lo=51, hi=66
  A:  k=1.1,  lo=67, hi=82      D: k=-1.6, lo=43, hi=58
  B:  k=0.2,  lo=59, hi=74      E: k=-2.5, lo=35, hi=50
  below E = F
mean and sd = the class's mean and population standard deviation of totals.
- lib/prediction.ts: cutoffs(mean, sd) as a pure function, plus a bootstrap
  (1000 resamples of the totals → 10th–90th percentile range per cutoff)
  with a seeded random generator.
- /api/stats returns the predicted ranges (aggregates only), only when
  count >= MIN_SUBMISSIONS.
- Subject page: "Predicted cutoffs" table (grade, likely range), confidence
  label from sample size (low/medium/high), the user's predicted grade
  range from their saved total, a "How this works" section, and the note
  "Unofficial estimate based on self-reported marks; people who did well
  submit more often, so cutoffs may be overestimated."
- Tests: worked example (mean 57, sd 13 → A+ 83), clamps at both ends,
  ceil behaviour, bootstrap determinism with a fixed seed.

2C [YOU] Submit own marks, get 3–4 friends to submit, post in section
groups one subject at a time, watch production data for a few days.

2D. Elective options: one page per option (before 2C's sharing push)
Each flexible-core / program-elective / minor option is a different class
with different marks and cutoffs, so each gets its own subject page.
- Data: data/electives/2024-batch.json (sem 5–8, 2024 batch),
  data/electives/2025-26.json (sem 3–4, 2025 batch; no slots there yet),
  data/electives/fixes.json (hand fixes: cut-off names, MechX slots).
  data/subjects.json stays the source for core subjects; core slugs never
  change.
- lib/electives.ts merges them (tests in lib/electives.test.ts):
  flexible-core slot N → that slot's options (A1/B1 → 1, A2/B2 → 2, ...);
  all PE / minor slots in a semester → one list of the branch's program
  electives + minor courses (same list on sem 6 and 7, MechX sem 8), each
  course once; options take the slot's credits; open electives are removed
  (pass-only, no cutoffs); slots with no data (CS, AIML, IT/CCE electives)
  stay as placeholders. IT/CCE lists come from Reddit → "unofficial" note.
- Subject list groups options under "Flexible Core 1: pick yours" etc.
  (flexible cores open, elective/minor groups collapsed), with course codes.
- Only core pages are prerendered; option pages render on first visit.
- Removed placeholder URLs redirect to the branch subject list.
- [YOU] Run supabase/one-off/2026-12-remove-elective-slot-submissions.sql
  on dev, then prod (count first, then delete).

2E. One-page picker on the home page
- / is semester → branch → subjects in one page: /?sem=5&branch=it.
  Server-rendered from the URL (shared links show the list without JS).
  Every step stays open with the choice highlighted (like rankpredictor's
  GPA calculator); new steps scroll into view.
  Sem 1–2: cycle (/?sem=1&cycle=phy), then stream (/?sem=1&branch=cs-phy).
- lib/picker.ts (tests in lib/picker.test.ts): query and cookie parsing.
- "last_pick" cookie ("5:it", 1 year, SameSite=Lax, HttpOnly) set by
  proxy.ts for valid picks, never on prefetches. A plain "/" shows the
  saved pick ("Showing your last pick · Change"); ?change=1 skips it.
- /sem/:sem and /sem/:sem/:branch redirect (307) to the picker; subject
  URLs are unchanged.

## Step 3 — Polish

3A. Replace the template README: the problem, a Mermaid architecture
diagram, how stats, rounding, outliers and privacy thresholds work,
anti-spam design and limits, tech choices and why, dev/prod database
setup, local setup, credit to PixelHalide/rankpredictor for subject data
and to u/Super382946 for the grading rule (Desmos graph).

3B. (Optional, only if I ask) Faultline error monitoring integration.

## Step 4 — After results

4A. Actual grades
- Nullable final_grade (A+, A, B, C, D, E, F).
- Grade entry is controlled by GRADE_ENTRY_SEMESTERS in lib/site-config.ts
  (isGradeEntryOpen in lib/session.ts), independently of OPEN_SEMESTERS.
  For a semester in that list, a theory subject's page:
  - asks for the grade (GradeBubbles, A+ to F) in the marks form, and
    requires it;
  - shows a student who entered marks before results (no grade in this
    browser's saved entry) a "Results out? Add your grade" box at the top
    (components/grade-entry.tsx), which updates the same row;
  - when marks are closed for that semester, still shows that box above
    <SemesterClosed> to a student with a saved entry.
  Labs never ask for a grade.
- Grades only ever apply to CURRENT_SESSION: the session isn't switched
  until grade collection is done (see "Running the site"), so a grade
  always updates this browser's row in the current session. No
  cross-session grade path.
- /api/submit already does the checks (entryClosedReason in
  lib/session.ts): a request with only a `finalGrade` (no `mode`) is
  checked against GRADE_ENTRY_SEMESTERS and not OPEN_SEMESTERS; marks are
  checked against OPEN_SEMESTERS; both together need both. A grade on
  its own must find this browser's row for the subject in the current
  session, and updates its final_grade (migration 006).
- Grades are for theory subjects only (labs have fixed cutoffs). While
  grade entry is open, new theory marks must come with the grade.
- lib/grade-check.ts refuses grades that can't go with the total, using
  loose limits (min–max total per grade): A+ 70–100, A 62–97, B 54–89,
  C 46–81, D 38–73, E 30–65. F: any total if end-sem ≤ 18 (a pass needs
  17.5/50 in end-sem, handbook §4.15.4, and 17.5 rounds up to 18);
  total-only F up to 68; otherwise F up to 65. A grade on its own is
  checked against the marks already saved, never ones the browser sends.
- Check the grading rule (Step 2B) against real grades: for each subject
  with enough grades, compare the grade the rule predicts from each
  student's total with the grade they reported, and show how often it
  matched (privately, e.g. a script or an admin-only report at first).

4B. Learned cutoffs (real cutoffs)
- lib/real-cutoffs.ts: from (total, end-sem, final_grade) entries, one
  number per cutoff: the lowest total that got the higher grade, among
  entries that agree with each other. The gap to the highest total of the
  lower grade decides whether to show it: 1 → shown; 2–3 → shown with
  "approx"; more → "Need a few more grades". Needs ≥5 entries with each
  of the two grades. Up to 1 contradicting entry is left out (kept in the
  database, counted); more than 1 hides that cutoff. F entries with
  end-sem ≤ 18 are left out (they failed on the end-sem rule).
- Cutoffs the grades don't give are "estimated" from the grading rule
  fitted to the ones they do (≥2 needed), shown only when pinned to 3
  values or fewer.
- Shown only while SHOW_REAL_CUTOFFS (lib/site-config.ts) is on: off
  until the first batch is checked privately with
  `npx tsx --env-file=.env.local scripts/real-cutoffs.ts`. Then a subject
  with at least one real cutoff shows one "Real cutoffs" table as the
  headline ("Lowest total that got each grade, from N students' reported
  grades"), with the marks-based prediction folded into "What we
  predicted before results".
- "Past cutoffs" section on subject pages for previous sessions.
- Compare learned cutoffs with what the rule (Step 2B) predicted for that
  session, and show how far off the prediction was. If it's consistently
  off, adjust the rule's k/lo/hi values (with the evidence in the PR).
- Tests incl. overlapping ranges.

## Running the site [YOU]
Nothing is worked out from the date. lib/site-config.ts holds four
settings; change them, open a PR, and they go live when it's merged and
deployed. `npm test` checks them, so a typo fails CI.

- CURRENT_SESSION: e.g. "2026-27-odd". New marks are saved under it and
  stats only count it.
- OPEN_SEMESTERS: semesters that accept marks.
- GRADE_ENTRY_SEMESTERS: semesters that accept a final grade (Step 4A).
- SHOW_REAL_CUTOFFS: show real cutoffs from students' grades (Step 4B).
  Off until the first batch has been checked with scripts/real-cutoffs.ts.

Both lists must match the session type (odd semesters in an odd session,
even in an even one). They're independent of each other: marks need
OPEN_SEMESTERS, a grade on its own needs only GRADE_ENTRY_SEMESTERS.
Grades always go on the current session's entries, which is why the
session isn't switched until grade collection is done.

To open or close a semester for marks: add it to or remove it from
OPEN_SEMESTERS. Closed semesters show "Submissions for this semester
aren't open right now." and /api/submit rejects them.

The routine, each session (example: 2026-27 odd; each step is one PR):
1. Marks open: CURRENT_SESSION = "2026-27-odd",
   OPEN_SEMESTERS = [1, 3, 5, 7], GRADE_ENTRY_SEMESTERS = [].
2. Grades open (results are out): GRADE_ENTRY_SEMESTERS = [1, 3, 5, 7].
   Close marks too (OPEN_SEMESTERS = []) if you don't want new marks
   arriving without grades.
3. Close grades: GRADE_ENTRY_SEMESTERS = [] (and OPEN_SEMESTERS = [] if
   still open).
4. Switch session: CURRENT_SESSION = "2026-27-even" (in July:
   "2027-28-odd"), OPEN_SEMESTERS = [2, 4, 6, 8]. That's step 1 of the
   next session. Stats start from zero; old rows stay in the database
   under their own session. No migration needed.
Until step 4, the next session's semesters can't take marks, so don't
leave grade collection open longer than needed.
After step 3: export the submissions table to CSV (see "Ongoing").

## Ongoing [YOU]
- Every step: new branch → PR → CI green → test the Vercel preview on
  your phone → merge.
- After each results season: export the submissions table to CSV.
