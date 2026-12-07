// The home page: a picker in three steps on one page.
//   1. Semester   →  /?sem=5
//   2. Branch     →  /?sem=5&branch=it
//   3. Subjects   (links to the existing /sem/5/it/<subject> pages)
// The URL is the only state, so back, refresh and sharing all work, and the
// page is rendered on the server: a shared link shows the subject list
// without waiting for JavaScript. Finished steps shrink to chips
// ("Sem 5 ✕") that take you back to change them.
//
// A plain "/" shows your last semester + branch, remembered in the
// "last_pick" cookie (set by proxy.ts). Chips and "Change" add ?change=1,
// which skips that, so you can always get back to the semester step.
import type { Metadata } from "next"
import { cookies } from "next/headers"
import Link from "next/link"

import { PickerScroll } from "@/components/picker-scroll"
import { SubjectList } from "@/components/subject-list"
import {
  LAST_PICK_COOKIE,
  branchRows,
  parsePickerParams,
  pickerHref,
  resolvePick,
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
  const { sem, branch, restored } = resolvePick(
    await props.searchParams,
    cookieStore.get(LAST_PICK_COOKIE)?.value
  )

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Cutoff Tracker</h1>
        <p className="text-sm text-muted-foreground">
          MIT Manipal · Anonymous marks, estimated grade cutoffs.
        </p>
      </header>

      {sem === null ? (
        <SemesterStep />
      ) : (
        <>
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

          {/* Finished steps as chips. Fixed height, so the page doesn't
              jump as chips come and go. */}
          <nav
            aria-label="Your choices"
            className="flex min-h-11 flex-wrap gap-2"
          >
            <Chip
              href={pickerHref(null, null, { change: true })}
              label={`Sem ${sem}`}
              changeLabel={`Change semester, currently ${sem}`}
            />
            {branch && (
              <Chip
                href={pickerHref(sem, null, { change: true })}
                label={branch.label}
                changeLabel={`Change branch, currently ${branch.label}`}
              />
            )}
          </nav>

          {branch === null ? (
            <BranchStep sem={sem} />
          ) : (
            <SubjectStep sem={sem} branch={branch} />
          )}
        </>
      )}
    </main>
  )
}

function SemesterStep() {
  return (
    <section aria-labelledby="semester-heading" className="flex flex-col gap-3">
      <PickerScroll step="semesters" />
      <h2 id="semester-heading" className="font-medium">
        Pick your semester
      </h2>
      <div className="grid grid-cols-4 gap-3">
        {SEMESTERS.map((sem) => (
          <ChoiceLink key={sem} href={pickerHref(sem)} className="text-2xl">
            <span className="sr-only">Semester </span>
            {sem}
          </ChoiceLink>
        ))}
      </div>
    </section>
  )
}

function BranchStep({ sem }: { sem: number }) {
  const rows = branchRows(sem)
  return (
    <section aria-labelledby="branch-heading" className="flex flex-col gap-3">
      <PickerScroll step={`branches-${sem}`} />
      <h2 id="branch-heading" className="font-medium">
        {sem <= 2 ? "Pick your stream and cycle" : "Pick your branch"}
      </h2>
      {rows.map((row) => (
        <div key={row.label ?? "all"} className="flex flex-col gap-2">
          {row.label && (
            <h3 className="text-sm text-muted-foreground">{row.label}</h3>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {row.branches.map(({ branch, buttonLabel }) => (
              // prefetch={false}: these links set the "last_pick" cookie, so
              // only load them when tapped (proxy.ts also skips prefetches).
              <ChoiceLink
                key={branch.slug}
                href={pickerHref(sem, branch)}
                prefetch={false}
              >
                {buttonLabel}
              </ChoiceLink>
            ))}
          </div>
        </div>
      ))}
      {getBranches(sem).length === 0 && (
        <p className="text-sm text-muted-foreground">
          No branches for this semester yet.
        </p>
      )}
    </section>
  )
}

function SubjectStep({ sem, branch }: { sem: number; branch: Branch }) {
  return (
    <section aria-labelledby="subject-heading" className="flex flex-col gap-3">
      <PickerScroll step={`subjects-${sem}-${branch.slug}`} />
      <h2 id="subject-heading" className="font-medium">
        Pick a subject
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

// A big tap target for a semester or branch choice. scroll={false}: the
// page scrolls the new step into view itself (PickerScroll).
function ChoiceLink({
  href,
  prefetch,
  className = "",
  children,
}: {
  href: string
  prefetch?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={prefetch}
      className={`flex min-h-14 items-center justify-center rounded-xl border bg-card px-3 py-2 text-center font-medium transition-colors hover:bg-muted ${className}`}
    >
      {children}
    </Link>
  )
}

// A finished step, e.g. "Sem 5 ✕". Tapping it goes back to that step.
function Chip({
  href,
  label,
  changeLabel,
}: {
  href: string
  label: string
  changeLabel: string
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={changeLabel}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted"
    >
      {label}
      <span aria-hidden className="text-muted-foreground">
        ✕
      </span>
    </Link>
  )
}
