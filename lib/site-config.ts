// Settings you change by hand, then deploy. Nothing here is worked out from
// the date: the site does exactly what these say.
//
// `npm test` checks these values (see lib/session.test.ts), so a typo fails
// CI instead of reaching the live site. See "Running the site" in
// docs/PLAN.md for when and how to change them.

// The academic session new marks are saved under, and the only session the
// stats show. Format: "YYYY-YY-odd" or "YYYY-YY-even", e.g. "2026-27-odd".
export const CURRENT_SESSION = "2026-27-odd"

// Semesters that accept marks right now. Must all match the session type:
// odd semesters (1, 3, 5, 7) in an odd session, even ones in an even session.
// Empty = marks entry closed everywhere.
export const OPEN_SEMESTERS: number[] = [1, 3, 5, 7]

// Semesters whose students can add the grade they got (Step 4A).
// Separate from OPEN_SEMESTERS: results usually come out after the session
// has moved on. Empty = grade entry closed everywhere.
export const GRADE_ENTRY_SEMESTERS: number[] = [1, 3, 5, 7]

// Show the real cutoffs worked out from students' grades (Step 5) on
// subject pages. Off until the first batch has been checked privately
// (npx tsx --env-file=.env.local scripts/real-cutoffs.ts); once on, every
// subject with enough grades shows them automatically.
export const SHOW_REAL_CUTOFFS = true
