// The home page: a picker on one page, every step staying open.
//   1. Semester   →  /?sem=5
//   2. Branch     →  /?sem=5&branch=it
//      (semesters 1–2: cycle → /?sem=1&cycle=phy, then stream →
//       /?sem=1&branch=cs-phy)
//   3. Subjects   (links to the existing /sem/5/it/<subject> pages)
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
import { SiteMark } from "@/components/site-wordmark"
import { SubjectList } from "@/components/subject-list"
import {
  CYCLES,
  type Cycle,
  LAST_PICK_COOKIE,
  STREAMS,
  firstYearHref,
  isFirstYear,
  parsePickerParams,
  pickerHref,
  resolvePick,
  splitFirstYearBranch,
} from "@/lib/picker"
import { isSemesterOpen } from "@/lib/session"
import { type Branch, SEMESTERS, getBranches } from "@/lib/subjects"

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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <SiteMark className="size-6" />
          Cutoff Tracker
        </h1>
        <p className="text-sm text-muted-foreground">
          MIT Manipal · Anonymous marks, estimated grade cutoffs.
        </p>
      </header>

      {restored && (
        <p className="text-sm text-muted-foreground">
          Showing your last pick ·{" "}
          <Link
            href={pickerHref(null, null, { change: true })}
            className="font-medium text-foreground underline underline-offset-4"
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
    <section aria-labelledby="semester-heading" className="flex flex-col gap-3">
      {newestStep === "semesters" && <PickerScroll step={newestStep} />}
      <h2 id="semester-heading" className="font-medium">
        Pick your semester
      </h2>
      <div className="grid grid-cols-4 gap-3">
        {SEMESTERS.map((sem) => (
          <ChoiceLink
            key={sem}
            href={pickerHref(sem)}
            selected={sem === selected}
            className="text-2xl"
          >
            <span className="sr-only">Semester </span>
            {sem}
          </ChoiceLink>
        ))}
      </div>
    </section>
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
  return (
    <section aria-labelledby="branch-heading" className="flex flex-col gap-3">
      {newestStep === `branches-${sem}` && <PickerScroll step={newestStep} />}
      <h2 id="branch-heading" className="font-medium">
        Pick your branch
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
      {branches.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No branches for this semester yet.
        </p>
      )}
    </section>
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
      <section aria-labelledby="cycle-heading" className="flex flex-col gap-3">
        {newestStep === `branches-${sem}` && <PickerScroll step={newestStep} />}
        <h2 id="cycle-heading" className="font-medium">
          Pick your cycle
        </h2>
        <div className="grid grid-cols-2 gap-3">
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
      </section>

      {cycle !== null && (
        <section
          aria-labelledby="stream-heading"
          className="flex flex-col gap-3"
        >
          {newestStep === `streams-${sem}-${cycle}` && (
            <PickerScroll step={newestStep} />
          )}
          <h2 id="stream-heading" className="font-medium">
            Pick your stream
          </h2>
          <div className="grid grid-cols-2 gap-3">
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
        </section>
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
  return (
    <section aria-labelledby="subject-heading" className="flex flex-col gap-3">
      {newestStep === `subjects-${sem}-${branch.slug}` && (
        <PickerScroll step={newestStep} />
      )}
      <h2 id="subject-heading" className="font-medium">
        Subjects · Sem {sem} {branch.label}
      </h2>
      {!isSemesterOpen(sem) && (
        <p className="rounded-xl border p-3 text-sm text-muted-foreground">
          Marks for semester {sem} aren&apos;t open right now. You can still
          look around.
        </p>
      )}
      <SubjectList sem={sem} branch={branch} />
    </section>
  )
}

// A big tap target for one choice. The chosen one is filled in and marked
// for screen readers (aria-current). scroll={false}: the page scrolls the
// new step into view itself (PickerScroll).
function ChoiceLink({
  href,
  selected,
  prefetch,
  className = "",
  children,
}: {
  href: string
  selected: boolean
  prefetch?: boolean
  className?: string
  children: React.ReactNode
}) {
  const look = selected
    ? "border-primary bg-primary text-primary-foreground"
    : "bg-card hover:bg-muted"
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={prefetch}
      aria-current={selected ? "true" : undefined}
      className={`flex min-h-14 items-center justify-center rounded-xl border px-3 py-2 text-center font-medium transition-colors ${look} ${className}`}
    >
      {children}
    </Link>
  )
}
