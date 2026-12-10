// Real grade cutoffs, worked out from the grades students report after
// results (PLAN Step 5). Plain functions, no database code: the server
// passes in each graded entry's total, end-sem and grade, and only the
// cutoffs (aggregates) ever leave here.
//
// For each cutoff (the lowest total that gets A+, A, … E), one number:
//
// 1. "Real": the lowest total that got the grade, among entries that agree
//    with each other. How far it is above the highest total of the grade
//    below (the gap) says how sure that is:
//      gap 1    → shown as it is (74 got a B, 75 an A: the cutoff is 75)
//      gap 2–3  → shown with an "approx" tag (the cutoff may be a mark or
//                 two lower)
//      gap > 3  → not shown yet
//    Needs at least MIN_PER_SIDE entries with each of the two grades.
//    Entries that contradict the rest (an A below a B) are left out, but
//    if more than MAX_CONTRADICTING would have to go, the cutoff isn't
//    shown: the grades don't agree enough to trust it.
// 2. "Estimated": every grade is set by the same rule (cutoff = class
//    average + k × spread, see lib/prediction.ts), so two real cutoffs are
//    enough to narrow down the average and spread, and with them the
//    others. Shown (the middle value) only when the rule pins it down to
//    MAX_GAP possible values or fewer.
// 3. Otherwise unknown: "Need a few more grades".
//
// F entries with an end-sem of 18 or less are left out first: they failed
// on the end-sem pass rule (lib/grade-check.ts), not on the cutoff, so
// they say nothing about where E starts.

import { END_SEM_FAIL_MAX, type Grade } from "@/lib/grade-check"
import { GRADE_RULES, ruleCutoff } from "@/lib/prediction"

export const MIN_PER_SIDE = 5
export const MAX_CONTRADICTING = 1
// The most possible values a shown cutoff may have: a gap of 1 is exact,
// 2–3 is "approx", more isn't shown yet.
export const MAX_GAP = 3
export const MIN_READ_FOR_ESTIMATES = 2

// One student's entry with a grade. Individual data: server-side only.
export type GradedEntry = {
  total: number
  endsem: number | null // null for total-only entries
  grade: Grade
}

type CutoffGrade = (typeof GRADE_RULES)[number]["grade"] // A+ … E

// The cutoff for one grade, as shown: one number, or unknown.
export type RealCutoff =
  | { grade: CutoffGrade; kind: "real"; value: number; approx: boolean }
  | { grade: CutoffGrade; kind: "estimated"; value: number }
  | { grade: CutoffGrade; kind: "unknown" }

export type RealCutoffs = {
  cutoffs: RealCutoff[] // A+ down to E
  graded: number // entries with a grade
  leftOut: number // of those, how many weren't used (see the top)
}

// What the grades say about one cutoff: it's somewhere from `from` (one
// above the highest total of the grade below) to `to` (the lowest total
// that got the grade).
type Range = { grade: CutoffGrade; from: number; to: number }

// The grade just below each cutoff grade: A+ → A, …, E → F.
const GRADE_BELOW: Record<CutoffGrade, Grade> = {
  "A+": "A",
  A: "B",
  B: "C",
  C: "D",
  D: "E",
  E: "F",
}

export function realCutoffs(entries: GradedEntry[]): RealCutoffs {
  const usable = entries.filter((e) => !failedOnEndSem(e))
  const leftOut = new Set<GradedEntry>(entries.filter((e) => failedOnEndSem(e)))

  // 1. What the grades say about each cutoff (null: too few, or they
  //    don't agree).
  const ranges: (Range | null)[] = GRADE_RULES.map(({ grade }) => {
    const boundary = readBoundary(
      usable.filter((e) => e.grade === grade),
      usable.filter((e) => e.grade === GRADE_BELOW[grade])
    )
    if (boundary === null) return null
    for (const e of boundary.contradicting) leftOut.add(e)
    return { grade, from: boundary.from, to: boundary.to }
  })

  // 2. Estimates from the rule, fitted to everything the grades say.
  const estimates = estimateFromRule(
    ranges.filter((r): r is Range => r !== null)
  )

  // 3. One number per cutoff, or unknown.
  const cutoffs: RealCutoff[] = GRADE_RULES.map(({ grade }, i) => {
    const range = ranges[i]
    if (range !== null && possibleValues(range) <= MAX_GAP) {
      return {
        grade,
        kind: "real",
        value: range.to,
        approx: possibleValues(range) > 1,
      }
    }
    const estimate = estimates?.[grade]
    if (estimate && possibleValues(estimate) <= MAX_GAP) {
      return {
        grade,
        kind: "estimated",
        value: Math.round((estimate.from + estimate.to) / 2),
      }
    }
    return { grade, kind: "unknown" }
  })

  return { cutoffs, graded: entries.length, leftOut: leftOut.size }
}

