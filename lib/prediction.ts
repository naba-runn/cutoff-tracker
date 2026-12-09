// Predicted grade cutoffs for a subject, worked out from the class's totals.
//
// The rule (from a Desmos graph by u/Super382946,
// https://www.desmos.com/calculator/lpjvq1sdv4): for each grade,
//   cutoff = ceil(min(hi, max(lo, average + k × spread)))
// on totals out of 100. So a cutoff moves with the class average and spread,
// but never goes outside its [lo, hi] limits. Below E is F.
//
// We only have the marks students chose to submit, not the whole class, so
// we use their average and spread as the class's.
//
// Before working out the average and spread we "winsorize" the totals:
// any total far outside the middle half of the class is pulled in to the
// edge of a fence, not dropped. Why:
//   - The plain standard deviation lets a few junk entries dominate. Our
//     samples are small and self-reported, so a mistyped 0 or a troll's 100
//     can blow it up, and A+ = average + 2 × spread doubles the damage.
//   - The interquartile range ignores the tails entirely, so it
//     underestimates the spread when the middle of the class is bunched
//     together but real students sit further out.
//   - Clamping keeps every entry (and its count) but limits how much an
//     extreme one can pull. See winsorize.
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

// Whether a cutoff came straight from the formula (null) or the formula
// went past the grade's limits and the cutoff was held at one:
// "cap" = its upper limit (hi, e.g. A+ 90), "floor" = its lower limit (lo).
export type Clamp = "cap" | "floor" | null

// The lowest total that gets each grade, e.g. { grade: "A+", cutoff: 83,
// clamp: null }.
export type Cutoff = { grade: CutoffGrade; cutoff: number; clamp: Clamp }

export type Confidence = "low" | "medium" | "high"

// Lab subjects don't use the rule above: their cutoffs are fixed, whatever
// the class scores (as described in rankpredictor.in's GPA calculator notes:
// "Lab Subjects (always absolute)"). Totals are out of 100 (60 + 40).
export const LAB_CUTOFFS: Cutoff[] = [
  { grade: "A+", cutoff: 90, clamp: null },
  { grade: "A", cutoff: 80, clamp: null },
  { grade: "B", cutoff: 70, clamp: null },
  { grade: "C", cutoff: 60, clamp: null },
  { grade: "D", cutoff: 50, clamp: null },
  { grade: "E", cutoff: 40, clamp: null },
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
  mean: number // the average used, to 1 decimal place
  spread: number // the spread used (SD of the winsorized totals), 1 decimal
  confidence: Confidence
}

// Rounds UP, ignoring tiny floating-point errors. Computers can't store
// numbers like 0.7 exactly, so 64.4 - 0.7 × 12 comes out as
// 56.00000000000001 instead of 56, and a plain Math.ceil would give 57.
// Rounding to 6 decimal places first removes that error.
function ceilClean(x: number): number {
  return Math.ceil(Math.round(x * 1e6) / 1e6)
}

// The cutoff for each grade from the class average and spread.
// e.g. cutoffs(57, 13) → A+ 83, A 72, B 60, C 51, D 43, E 35 (floor)
export function cutoffs(mean: number, spread: number): Cutoff[] {
  return GRADE_RULES.map((rule) => {
    const raw = mean + rule.k * spread
    const clamp: Clamp =
      raw >= rule.hi ? "cap" : raw <= rule.lo ? "floor" : null
    return { grade: rule.grade, cutoff: ruleCutoff(rule, mean, spread), clamp }
  })
}

// One grade's cutoff from the class average and spread (what cutoffs()
// works out for each grade). Also used to fit real cutoffs
// (lib/real-cutoffs.ts), which tries many averages and spreads.
export function ruleCutoff(
  rule: (typeof GRADE_RULES)[number],
  mean: number,
  spread: number
): number {
  const raw = mean + rule.k * spread
  return ceilClean(Math.min(rule.hi, Math.max(rule.lo, raw)))
}

// How many grades are held at their cap, e.g. for "most cutoffs here are
// at their maximum".
export function cappedCount(cutoffList: Cutoff[]): number {
  return cutoffList.filter((c) => c.clamp === "cap").length
}

// The mean and population standard deviation of some totals (at least one).
export function meanAndSd(totals: number[]): { mean: number; sd: number } {
  const mean = totals.reduce((sum, t) => sum + t, 0) / totals.length
  const variance =
    totals.reduce((sum, t) => sum + (t - mean) ** 2, 0) / totals.length
  return { mean, sd: Math.sqrt(variance) }
}

