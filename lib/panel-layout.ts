// Which order a subject page shows its parts in (see components/subject-panel.tsx).
//
//   "form-first":    the marks form leads. Used while a subject has fewer
//                    than MIN_SUBMISSIONS entries: the stats need more marks,
//                    so adding yours is the main thing to do.
//   "cutoffs-first": the likely cutoffs (and your grade) lead, the class
//                    stats follow, and the form is folded away at the end.
//                    Used once the stats are unlocked: most visitors came
//                    to see where they stand.
//
// The order is picked ONCE per visit, from the stats the server sends with
// the page, and never changes while the page is open, so nothing jumps
// around under the student's thumb (e.g. when their own submission is the
// one that unlocks the stats). If the server couldn't load the stats, the
// page goes form-first, which works without stats.

export type PanelLayout = "form-first" | "cutoffs-first"

export type FirstStatsResult =
  { kind: "loaded"; enough: boolean } | { kind: "error" }

export function chooseLayout(result: FirstStatsResult): PanelLayout {
  return result.kind === "loaded" && result.enough
    ? "cutoffs-first"
    : "form-first"
}
