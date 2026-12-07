// "Your grade": the answer a student came for, shown big at the top of the
// cutoffs card once they've submitted. Used for theory (a likely grade from
// the predicted cutoffs) and labs (an exact grade from the fixed ones).
// Drawn like an answer sheet: the grade in its own box, the total in digit
// boxes.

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
    <div className="flex items-stretch gap-3">
      <div className="flex w-28 shrink-0 flex-col items-center justify-center border-2 border-primary px-2 py-2 text-center">
        <p className="print-label">{exact ? "Your grade" : "Likely grade"}</p>
        <p
          className={`mt-1 leading-none font-extrabold whitespace-nowrap text-primary ${grade.length > 2 ? "text-3xl" : "text-6xl"}`}
        >
          {grade}
        </p>
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-1.5">
        <DigitBoxes value={total} />
        <p className="text-sm font-semibold">Your total, out of 100</p>
        {percentile !== null && (
          <p className="text-sm text-pretty text-muted-foreground">
            Higher than {percentile}% of submissions when you last submitted
          </p>
        )}
      </div>
    </div>
  )
}

// A number in printed digit boxes, e.g. 71 as [0][7][1], like the roll
// number boxes on an answer sheet. Screen readers just hear "71".
export function DigitBoxes({ value }: { value: number }) {
  const digits = String(Math.round(value)).padStart(3, "0").split("")
  return (
    <p>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="flex gap-1">
        {digits.map((digit, i) => (
          <span
            key={i}
            className="grid h-10 w-8 place-items-center border-2 border-primary text-xl font-extrabold"
          >
            {digit}
          </span>
        ))}
      </span>
    </p>
  )
}
