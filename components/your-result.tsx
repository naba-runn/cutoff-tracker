// "Your grade": the answer a student came for, shown big at the top of the
// cutoffs card once they've submitted. Used for theory (a likely grade from
// the predicted cutoffs) and labs (an exact grade from the fixed ones).

type YourResultProps = {
  grade: string // e.g. "B", or "B to A" for theory when it's on a boundary
  exact: boolean // labs: fixed cutoffs, so the grade is certain
  total: number
  // % of other submissions below this total when the student last submitted
  // (null until the subject had enough submissions).
  percentile: number | null
}

export function YourResult({
  grade,
  exact,
  total,
  percentile,
}: YourResultProps) {
  return (
    // Tinted with the accent: the one place on the page that's about "you".
    <div className="rounded-lg bg-primary/10 px-4 py-3">
      <p className="text-sm text-foreground/80">
        {exact ? "Your grade" : "Your likely grade"}
      </p>
      <p className="text-5xl font-semibold tracking-tight text-primary">
        {grade}
      </p>
      <p className="mt-1 text-sm text-foreground/80">
        Your total {total} / 100
        {percentile !== null && (
          <>
            {" "}
            · higher than {percentile}% of submissions when you last submitted
          </>
        )}
      </p>
    </div>
  )
}