// How many whole-mark cutoffs a range allows, e.g. 73 to 75 → 3. (For a
// real cutoff this is the gap between the lowest total with the grade and
// the highest total with the grade below.)
function possibleValues(range: { from: number; to: number }): number {
  return range.to - range.from + 1
}

// An F with a known end-sem of 18 or less (17.5 rounds up to 18).
function failedOnEndSem(e: GradedEntry): boolean {
  return e.grade === "F" && e.endsem !== null && e.endsem <= END_SEM_FAIL_MAX
}

// The cutoff between two neighbouring grades from their entries, or null
// when it can't be trusted (too few entries, or too many contradictions).
export function readBoundary(
  higher: GradedEntry[], // e.g. everyone who got an A
  lower: GradedEntry[] // e.g. everyone who got a B
): { from: number; to: number; contradicting: GradedEntry[] } | null {
  // Try every possible cutoff t. Entries on the wrong side of it are the
  // ones contradicting the rest: higher-grade totals below t, lower-grade
  // totals at or above t. Keep the t with the fewest.
  let fewest = Infinity
  let best: number[] = []
  for (let t = 0; t <= 101; t++) {
    const wrong =
      higher.filter((e) => e.total < t).length +
      lower.filter((e) => e.total >= t).length
    if (wrong < fewest) {
      fewest = wrong
      best = [t]
    } else if (wrong === fewest) {
      best.push(t)
    }
  }
  if (fewest > MAX_CONTRADICTING) return null

  // When two different entries could be the odd one out, the cutoff could
  // be on either side: take the range that covers every choice.
  let from = Infinity
  let to = -Infinity
  const contradicting = new Set<GradedEntry>()
  for (const t of best) {
    const keptHigher = higher.filter((e) => e.total >= t)
    const keptLower = lower.filter((e) => e.total < t)
    if (keptHigher.length < MIN_PER_SIDE || keptLower.length < MIN_PER_SIDE) {
      return null
    }
    from = Math.min(from, Math.max(...keptLower.map((e) => e.total)) + 1)
    to = Math.max(to, Math.min(...keptHigher.map((e) => e.total)))
    for (const e of [...higher, ...lower]) {
      if (!keptHigher.includes(e) && !keptLower.includes(e)) {
        contradicting.add(e)
      }
    }
  }
  return { from, to, contradicting: [...contradicting] }
}

// The rule's average and spread are searched over these ranges (fine
// enough that every whole-mark cutoff they can give is reached).
const MEAN_RANGE = { from: 20, to: 95, step: 0.1 }
const SPREAD_RANGE = { from: 2, to: 30, step: 0.1 }

// How many steps fit in a range, e.g. 20 to 95 by 0.1 → 750.
function steps(range: { from: number; to: number; step: number }): number {
  return Math.round((range.to - range.from) / range.step)
}

// Every cutoff the rule allows, given what the grades say: tries every
// average and spread, keeps those that agree with all the known ranges,
// and returns each grade's lowest and highest cutoff among them. null when
// too little is known, or when no average and spread fits (then the rule
// doesn't describe this subject, and guessing would mislead).
export function estimateFromRule(
  known: Range[]
): Record<string, { from: number; to: number }> | null {
  if (known.length < MIN_READ_FOR_ESTIMATES) return null

  const knownRules = known.map((range) => ({
    range,
    rule: GRADE_RULES.find((g) => g.grade === range.grade)!,
  }))
  const result: Record<string, { from: number; to: number }> = {}
  let fits = 0
  for (let i = 0; i <= steps(MEAN_RANGE); i++) {
    const mean = MEAN_RANGE.from + i * MEAN_RANGE.step
    for (let j = 0; j <= steps(SPREAD_RANGE); j++) {
      const spread = SPREAD_RANGE.from + j * SPREAD_RANGE.step
      const agrees = knownRules.every(({ range, rule }) => {
        const value = ruleCutoff(rule, mean, spread)
        return value >= range.from && value <= range.to
      })
      if (!agrees) continue
      fits++
      for (const rule of GRADE_RULES) {
        const value = ruleCutoff(rule, mean, spread)
        const seen = result[rule.grade]
        result[rule.grade] = seen
          ? { from: Math.min(seen.from, value), to: Math.max(seen.to, value) }
          : { from: value, to: value }
      }
    }
  }
  return fits === 0 ? null : result
}

// True when at least one cutoff is read off real grades: then the real
// cutoffs replace the prediction as the page's headline.
export function hasRealCutoff(result: RealCutoffs | null): boolean {
  return result?.cutoffs.some((c) => c.kind === "real") ?? false
}