// The value `p` (0 to 1) of the way through a sorted list, drawing a
// straight line between neighbouring entries when it falls between them
// (the same method as Excel's QUARTILE.INC and Postgres's percentile_cont).
// e.g. p = 0.25 in [10, 20, 30, 40, 50] → 20.
function quantile(sorted: number[], p: number): number {
  const position = p * (sorted.length - 1)
  const below = Math.floor(position)
  const above = Math.ceil(position)
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below)
}

// Pulls in totals far from the middle half of the class (see the top of
// this file). The fences are Q1 − 1.5 × IQR and Q3 + 1.5 × IQR, where Q1
// and Q3 are the 25th and 75th percentile totals and IQR = Q3 − Q1; a total
// outside a fence becomes that fence. Nothing is dropped: the result has
// the same number of totals, in the same order.
// e.g. 0 in a class whose middle half is 56–68 (IQR 12) becomes 38.
export function winsorize(totals: number[]): number[] {
  const sorted = [...totals].sort((a, b) => a - b)
  const q1 = quantile(sorted, 0.25)
  const q3 = quantile(sorted, 0.75)
  const iqr = q3 - q1
  const lowFence = q1 - 1.5 * iqr
  const highFence = q3 + 1.5 * iqr
  return totals.map((t) => Math.min(highFence, Math.max(lowFence, t)))
}

// Rounds to 1 decimal place, e.g. 55.24 → 55.2.
function round1(x: number): number {
  return Math.round(x * 10) / 10
}

// The predicted cutoffs from the submitted totals (at least one): the
// mean and population standard deviation of the winsorized totals. The
// average and spread are rounded to 1 decimal place BEFORE the rule is
// applied, so the working shown on the page ("55.2 + 2 × 13.1 = 81.4")
// adds up exactly to the cutoff we show.
export function predictCutoffs(totals: number[]): {
  mean: number
  spread: number
  cutoffs: Cutoff[]
} {
  const clamped = meanAndSd(winsorize(totals))
  const mean = round1(clamped.mean)
  const spread = round1(clamped.sd)
  return { mean, spread, cutoffs: cutoffs(mean, spread) }
}

// The A+ working with this subject's numbers, for "How this works", e.g.
//   "Average 55.2, spread 13.1 → A+ = 55.2 + 2 × 13.1 = 81.4 → 82"
// and when the limit kicks in:
//   "... = 92.5, above the maximum the rule allows → 90"
export function workingText(prediction: {
  mean: number
  spread: number
  cutoffs: Cutoff[]
}): string {
  const { mean, spread, cutoffs: list } = prediction
  const rule = GRADE_RULES[0] // A+
  const top = list[0]
  const raw = round1(mean + rule.k * spread) // exact: both are 1-decimal
  const start = `Average ${mean.toFixed(1)}, spread ${spread.toFixed(1)} → A+ = ${mean.toFixed(1)} + ${rule.k} × ${spread.toFixed(1)} = ${raw.toFixed(1)}`
  if (top.clamp === "cap")
    return `${start}, above the maximum the rule allows → ${top.cutoff}`
  if (top.clamp === "floor")
    return `${start}, below the minimum the rule allows → ${top.cutoff}`
  return `${start} → ${top.cutoff}`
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

// One row of the grade sheet: a grade and the totals it covers, from its
// cutoff `from` up to `to`. A+ has no `to` ("and above"); F has no `from`
// ("below ..."); a grade squeezed out by the one above has neither ("none").
// `clamp` says whether `from` was held at the grade's cap or floor.
export type GradeBand = {
  grade: Grade
  from: number | null
  to: number | null
  clamp: Clamp
}

// The band of totals each grade covers, the way a grade sheet shows it:
//   A+ 88 and above, A 80–87, ..., E 48–55, F below 48.
// Works for the predicted cutoffs and the fixed lab ones.
export function gradeBands(cutoffList: Cutoff[]): GradeBand[] {
  const bands: GradeBand[] = cutoffList.map((c, g) => {
    if (g === 0)
      return { grade: c.grade, from: c.cutoff, to: null, clamp: c.clamp }
    const top = cutoffList[g - 1].cutoff - 1 // one below the grade above
    if (top < c.cutoff)
      return { grade: c.grade, from: null, to: null, clamp: c.clamp }
    return { grade: c.grade, from: c.cutoff, to: top, clamp: c.clamp }
  })
  const lowest = cutoffList.at(-1)?.cutoff ?? 35
  bands.push({ grade: "F", from: null, to: lowest - 1, clamp: null })
  return bands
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
