// The link preview image for a subject page: the picture WhatsApp (and other
// apps) show under a shared link. Next.js serves it at
// /sem/3/cs/data-structures/opengraph-image and adds the <meta> tags that
// point to it.
//
// It shows the subject, semester and branch, and either
// "42 submissions — avg 71.3" or "6 of 15 needed". Like the page, it never
// shows anything about individual entries, and no average under 15.
import { ImageResponse } from "next/og"

import { previewStatsLine } from "@/lib/share"
import { getCurrentSession, isSemesterOpen } from "@/lib/session"
import { MIN_SUBMISSIONS, computeStats } from "@/lib/stats"
import { findBranch, findSubject, parseSemester } from "@/lib/subjects"
import { getTotals } from "@/lib/submissions"

export const alt = "Cutoff Tracker: anonymous class stats for this subject"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image({
  params,
}: {
  params: Promise<{ sem: string; branch: string; subject: string }>
}) {
  const {
    sem: semText,
    branch: branchSlug,
    subject: subjectSlug,
  } = await params

  const sem = parseSemester(semText)
  const branch = sem === null ? null : findBranch(sem, branchSlug)
  const subject =
    sem === null || branch === null
      ? null
      : findSubject(sem, branch, subjectSlug)

  // A bad link still gets a (plain) image rather than an error.
  if (sem === null || branch === null || subject === null) {
    return card("Cutoff Tracker", "MIT Manipal", "Anonymous grade cutoffs")
  }

  let statsLine: string
  if (!isSemesterOpen(sem)) {
    statsLine = previewStatsLine({ open: false })
  } else {
    try {
      const totals = await getTotals(
        getCurrentSession(),
        sem,
        branch.slug,
        subject.slug
      )
      const mean =
        totals.length >= MIN_SUBMISSIONS ? computeStats(totals).mean : null
      statsLine = previewStatsLine({ open: true, count: totals.length, mean })
    } catch (error) {
      // The database is unreachable: still make an image, without numbers.
      console.error("Couldn't load totals for the preview image:", error)
      statsLine = "Add your marks anonymously"
    }
  }

  return card(subject.name, `Semester ${sem} · ${branch.label}`, statsLine)
}

// The image itself: dark, like the site. ImageResponse understands a subset
// of HTML and CSS (every <div> with more than one child needs display: flex).
function card(title: string, subtitle: string, statsLine: string) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#0a0a0a",
        color: "#fafafa",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 32, color: "#a3a3a3" }}>
        Cutoff Tracker · MIT Manipal
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div
          style={{
            display: "flex",
            fontSize: title.length > 40 ? 64 : 80,
            fontWeight: 700,
            lineHeight: 1.1,
          }}
        >
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 36, color: "#a3a3a3" }}>
          {subtitle}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignSelf: "flex-start",
          padding: "16px 28px",
          borderRadius: 16,
          background: "#262626",
          fontSize: 40,
          fontWeight: 600,
        }}
      >
        {statsLine}
      </div>
    </div>,
    {
      ...size,
      headers: {
        // Vercel's CDN keeps each image for 10 minutes and serves that copy,
        // so the numbers stay fairly fresh without a database query per view.
        // After that it serves the old copy for up to a day while making a
        // new one in the background. (WhatsApp also keeps its own copy of a
        // preview for a while.)
        "Cache-Control":
          "public, max-age=0, s-maxage=600, stale-while-revalidate=86400",
      },
    }
  )
}
