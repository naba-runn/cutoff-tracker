"use client"

// Bar chart of how many students scored in each 10-mark range.
// If the student has submitted, the bar containing their total is highlighted.

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { HistogramBucket } from "@/lib/stats"

const chartConfig = {
  count: { label: "Students" },
} satisfies ChartConfig

type MarksHistogramProps = {
  buckets: HistogramBucket[]
  yourTotal: number | null
}

export function MarksHistogram({ buckets, yourTotal }: MarksHistogramProps) {
  // Recharts colours each bar using the `fill` field on its data item.
  const data = buckets.map((b) => {
    const isYours =
      yourTotal !== null && yourTotal >= b.from && yourTotal <= b.to
    return {
      ...b,
      fill: isYours ? "var(--primary)" : "var(--chart-2)",
    }
  })

  return (
    <ChartContainer
      config={chartConfig}
      className="aspect-[4/3] w-full sm:aspect-video"
    >
      <BarChart data={data} margin={{ left: -20, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="from" // label bars "0", "10", … to keep them short on phones
          tickLine={false}
          axisLine={false}
          interval={0}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) =>
                `Total ${payload[0]?.payload.label}`
              }
            />
          }
        />
        <Bar dataKey="count" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}
