# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

MIT Manipal students, almost always on a phone, usually just after exams or
results. They arrive by tapping a subject link someone posted in a WhatsApp
section group. They want one of two things: to see where their marks probably
put them (which grade, how sure), or to add their own marks so the estimate
improves. Most visits are short, happen on campus Wi-Fi or mobile data, and
come in bursts after each exam.

## Product Purpose

Students enter their marks anonymously, per subject (internal, mid-sem and
end-sem, or just the total). The site shows aggregate stats for that subject
and predicts grade cutoffs, so students can estimate their grade before
official results. After results, students can add the grade they actually
got, so the site can learn real cutoffs and check its predictions (planned,
PLAN Step 4).

Success means subjects reach enough submissions for the stats to unlock
(15) and become trustworthy, and students come back each session and share
links on their own.

## Positioning

An independent, unofficial student project, not affiliated with or endorsed
by MIT Manipal. Its value comes from what students submit: no login, nothing
individual is ever shown, and the cutoffs come from a published grading rule
applied to the class's real distribution, with the uncertainty shown instead
of hidden.

## Operating Context

- Entry is nearly always a shared link to one subject page
  (`/sem/<sem>/<branch>/<subject>`) opened from WhatsApp, often in its
  in-app browser. Link previews (Open Graph images and titles) are part of
  the product.
- The home page is a one-page picker: semester → branch → subject, with the
  URL as the only state and the last pick remembered in a cookie.
- Each session runs the same way: marks open → results out, grades
  open → closed → next session. Which semesters accept marks or grades is
  set in `lib/site-config.ts`; closed semesters show a closed state.
- There is no share button (students asked for it to go): a subject's
  data grows when its link is passed around.

## Capabilities and Constraints

- No login and no accounts, ever. Only an anonymous browser ID, so a
  repeat submission replaces the earlier one.
- APIs and pages show aggregates only, never an individual entry. Nothing
  shows for a subject under 15 submissions (`MIN_SUBMISSIONS`); under 30,
  the highest and lowest are rounded to the nearest 5.
- Theory subjects: internal 20, mid-sem 30, end-sem 50. Lab subjects:
  internal 60 (lab mid-sem inside it), end-sem 40, with fixed grade
  cutoffs (A+ 90, A 80, B 70, C 60, D 50, E 40). Every total is out of 100.
- Theory cutoffs are predicted from the class mean and SD with the rule
  from u/Super382946's Desmos graph (credited on the page), after
  winsorizing the totals (clamped to Q1 − 1.5·IQR / Q3 + 1.5·IQR) so junk
  entries can't drag them. One cutoff per grade (ranges confused
  students); cutoffs held at a grade's cap or floor say "(max)"/"(min)",
  with a note when most are capped. A confidence label from the sample
  size. Always labelled an unofficial estimate from self-reported marks
  that may run high.
- Each elective, flexible-core or minor option has its own subject page.
- Grades: A+, A, B, C, D, E, F. Terms students use: "Sem 5", "mid-sem",
  "end-sem", "internal", "cutoff", "flexible core", "program elective".
- Anti-spam: validation, browser ID and Cloudflare Turnstile. No IP rate
  limiting (campus Wi-Fi shares IPs) and no outlier removal.
- Mobile-first. The stack is Next.js App Router, Tailwind and shadcn/ui,
  on Vercel and Supabase. Small scale: a few hundred users.

## Brand Commitments

- Name: "Cutoff Tracker". Name MIT Manipal only as a fact ("for MIT Manipal
  students"); never use the college's logo, crest, colours or official look,
  and say the site is unofficial where it matters.
- Voice: plain, like a fellow student. Short and direct, with campus terms
  ("Sem 5", "mid-sem"); no corporate tone and no heavy slang.

## Evidence on Hand

- Subject and elective data: `data/subjects.json`, `data/electives/`
  (credit due to PixelHalide/rankpredictor for subject data).
- Grading rule: the Desmos graph by u/Super382946
  (desmos.com/calculator/lpjvq1sdv4).
- Live submission counts and stats come from Supabase. Never invent
  submission numbers, user counts, testimonials or accuracy claims.
  Prediction accuracy is unproven until real grades are collected
  (Step 4).

## Product Principles

1. **Lead with what the page can do now.** Under 15 submissions, the marks
   form leads and the stats are the reward still to unlock. Once stats
   unlock, the cutoffs lead and the form asks students to add theirs.
2. **Be honest about uncertainty.** Show the confidence label, sample size and the
   self-reporting bias. Never present an estimate as an official cutoff.
3. **Anonymity you can see.** No accounts, no individual entries, and the
   privacy thresholds explained in plain words. Trust is why students
   submit.
4. **Thirty seconds on a phone.** A WhatsApp tap to a submitted form or an
   answer, with no detours, on a small screen and a patchy connection.
5. **Every page should be worth sharing.** Link previews carry the
   subject and its progress; sharing is left to the phone's own menu.

## Accessibility & Inclusion

No standard has been set beyond sound web practice. Design for phones,
including budget Android devices, WhatsApp's in-app browser and slow mobile
data.
