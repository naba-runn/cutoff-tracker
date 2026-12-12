// The home page: a picker on one page, every step staying open.
//   1. Semester   →  /?sem=5
//   2. Branch     →  /?sem=5&branch=it
//      (semesters 1–2: cycle → /?sem=1&cycle=phy, then stream →
//       /?sem=1&branch=cs-phy)
//   3. Subjects   (a table to enter every total and grade; each name links
//                  to its /sem/5/it/<subject> page. A plain list instead for
//                  a semester that isn't taking marks.)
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
import { isLabSubject } from "@/lib/marks"
import { isGradeEntryOpen, isSemesterOpen } from "@/lib/session"
import {
  type Branch,
  SEMESTERS,
  getBranches,
  getSlots,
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
    <main className="flex flex-1 flex-col gap-3 py-4 sm:py-6">
      <div className="flex flex-col gap-2">
        <SheetHeader isHome />
        {branch === null && (
          <p className="text-sm text-muted-foreground">
            MIT Manipal · Anonymous marks, estimated grade cutoffs.
          </p>
        )}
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
  const semesters = pickerSemesters(
    SEMESTERS,
    (sem) => isSemesterOpen(sem) || isGradeEntryOpen(sem)
  )
  return (
    <section
      aria-labelledby="semester-heading"
      className="flex items-center gap-2 border-2 border-primary px-3"
    >
      {newestStep === "semesters" && <PickerScroll step={newestStep} />}
      <h2 id="semester-heading" className="print-label">
        Semester
      </h2>
      {/* One row of numbered bubbles, like the digit rows on an answer
          sheet. The chosen one is filled in. */}
      <div className="flex flex-1 justify-end">
        {semesters.map((sem) => (
          <Link
            key={sem}
            href={pickerHref(sem)}
            scroll={false}
            aria-current={sem === selected ? "true" : undefined}
            aria-label={`Semester ${sem}`}
            className="flex min-h-12 w-14 items-center justify-center hover:bg-secondary"
          >
            <Bubble
              fill={sem === selected ? "you" : "empty"}
              stroke={sem === selected}
              className="h-7 w-10 text-base"
            >
              {sem}
            </Bubble>
          </Link>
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
  const grid = (
    <div className="grid grid-cols-3">
      {branches.map((branch) => (
        // prefetch={false}: these links set the "last_pick" cookie, so
        // only load them when tapped (proxy.ts also skips prefetches).
        <ChoiceLink
          key={branch.slug}
          href={pickerHref(sem, branch)}
          selected={branch.slug === selected?.slug}
          prefetch={false}
          compact
        >
          {branch.label}
        </ChoiceLink>
      ))}
    </div>
  )

  if (selected) {
    return (
      <Folded key={selected.slug} label="Branch" value={selected.label}>
        {grid}
      </Folded>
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
  const steps = (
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

  if (branch === null) return steps
  return (
    <Folded key={branch.slug} label="Branch" value={branch.label}>
      <div className="flex flex-col gap-2">{steps}</div>
    </Folded>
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
    <Step
      id="subject-heading"
      title={`Subjects · Sem ${sem} ${branch.label}`}
      flush
    >
      {newestStep === `subjects-${sem}-${branch.slug}` && (
        <PickerScroll step={newestStep} />
      )}
      {isSemesterOpen(sem) ? (
        <Sheet sem={sem} branch={branch} />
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

// The marks table (theory subjects), with links to the lab pages under it.
function Sheet({ sem, branch }: { sem: number; branch: Branch }) {
  const all = getSubjects(sem, branch)
  const theory = all.filter((s) => !isLabSubject(s.name))
  const labs = all.filter((s) => isLabSubject(s.name))
  return (
    <>
      {/* `key`: another semester or branch starts a fresh table. */}
      <SubjectSheet
        key={`${sem}-${branch.slug}`}
        sem={sem}
        branch={branch.slug}
        subjects={theory.map((s) => ({
          slug: s.slug,
          name: s.name,
          group: s.group?.title.split(":")[0],
        }))}
        core={theory.filter((s) => !s.group).map((s) => s.slug)}
        slots={getSlots(sem, branch)}
        askGrade={isGradeEntryOpen(sem)}
      />
      {labs.length > 0 && (
        <div className="border-t border-border px-3 py-1">
          <p className="print-label pt-1">Lab cutoffs</p>
          <ul>
            {labs.map((lab) => (
              <li key={lab.slug}>
                <Link
                  href={`/sem/${sem}/${branch.slug}/${lab.slug}`}
                  className="flex min-h-11 items-center text-sm font-semibold text-primary underline"
                >
                  {lab.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

// A step that's been answered: one line, opening to change it.
function Folded({
  label,
  value,
  children,
}: {
  label: string
  value: string
  children: React.ReactNode
}) {
  return (
    <details className="group/folded border-2 border-primary">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span className="print-label">{label}</span>
        <span className="mr-auto font-bold">{value}</span>
        <span className="text-sm font-semibold text-primary underline group-open/folded:hidden">
          Change
        </span>
      </summary>
      <div className="border-t border-border p-2">{children}</div>
    </details>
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
  compact = false, // smaller, for a long list like the branches
  children,
}: {
  href: string
  selected: boolean
  prefetch?: boolean
  compact?: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={prefetch}
      aria-current={selected ? "true" : undefined}
      className={`flex items-center hover:bg-secondary ${compact ? "min-h-11 gap-1.5 px-1 text-[0.9375rem]" : "min-h-12 gap-3 px-2"} ${selected ? "font-bold" : "font-medium"}`}
    >
      <Bubble
        fill={selected ? "you" : "empty"}
        stroke={selected}
        className={compact ? "h-3.5 w-5 shrink-0" : "h-5 w-8"}
      />
      {children}
    </Link>
  )
}
