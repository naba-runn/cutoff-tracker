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
import { poolBranches } from "@/lib/shared-subjects"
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
        poolBranches(sem, branch.slug, subject.slug),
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

// The image itself: a strip of the answer sheet, like the site (violet
// print on paper, timing marks down the left edge). ImageResponse
// understands a subset of HTML and CSS (every <div> with more than one child
// needs display: flex).
const PRINT = "#6441c2"
const PAPER = "#fbfaff"
const INK = "#1d1c22"

function card(title: string, subtitle: string, statsLine: string) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: PAPER,
        color: INK,
        fontFamily: "sans-serif",
      }}
    >
      {/* Timing marks */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "40px 0 40px 28px",
        }}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} style={{ width: 22, height: 9, background: INK }} />
        ))}
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "48px 64px 56px 40px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            border: `4px solid ${PRINT}`,
            padding: "14px 24px",
            color: PRINT,
          }}
        >
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800 }}>
            CUTOFF TRACKER
          </div>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 2 }}>
            MIT MANIPAL · UNOFFICIAL
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 40 ? 62 : 78,
              fontWeight: 800,
              lineHeight: 1.1,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 34, color: "#5d5a69" }}>
            {subtitle}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* One filled bubble, like the site's chosen answers. */}
          <div
            style={{
              width: 64,
              height: 34,
              borderRadius: 999,
              background: PRINT,
            }}
          />
          <div
            style={{
              display: "flex",
              border: `4px solid ${PRINT}`,
              padding: "12px 24px",
              fontSize: 38,
              fontWeight: 700,
            }}
          >
            {statsLine}
          </div>
        </div>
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
