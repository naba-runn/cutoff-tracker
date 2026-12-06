<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project rules

**Project:** Cutoff Tracker for MIT Manipal students.
Users pick semester → branch → subject, then anonymously enter their marks
(internal, mid-sem, end-sem). The site shows aggregate stats for that subject
so students can estimate grade cutoffs.

**Rules:**
- No login, no accounts, ever.
- Next.js App Router + TypeScript + Tailwind + shadcn/ui.
- Subject data lives in `data/subjects.json` (format: `"semester-branch"` → `{ subject: credits }`).
- Supabase (Postgres) stores submissions. Never expose individual submissions;
  APIs return aggregates only.
- Mobile-first: most users open links from WhatsApp on phones.
- Keep code simple and readable; I'm learning Next.js, so prefer clarity over clever abstractions.

**Build plan:** `docs/PLAN.md`. Work through it one step at a time.

**Workflow rules:**
- Work on a branch and open a pull request; never commit straight to `main`.
- Never commit secrets. Real keys live only in `.env.local` (gitignored) and Vercel.
- Every database change = a new numbered file in `supabase/migrations/`
  (safe to run more than once) AND an update to `supabase/schema.sql`.
- Logic in `lib/` gets Vitest tests next to it (e.g. `lib/stats.test.ts`); run `npm test`.
