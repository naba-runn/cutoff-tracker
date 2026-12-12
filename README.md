# Cutoff Tracker

An anonymous grade-cutoff predictor for MIT Manipal students.

Live site: [mit-cutoff-tracker.vercel.app](https://mit-cutoff-tracker.vercel.app)

Students pick their semester, branch and subject, then enter their marks: internal, mid-sem and end-sem, or just the total. The site shows aggregate statistics for that subject and predicts the cutoff for each grade, so students can estimate their grade before official results. After results, students can add the grade they actually received, and the site works out the real cutoffs from those grades.

In its first week, 708 users submitted 2,028 marks entries.

This is an independent student project. It is not affiliated with or endorsed by MIT Manipal.

## Features

- **No login, ever.** Each browser gets a random ID, and a student can update their own entry but not add a second one.
- **Aggregates only.** No API ever returns an individual submission. Statistics appear once a subject has 15 entries.
- **Predicted cutoffs** from the relative-grading rule (cutoff = class average + k × spread, held within fixed limits for each grade), with a confidence level based on how many students have submitted.
- **Real cutoffs** worked out from the grades students report after results.
- **Theory and lab subjects:** theory marks are internal 20, mid-sem 30, end-sem 50; lab marks are internal 60, end-sem 40. Labs use fixed cutoffs.
- **Mobile-first**, since most visits come from links shared in WhatsApp groups.

## Design decisions

- **The server trusts nothing from the browser.** Every value is checked and rounded again on the server, and the total is computed there. The database also enforces its own rules: components must match the subject's structure and add up to the total.
- **Bot protection without IP limits.** On campus Wi-Fi a whole hostel shares one IP address, so a per-IP rate limit would block real students after an exam. The site uses an invisible Cloudflare Turnstile check instead.
- **Outlier-resistant statistics.** Before the average and spread are computed, totals far outside the middle half of the class are pulled in to a fence (winsorized), so a few mistyped or fake entries cannot skew the predicted cutoffs. No entry is dropped.
- **Locked-down database.** Row Level Security is on with no public policies. Only the server, using a secret key, can read or write submissions.
- **Caching.** Each subject's statistics are cached and cleared as soon as a new entry arrives, which handles traffic spikes after exams.
- **Sessions controlled by hand.** Which semesters accept marks and grades is set in `lib/site-config.ts`, not worked out from dates, and tests check those settings so a typo fails CI instead of reaching the live site.

## Tech stack

Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL), Cloudflare Turnstile, Vercel. Tests use Vitest, and GitHub Actions runs lint, type checks, tests and a build on every pull request.

## Project structure

```
app/               pages and API routes (/api/submit, /api/stats, /api/health)
components/        UI components
lib/               validation, statistics, predictions, sessions, with tests beside each file
data/              subject lists, credits and mark structures
supabase/          schema.sql for a new project, plus numbered migrations
scripts/           maintenance scripts
```

## Running locally

Requires Node.js 22 and a Supabase project.

```bash
npm install
cp .env.example .env.local    # then fill in the Supabase URL and secret key
npm run dev
```

Set up the database by running `supabase/schema.sql` in the Supabase SQL editor. An existing project runs the files in `supabase/migrations/` in order instead.

`.env.example` includes Cloudflare's Turnstile test keys, which always pass, for local development.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run the Vitest tests |
| `npm run lint` | Lint |
| `npm run typecheck` | Type-check |
| `npm run build` | Production build |

## Contributors

Built by [naba-runn](https://github.com/naba-runn). Final-grade entry and real cutoffs by [tan-isha412](https://github.com/tan-isha412).

The grade-cutoff rule comes from a [Desmos model](https://www.desmos.com/calculator/lpjvq1sdv4) by u/Super382946.
