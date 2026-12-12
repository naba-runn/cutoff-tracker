import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { LabCutoffs } from "@/components/lab-cutoffs"
import { GradeEntryWhenMarksClosed } from "@/components/grade-entry"
import { SemesterClosed } from "@/components/semester-closed"
import { SheetHeader } from "@/components/site-wordmark"
import { SubjectPanel } from "@/components/subject-panel"
import {
  SEMESTERS,
  findBranch,
  findSubject,
  getBranches,
  getCoreSubjects,
  isRemovedSubject,
  parseSemester,
} from "@/lib/subjects"
import { isLabSubject, structureFor } from "@/lib/marks"
import { pickerHref } from "@/lib/picker"
import {
  getCurrentSession,
  isGradeEntryOpen,
  isSemesterOpen,
  sessionLabel,
} from "@/lib/session"
import type { StatsResponse } from "@/lib/stats"
import { poolBranches } from "@/lib/shared-subjects"
import { getSubjectStats } from "@/lib/stats-cache"

// The page includes the subject's stats, so it's rebuilt at most every 60
// seconds (in the background: visitors get the last copy straight away), and
// straight after a submit for this subject (revalidateTag in
// app/api/submit/route.ts). Must be a plain number for Next.js to read it.
export const revalidate = 60

// Pre-build every core subject page, e.g. /sem/5/cs/cloud-computing-and-devops.
// Whether a semester is open comes from lib/site-config.ts, which only
// changes with a deploy; the stats in the page refresh as described above.
// Elective options (about 1,350 pages, e.g. /sem/6/aero/applied-aerodynamics)
// are left out to keep builds fast: Next.js renders each one on its first
// visit and keeps it (dynamicParams is true by default).
export function generateStaticParams() {
  return SEMESTERS.flatMap((sem) =>
    getBranches(sem).flatMap((branch) =>
      getCoreSubjects(sem, branch).map((subject) => ({
        sem: String(sem),
        branch: branch.slug,
        subject: subject.slug,
      }))
    )
  )
}

// The page title and description, also used for link previews. The preview
// image itself comes from opengraph-image.tsx next to this file.
export async function generateMetadata(
  props: PageProps<"/sem/[sem]/[branch]/[subject]">
): Promise<Metadata> {
  const params = await props.params
  const sem = parseSemester(params.sem)
  const branch = sem === null ? null : findBranch(sem, params.branch)
  const subject =
    sem === null || branch === null
      ? null
      : findSubject(sem, branch, params.subject)
  if (sem === null || branch === null || subject === null) return {}

  const title = `${subject.name} cutoff · Sem ${sem} ${branch.label}`
  const description = `Anonymous marks from MIT Manipal students to estimate the ${subject.name} grade cutoffs. Add yours in 30 seconds.`
  return {
    title,
    description,
    openGraph: { title, description },
  }
}

export default async function SubjectPage(
  props: PageProps<"/sem/[sem]/[branch]/[subject]">
) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branch = findBranch(sem, params.branch)
  if (branch === null) notFound()

  const subject = findSubject(sem, branch, params.subject)
  if (subject === null) {
    // Old links to a slot that is now split into options (e.g.
    // "flexible-core-1-a1-b1-c1-d1"), or to an open elective, go to the
    // subject list (/?sem=5&branch=it) so students can pick their option.
    if (isRemovedSubject(sem, branch, params.subject)) {
      redirect(pickerHref(sem, branch))
    }
    notFound()
  }

  // The branch labels in this subject's pool, e.g. ["AIML", "CCE", "CS",
  // "IT"]; just one for a subject that isn't shared.
  const sharedWith = poolBranches(sem, branch.slug, subject.slug).map(
    (slug) => findBranch(sem, slug)?.label ?? slug.toUpperCase()
  )

  return (
    <main className="flex flex-1 flex-col gap-3 py-4 sm:py-6">
      <div className="flex flex-col gap-2">
        {/* The sheet's header: the site, then Semester / Branch / Credits
            boxes. Semester and Branch link back to the picker. */}
        <SheetHeader
          fields={[
            { label: "Semester", value: sem, href: pickerHref(sem) },
            {
              label: "Branch",
              value: branch.label,
              href: pickerHref(sem, branch),
            },
            { label: "Credits", value: subject.credits },
          ]}
        />
        {/* Back to the table of every subject: the next one to fill in, or
            the right one if this was picked by mistake. */}
        <Link
          href={pickerHref(sem, branch)}
          // Visiting it sets the "last_pick" cookie, so only load when tapped.
          prefetch={false}
          className="-my-1 inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-primary underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All subjects
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.01em] text-balance">
            {subject.name}
          </h1>
          {subject.code && (
            <p className="text-sm text-muted-foreground">{subject.code}</p>
          )}
          {/* A shared subject's numbers come from several branches: say
              so, or students wonder why they change when their own class
              didn't submit. */}
          {sharedWith.length > 1 && (
            <p className="text-sm text-pretty text-muted-foreground">
              Includes {listText(sharedWith)}.
            </p>
          )}
          {subject.unofficial && (
            <p className="text-sm text-pretty text-muted-foreground">
              Unofficial list: this option comes from student posts, not an
              official document, so it may be incomplete or out of date.
            </p>
          )}
        </div>
      </div>

      {/* Only semesters in OPEN_SEMESTERS (lib/site-config.ts) take marks. */}
      {isSemesterOpen(sem) ? (
        <SubjectPanel
          initialStats={await loadStats(sem, branch.slug, subject)}
          sem={sem}
          branch={branch.slug}
          subject={subject.slug}
          structure={structureFor(subject.name)}
          sessionLabel={sessionLabel(getCurrentSession())}
          gradeEntryOpen={isGradeEntryOpen(sem)}
        />
      ) : (
        <>
          {/* Results out but marks closed: a student who entered marks
              can still add their grade (theory subjects only). */}
          {isGradeEntryOpen(sem) && structureFor(subject.name) === "theory" && (
            <GradeEntryWhenMarksClosed
              sem={sem}
              branch={branch.slug}
              subject={subject.slug}
            />
          )}
          <SemesterClosed />
          {/* Fixed cutoffs are worth showing even when marks are closed. */}
          {structureFor(subject.name) === "lab" && (
            <LabCutoffs yourTotal={null} />
          )}
        </>
      )}
    </main>
  )
}

// The subject's stats, or null when the page should go without them (the
// page still works: the browser then asks /api/stats itself):
//   - during `next build`: builds (and CI, which has no real database)
//     never touch the database. The first visits after a deploy get the
//     stats from the browser, then the page is rebuilt with them within a
//     minute (`revalidate` above).
//   - if the database is down, or slower than STATS_TIMEOUT_MS.
const STATS_TIMEOUT_MS = 3000

async function loadStats(
  sem: number,
  branch: string,
  subject: { slug: string; name: string }
): Promise<StatsResponse | null> {
  if (process.env.NEXT_PHASE === "phase-production-build") return null

  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), STATS_TIMEOUT_MS)
  )
  try {
    return await Promise.race([
      getSubjectStats(
        getCurrentSession(),
        sem,
        branch,
        subject.slug,
        isLabSubject(subject.name)
      ),
      timeout,
    ])
  } catch (error) {
    console.error("Failed to load stats for the page:", error)
    return null
  }
}

// ["A", "B", "C"] → "A, B and C"
function listText(items: string[]): string {
  return items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
}
