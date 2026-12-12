// The home page: a picker on one page, every step staying open.
//   1. Semester   →  /?sem=5
//   2. Branch     →  /?sem=5&branch=it
//      (semesters 1–2: cycle → /?sem=1&cycle=phy, then stream →
//       /?sem=1&branch=cs-phy)
//   3. Subjects   (the table where you enter your marks; each name links to
//                  its /sem/5/it/<subject> page. A plain list instead for a
//                  semester that isn't taking marks.)
// Your choice in each step is highlighted, and tapping another option
// changes it. The URL is the only state, so back, refresh and sharing all
// work, and the page is rendered on the server: a shared link shows the
// subject list without waiting for JavaScript.
//
// A plain "/" shows your last semester + branch, remembered in the
// "last_pick" cookie (set by proxy.ts). "Change" adds ?change=1, which
// skips that, so you can always get back to an empty picker.
import type { Metadata } from "next"
import { cookies } from "next/headers"
import Link from "next/link"

import { PickerScroll } from "@/components/picker-scroll"
import { Bubble } from "@/components/omr"
import { SheetHeader } from "@/components/site-wordmark"
import { SubjectList } from "@/components/subject-list"
import { SubjectSheet } from "@/components/subject-sheet"
import {
  CYCLES,
  type Cycle,
  LAST_PICK_COOKIE,
  STREAMS,
  firstYearHref,
  isFirstYear,
  parsePickerParams,
  pickerHref,
  pickerSemesters,
  resolvePick,
  splitFirstYearBranch,
} from "@/lib/picker"
import {
  getCurrentSession,
  isGradeEntryOpen,
  isSemesterOpen,
  sessionLabel,
} from "@/lib/session"
import {
  type Branch,
  SEMESTERS,
  getBranches,
  getSubjects,
} from "@/lib/subjects"

// The tab title (and link-preview title) follows the URL, e.g.
// "Sem 5 IT subjects | Cutoff Tracker" for a shared /?sem=5&branch=it.
export async function generateMetadata(
  props: PageProps<"/">
): Promise<Metadata> {
  const { sem, branch } = parsePickerParams(await props.searchParams)
  if (sem === null) return {}
  const title = branch
    ? `Sem ${sem} ${branch.label} subjects`
    : `Semester ${sem}`
  return { title, openGraph: { title } }
}

export default async function HomePage(props: PageProps<"/">) {
  const cookieStore = await cookies()
  const { sem, branch, cycle, restored } = resolvePick(
    await props.searchParams,
    cookieStore.get(LAST_PICK_COOKIE)?.value
  )

  // The newest step gets the scroll marker, so it slides into view when it
  // appears (see components/picker-scroll.tsx).
  const newestStep =
    sem === null
      ? "semesters"
      : branch !== null
        ? `subjects-${sem}-${branch.slug}`
        : isFirstYear(sem) && cycle !== null
          ? `streams-${sem}-${cycle}`
          : `branches-${sem}`

  return (
    <main className="flex flex-1 flex-col gap-5 py-4 sm:py-6">
      <div className="flex flex-col gap-2">
        <SheetHeader isHome />
        <p className="text-sm text-muted-foreground">
          MIT Manipal · Anonymous marks, estimated grade cutoffs.
        </p>
      </div>

      {restored && (
        <p className="text-sm text-muted-foreground">
          Showing your last pick ·{" "}
          <Link
            href={pickerHref(null, null, { change: true })}
            className="inline-flex min-h-11 items-center font-semibold text-primary underline"
          >
            Change
          </Link>
        </p>
      )}

      <SemesterStep selected={sem} newestStep={newestStep} />

      {sem !== null &&
        (isFirstYear(sem) ? (
          <FirstYearSteps
            sem={sem}
            branch={branch}
            cycle={cycle}
            newestStep={newestStep}
          />
        ) : (
          <BranchStep sem={sem} selected={branch} newestStep={newestStep} />
        ))}

      {sem !== null && branch !== null && (
        <SubjectStep sem={sem} branch={branch} newestStep={newestStep} />
      )}
    </main>
  )
}

function SemesterStep({
  selected,
  newestStep,
}: {
  selected: number | null
  newestStep: string
}) {
  return (
    <Step id="semester-heading" title="Pick your semester">
      {newestStep === "semesters" && <PickerScroll step={newestStep} />}
      {/* One row of numbered bubbles, like the digit rows on an answer
          sheet. The chosen one is filled in. */}
      <div className="grid grid-cols-4 gap-1">
        {pickerSemesters(
          SEMESTERS,
          (sem) => isSemesterOpen(sem) || isGradeEntryOpen(sem)
        ).map((sem) => (
          <Link
            key={sem}
            href={pickerHref(sem)}
            scroll={false}
            aria-current={sem === selected ? "true" : undefined}
            className="flex min-h-12 items-center justify-center hover:bg-secondary"
          >
            <span className="sr-only">Semester {sem}</span>
            <Bubble
              fill={sem === selected ? "you" : "empty"}
              stroke={sem === selected}
              className="h-8 w-full max-w-12 text-base"
            >
              {sem}
            </Bubble>
          </Link>
        ))}
      </div>
    </Step>
  )
}

