// The histogram drawn as columns of OMR bubbles (components/marks-histogram.tsx):
// each bubble stands for one submission, or for a few once a column would
// get too tall for a phone screen.
//
// Plain functions, no React, so they can be tested.

import type { HistogramBucket } from "@/lib/stats"

// The tallest a column may get, in bubbles.
export const MAX_BUBBLES = 12

export type BubbleColumn = HistogramBucket & {
  bubbles: number // how many bubbles to draw
  yours: boolean // the student's total falls in this range
}

export function bubbleColumns(
  buckets: HistogramBucket[],
  yourTotal: number | null,
  maxBubbles = MAX_BUBBLES
): { perBubble: number; columns: BubbleColumn[] } {
  const tallest = Math.max(0, ...buckets.map((b) => b.count))
  // e.g. tallest 30, max 12 → each bubble is 3 submissions.
  const perBubble = Math.max(1, Math.ceil(tallest / maxBubbles))

  const columns = buckets.map((bucket) => ({
    ...bucket,
    // Any range with submissions gets at least one bubble, so a small
    // count never disappears.
    bubbles:
      bucket.count === 0
        ? 0
        : Math.max(1, Math.round(bucket.count / perBubble)),
    yours:
      yourTotal !== null && yourTotal >= bucket.from && yourTotal <= bucket.to,
  }))

  return { perBubble, columns }
}
