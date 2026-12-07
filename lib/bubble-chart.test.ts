import { describe, expect, it } from "vitest"

import { bubbleColumns } from "@/lib/bubble-chart"

const bucket = (from: number, count: number) => ({
  label: `${from}–${from + 9}`,
  from,
  to: from + 9,
  count,
})

describe("bubbleColumns", () => {
  it("draws one bubble per submission while columns are short", () => {
    const { perBubble, columns } = bubbleColumns(
      [bucket(50, 3), bucket(60, 5)],
      null
    )
    expect(perBubble).toBe(1)
    expect(columns.map((c) => c.bubbles)).toEqual([3, 5])
  })

  it("makes each bubble stand for more once a column gets tall", () => {
    const { perBubble, columns } = bubbleColumns(
      [bucket(50, 30), bucket(60, 4), bucket(70, 1), bucket(80, 0)],
      null
    )
    expect(perBubble).toBe(3) // 30 / 12, rounded up
    expect(columns.map((c) => c.bubbles)).toEqual([10, 1, 1, 0])
  })

  it("marks the range the student's total falls in", () => {
    const { columns } = bubbleColumns([bucket(60, 4), bucket(70, 2)], 71)
    expect(columns.map((c) => c.yours)).toEqual([false, true])
  })

  it("handles no submissions", () => {
    const { perBubble, columns } = bubbleColumns([bucket(0, 0)], null)
    expect(perBubble).toBe(1)
    expect(columns[0].bubbles).toBe(0)
  })
})
