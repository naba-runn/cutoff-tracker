// How the class's totals spread out, drawn as columns of OMR bubbles: one
// column per 10-mark range, one bubble per submission (or per few, once a
// column would get too tall; see lib/bubble-chart.ts). The class's bubbles
// are pencil grey; in the range your total falls in, the top bubble is
// yours, in the print colour.
//
// Plain HTML, no chart library. Screen readers get the same numbers as a
// table instead of the picture.

import { Bubble } from "@/components/omr"
import { bubbleColumns } from "@/lib/bubble-chart"
import type { HistogramBucket } from "@/lib/stats"

type MarksHistogramProps = {
  buckets: HistogramBucket[]
  yourTotal: number | null
}

export function MarksHistogram({ buckets, yourTotal }: MarksHistogramProps) {
  const { perBubble, columns } = bubbleColumns(buckets, yourTotal)

  return (
    <figure className="flex flex-col gap-2">
      <div aria-hidden="true">
        <div className="flex h-44 items-end justify-between gap-1 border-b-2 border-primary pb-1.5">
          {columns.map((column) => (
            <div
              key={column.from}
              className="flex flex-1 flex-col-reverse items-center gap-[3px]"
            >
              {Array.from({ length: column.bubbles }, (_, i) => (
                <Bubble
                  key={i}
                  fill={
                    column.yours && i === column.bubbles - 1 ? "you" : "class"
                  }
                  className="h-2.5 w-full max-w-6"
                />
              ))}
            </div>
          ))}
        </div>
        <div className="flex justify-between gap-1 pt-1 text-xs text-muted-foreground">
          {columns.map((column) => (
            <span key={column.from} className="flex-1 text-center">
              {column.from}
            </span>
          ))}
        </div>
      </div>

      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Bubble fill="class" className="h-2.5 w-5" />
          {perBubble === 1 ? "1 submission" : `about ${perBubble} submissions`}
        </span>
        {yourTotal !== null && (
          <span className="flex items-center gap-1.5">
            <Bubble fill="you" className="h-2.5 w-5" />
            You ({yourTotal})
          </span>
        )}
      </figcaption>

      <table className="sr-only">
        <caption>Submissions in each range of totals</caption>
        <thead>
          <tr>
            <th scope="col">Total</th>
            <th scope="col">Submissions</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => (
            <tr key={column.from}>
              <td>
                {column.label}
                {column.yours ? " (your range)" : ""}
              </td>
              <td>{column.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