function BranchStep({
  sem,
  selected,
  newestStep,
}: {
  sem: number
  selected: Branch | null
  newestStep: string
}) {
  const branches = getBranches(sem)
  const grid = (
    <div className="grid grid-cols-2 sm:grid-cols-3">
      {branches.map((branch) => (
        // prefetch={false}: these links set the "last_pick" cookie, so
        // only load them when tapped (proxy.ts also skips prefetches).
        <ChoiceLink
          key={branch.slug}
          href={pickerHref(sem, branch)}
          selected={branch.slug === selected?.slug}
          prefetch={false}
        >
          {branch.label}
        </ChoiceLink>
      ))}
    </div>
  )

  if (selected) {
    return (
      <details
        // A new pick closes it again.
        key={selected.slug}
        className="group/branch border-2 border-primary"
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 hover:bg-secondary [&::-webkit-details-marker]:hidden">
          <span className="print-label">Branch</span>
          <span className="mr-auto font-bold">{selected.label}</span>
          <span className="text-sm font-semibold text-primary underline group-open/branch:hidden">
            Change
          </span>
        </summary>
        <div className="border-t border-border p-2">{grid}</div>
      </details>
    )
  }

  return (
    <Step id="branch-heading" title="Pick your branch">
      {newestStep === `branches-${sem}` && <PickerScroll step={newestStep} />}
      {grid}
      {branches.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No branches for this semester yet.
        </p>
      )}
    </Step>
  )
}

// Semesters 1–2: pick a cycle, then a stream (shown once a cycle is picked).
// Changing one keeps the other, e.g. CS + Physics → CS + Chemistry.
function FirstYearSteps({
  sem,
  branch,
  cycle,
  newestStep,
}: {
  sem: number
  branch: Branch | null
  cycle: Cycle | null
  newestStep: string
}) {
  const stream = branch ? (splitFirstYearBranch(branch)?.stream ?? null) : null
  return (
    <>
      <Step id="cycle-heading" title="Pick your cycle">
        {newestStep === `branches-${sem}` && <PickerScroll step={newestStep} />}
        <div className="grid grid-cols-2">
          {CYCLES.map((option) => (
            <ChoiceLink
              key={option.value}
              href={firstYearHref(sem, option.value, stream)}
              selected={option.value === cycle}
              prefetch={stream === null ? undefined : false}
            >
              {option.label}
            </ChoiceLink>
          ))}
        </div>
      </Step>

      {cycle !== null && (
        <Step id="stream-heading" title="Pick your stream">
          {newestStep === `streams-${sem}-${cycle}` && (
            <PickerScroll step={newestStep} />
          )}
          <div className="grid grid-cols-2">
            {STREAMS.map((option) => (
              <ChoiceLink
                key={option.value}
                href={firstYearHref(sem, cycle, option.value)}
                selected={option.value === stream}
                prefetch={false}
              >
                {option.label}
              </ChoiceLink>
            ))}
          </div>
        </Step>
      )}
    </>
  )
}

function SubjectStep({
  sem,
  branch,
  newestStep,
}: {
  sem: number
  branch: Branch
  newestStep: string
}) {
  const open = isSemesterOpen(sem)
  return (
    <Step
      id="subject-heading"
      title={`Subjects · Sem ${sem} ${branch.label}`}
      flush
    >
      {newestStep === `subjects-${sem}-${branch.slug}` && (
        <PickerScroll step={newestStep} />
      )}
      {open ? (
        <>
          <p className="border-b border-border px-3 py-2 text-sm text-pretty text-muted-foreground">
            Fill in what you know, or tap a subject for its cutoffs. Anonymous,{" "}
            {sessionLabel(getCurrentSession())}.
          </p>
          {/* `key`: another branch or semester starts a fresh table. */}
          <SubjectSheet
            key={`${sem}-${branch.slug}`}
            sem={sem}
            branch={branch.slug}
            subjects={getSubjects(sem, branch).map((s) => ({
              slug: s.slug,
              name: s.name,
              group: s.group
                ? { title: s.group.title, collapsed: s.group.collapsed }
                : null,
            }))}
            gradeEntryOpen={isGradeEntryOpen(sem)}
          />
        </>
      ) : (
        <>
          <p className="border-b border-border bg-muted px-3 py-2.5 text-sm text-muted-foreground">
            Marks for semester {sem} aren&apos;t open right now. You can still
            look around.
          </p>
          <SubjectList sem={sem} branch={branch} />
        </>
      )}
    </Step>
  )
}

// One step of the picker: a printed box with its question as the heading.
// `flush` drops the inner padding, for content that rules its own rows.
function Step({
  id,
  title,
  flush = false,
  children,
}: {
  id: string
  title: string
  flush?: boolean
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="border-2 border-primary">
      <h2
        id={id}
        className="border-b border-border px-3 py-2.5 font-label text-sm font-bold tracking-[0.08em] text-primary uppercase"
      >
        {title}
      </h2>
      <div className={flush ? undefined : "p-2"}>{children}</div>
    </section>
  )
}

// One option: a bubble and its label, as on an answer sheet. The chosen
// one is filled in and marked for screen readers (aria-current).
// scroll={false}: the page scrolls the new step into view itself
// (PickerScroll).
function ChoiceLink({
  href,
  selected,
  prefetch,
  children,
}: {
  href: string
  selected: boolean
  prefetch?: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={prefetch}
      aria-current={selected ? "true" : undefined}
      className={`flex min-h-12 items-center gap-3 px-2 hover:bg-secondary ${selected ? "font-bold" : "font-medium"}`}
    >
      <Bubble
        fill={selected ? "you" : "empty"}
        stroke={selected}
        className="h-5 w-8"
      />
      {children}
    </Link>
  )
}
