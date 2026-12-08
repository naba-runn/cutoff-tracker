// Predicted grade cutoffs for a subject, worked out from the class's totals.
//
// The rule (from a Desmos graph by u/Super382946,
// https://www.desmos.com/calculator/lpjvq1sdv4): for each grade,
//   cutoff = ceil(min(hi, max(lo, mean + k × sd)))
// where mean and sd are the class's average and (population) standard
// deviation of totals out of 100. So a cutoff moves with the class average
// and spread, but never goes outside its [lo, hi] limits. Below E is F.
//
// We only have the marks students chose to submit, not the whole class, so
// we use their average and spread as the class's. That gives one cutoff per
// grade; the confidence label (from how many submitted) says how much to
// trust it.
//
// Plain functions, no database code. Only aggregates leave the server.

export type Grade = "A+" | "A" | "B" | "C" | "D" | "E" | "F"

// From the top grade down. F has no rule: it's anything below E's cutoff.
export const GRADE_RULES = [
  { grade: "A+", k: 2.0, lo: 75, hi: 90 },
  { grade: "A", k: 1.1, lo: 67, hi: 82 },
  { grade: "B", k: 0.2, lo: 59, hi: 74 },
  { grade: "C", k: -0.7, lo: 51, hi: 66 },
  { grade: "D", k: -1.6, lo: 43, hi: 58 },
  { grade: "E", k: -2.5, lo: 35, hi: 50 },
] as const

export type CutoffGrade = (typeof GRADE_RULES)[number]["grade"] // A+ … E

// The lowest total that gets each grade, e.g. { grade: "A+", cutoff: 83 }.
export type Cutoff = { grade: CutoffGrade; cutoff: number }

export type Confidence = "low" | "medium" | "high"

// Lab subjects don't use the rule above: their cutoffs are fixed, whatever
// the class scores (as described in rankpredictor.in's GPA calculator notes:
// "Lab Subjects (always absolute)"). Totals are out of 100 (60 + 40).
export const LAB_CUTOFFS: Cutoff[] = [
  { grade: "A+", cutoff: 90 },
  { grade: "A", cutoff: 80 },
  { grade: "B", cutoff: 70 },
  { grade: "C", cutoff: 60 },
  { grade: "D", cutoff: 50 },
  { grade: "E", cutoff: 40 },
]

// A lab total's grade, e.g. 85 → "A", 39 → "F".
export function labGrade(total: number): Grade {
  return gradeFor(
    total,
    LAB_CUTOFFS.map((c) => c.cutoff)
  )
}

// What GET /api/stats sends back (only from MIN_SUBMISSIONS submissions on).
// Not sent for lab subjects: their cutoffs are fixed (LAB_CUTOFFS).
export type Prediction = {
  cutoffs: Cutoff[] // from A+ down to E
  confidence: Confidence
}

// Rounds UP, ignoring tiny floating-point errors. Computers can't store
// numbers like 0.7 exactly, so 64.4 - 0.7 × 12 comes out as
// 56.00000000000001 instead of 56, and a plain Math.ceil would give 57.
// Rounding to 6 decimal places first removes that error.
function ceilClean(x: number): number {
  return Math.ceil(Math.round(x * 1e6) / 1e6)
}

// The cutoff for each grade from the class mean and standard deviation.
// e.g. cutoffs(57, 13) → A+ 83, A 72, B 60, C 51, D 43, E 35
export function cutoffs(mean: number, sd: number): Cutoff[] {
  return GRADE_RULES.map((rule) => ({
    grade: rule.grade,
    cutoff: ceilClean(Math.min(rule.hi, Math.max(rule.lo, mean + rule.k * sd))),
  }))
}

// The mean and population standard deviation of some totals (at least one).
export function meanAndSd(totals: number[]): { mean: number; sd: number } {
  const mean = totals.reduce((sum, t) => sum + t, 0) / totals.length
  const variance =
    totals.reduce((sum, t) => sum + (t - mean) ** 2, 0) / totals.length
  return { mean, sd: Math.sqrt(variance) }
}

// The predicted cutoffs from the submitted totals (at least one): the rule
// above with the submitted students' mean and sd standing in for the class's.
export function predictCutoffs(totals: number[]): Cutoff[] {
  const { mean, sd } = meanAndSd(totals)
  return cutoffs(mean, sd)
}

// How much to trust the prediction, from how many students submitted.
// More submissions = a better picture of the whole class.
export const MEDIUM_CONFIDENCE_FROM = 40
export const HIGH_CONFIDENCE_FROM = 100

export function confidenceLabel(count: number): Confidence {
  if (count >= HIGH_CONFIDENCE_FROM) return "high"
  if (count >= MEDIUM_CONFIDENCE_FROM) return "medium"
  return "low"
}

// The grade a total gets with a given set of cutoffs (A+ first).
// e.g. 74 with A 72 and A+ 83 → "A"
function gradeFor(total: number, cutoffList: number[]): Grade {
  const index = cutoffList.findIndex((cutoff) => total >= cutoff)
  return index === -1 ? "F" : GRADE_RULES[index].grade
}

// The grade a total gets with the predicted cutoffs, e.g. 74 with A 72 → "A".
export function predictedGrade(total: number, cutoffList: Cutoff[]): Grade {
  return gradeFor(
    total,
    cutoffList.map((c) => c.cutoff)
  )
}

// What a just-saved total means, for the form's success message:
//   lab:    "grade A"   (fixed cutoffs, so it's exact)
//   theory: "likely A"  (from the predicted cutoffs)
// null when there's nothing to say yet (theory without a prediction).
export function gradePhrase(
  total: number,
  isLab: boolean,
  prediction: Prediction | null
): string | null {
  if (isLab) return `grade ${labGrade(total)}`
  if (prediction === null) return null
  return `likely ${predictedGrade(total, prediction.cutoffs)}`
}
