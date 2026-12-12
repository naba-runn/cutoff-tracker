"use client"

// Every subject in one table: a row each with the total (and the grade, after
// results), and one Save button. This is the subject step of the home page
// (app/page.tsx) for semesters that take marks. Tapping a subject's name
// opens its cutoffs.
//
// Electives: a flexible core is one choice, so it gets its own row with a
// dropdown. Program electives and minors are several, added one at a time.
// Every elective row says which slot it is.
//
// Each changed row is sent to POST /api/submit on its own, one after the
// other, exactly as the single-subject form would (the same checks, and a
// fresh bot-check token each time). What to send for a row is decided by
// planRow (lib/sheet.ts). Rows this browser saved before start filled in.

import { Check, ChevronRight, X } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { OptionPicker } from "@/components/option-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useTurnstile } from "@/components/use-turnstile"
import { getBrowserId } from "@/lib/browser-id"
import { fetchWithRetry } from "@/lib/fetch-retry"
import { GRADES, type Grade, takesGrade } from "@/lib/grade-check"
import {
  loadSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"
import { planRow, sheetTotal, slotLabel } from "@/lib/sheet"

type SheetSubject = {
  slug: string
  name: string
  // The elective group, e.g. { title: "Flexible Core 1: pick yours",
  // collapsed: false }; null for core subjects. `collapsed` marks the long
  // lists (program electives and minors) that a student takes several from.
  group: { title: string; collapsed: boolean } | null
}

// One line of the table: a subject, or an empty slot still to be chosen.
type Line = {
  subject: SheetSubject | null
  slot: string | null // e.g. "Flexible Core 1", null for core subjects
  choices: SheetSubject[] | null // a one-choice slot's options
}

type Row = { total: string; grade: Grade | null }

type RowStatus =
  { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string }

const EMPTY_ROW: Row = { total: "", grade: null }

// Subject name, total, grade (no grade column before results).
const WITH_GRADE = "grid grid-cols-[1fr_4rem_4.25rem] items-center gap-2"
const NO_GRADE = "grid grid-cols-[1fr_4rem] items-center gap-2"

export function SubjectSheet({
  sem,
  branch,
  subjects,
  gradeEntryOpen,
}: {
  sem: number
  branch: string
  subjects: SheetSubject[]
  gradeEntryOpen: boolean
}) {
  const [saved, setSaved] = useState<Record<string, SavedSubmission>>({})
  const [rows, setRows] = useState<Record<string, Row>>({})
  const [picked, setPicked] = useState<string[]>([]) // electives added
  const [status, setStatus] = useState<Record<string, RowStatus>>({})
  const [summary, setSummary] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Inputs stay disabled until saved entries are read, so reading them can't
  // overwrite something just typed.
  const [loaded, setLoaded] = useState(false)
  const turnstile = useTurnstile()

  useEffect(() => {
    const stored: Record<string, SavedSubmission> = {}
    const filled: Record<string, Row> = {}
    for (const { slug } of subjects) {
      const entry = loadSubmission(sem, branch, slug)
      if (!entry) continue
      stored[slug] = entry
      filled[slug] = {
        total: sheetTotal(entry),
        grade: entry.finalGrade ?? null,
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setSaved(stored)
    setRows(filled)
    setPicked(
      subjects.filter((s) => s.group && stored[s.slug]).map((s) => s.slug)
    )
    setLoaded(true)
  }, [sem, branch, subjects])

  // Core subjects, then one-choice slots, then added electives.
  const core = subjects.filter((s) => s.group === null)
  const slotTitles = [
    ...new Set(
      subjects.flatMap((s) =>
        s.group && !s.group.collapsed ? [s.group.title] : []
      )
    ),
  ]
  const added = picked.flatMap(
    (slug) => subjects.find((s) => s.slug === slug) ?? []
  )
  const lines: Line[] = [
    ...core.map((subject) => ({ subject, slot: null, choices: null })),
    ...slotTitles.flatMap((title) => {
      const choices = subjects.filter((s) => s.group?.title === title)
      const chosen = added.filter((s) => s.group?.title === title)
      return (chosen.length > 0 ? chosen : [null]).map((subject) => ({
        subject,
        slot: slotLabel(title),
        choices,
      }))
    }),
    ...added
      .filter((s) => s.group?.collapsed)
      .map((subject) => ({
        subject,
        slot: slotLabel(subject.group!.title),
        choices: null,
      })),
  ]
  const shown = lines.flatMap((line) => line.subject ?? [])

  // What "Add an elective" offers, under each group's heading.
  const addable = subjects.filter(
    (s) => s.group?.collapsed && !picked.includes(s.slug)
  )
  const addGroups = [...new Set(addable.map((s) => s.group!.title))].map(
    (title) => ({
      label: slotLabel(title),
      options: addable
        .filter((s) => s.group!.title === title)
        .map((s) => ({ value: s.slug, label: s.name })),
    })
  )

  const showGrades = gradeEntryOpen && subjects.some((s) => takesGrade(s.name))
  const columns = showGrades ? WITH_GRADE : NO_GRADE

  const plans = shown.map((subject) => ({
    subject,
    plan: planRow({
      ...(rows[subject.slug] ?? EMPTY_ROW),
      saved: saved[subject.slug] ?? null,
      askGrade: gradeEntryOpen && takesGrade(subject.name),
    }),
  }))
  const toSave = plans.filter(
    (p) => p.plan.kind === "marks" || p.plan.kind === "grade"
  ).length

  function change(slug: string, part: Partial<Row>) {
    setRows((r) => ({ ...r, [slug]: { ...(r[slug] ?? EMPTY_ROW), ...part } }))
    setStatus((s) => {
      const rest = { ...s }
      delete rest[slug]
      return rest
    })
    setSummary(null)
  }

  // Picks (or changes) a one-choice slot. Marks typed against a subject
  // picked by mistake move to the new one, unless they were already saved.
  function choose(previous: string | null, slug: string) {
    setPicked((p) => [...p.filter((x) => x !== previous), slug])
    if (previous !== null && !saved[previous] && rows[previous]) {
      change(slug, rows[previous])
    }
    setSummary(null)
  }

  function remove(slug: string) {
    setPicked((p) => p.filter((x) => x !== slug))
    setSummary(null)
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setSummary(null)

    let done = 0
    let failed = 0
    const mark = (slug: string, next: RowStatus) => {
      setStatus((s) => ({ ...s, [slug]: next }))
      if (next.kind === "saved") done++
      if (next.kind === "error") failed++
    }

    for (const { subject, plan } of plans) {
      const { slug } = subject
      if (plan.kind === "skip") continue
      if (plan.kind === "error") {
        mark(slug, { kind: "error", message: plan.message })
        continue
      }
      mark(slug, { kind: "saving" })

      let token: string | null = null
      if (plan.kind === "marks") {
        token = await turnstile.getToken()
        if (token === null) {
          mark(slug, { kind: "error", message: turnstile.missingMessage })
          continue
        }
      }

      try {
        const response = await fetchWithRetry("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sem,
            branch,
            subject: slug,
            browserId: getBrowserId(),
            ...(plan.kind === "marks"
              ? { mode: "total", total: plan.total, turnstileToken: token }
              : {}),
            ...(plan.grade !== null && { finalGrade: plan.grade }),
          }),
        })
        const data = await response.json().catch(() => null)
        if (!response.ok || data === null) {
          mark(slug, {
            kind: "error",
            message: data?.error ?? "Something went wrong. Please try again.",
          })
          continue
        }

        const before = saved[slug]
        const entry: SavedSubmission =
          plan.kind === "grade"
            ? { ...before, finalGrade: plan.grade }
            : {
                mode: "total",
                marks: { internal: "", midsem: "", endsem: "" },
                total: rows[slug].total,
                savedTotal: data.total,
                percentile: data.percentile,
                finalGrade: plan.grade ?? before?.finalGrade,
              }
        saveSubmission(sem, branch, slug, entry)
        setSaved((s) => ({ ...s, [slug]: entry }))
        mark(slug, { kind: "saved" })
      } catch (error) {
        console.error("Saving a subject failed:", error)
        mark(slug, {
          kind: "error",
          message: "Couldn't send this one. Check your connection.",
        })
      } finally {
        if (plan.kind === "marks") turnstile.renewToken()
      }
    }

    setBusy(false)
    if (done === 0 && failed === 0) {
      setSummary("Nothing new to save.")
    } else {
      setSummary(
        `Saved ${done}.` + (failed > 0 ? ` ${failed} to fix above.` : "")
      )
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col">
      {turnstile.widget}

      <div>
        <div
          aria-hidden="true"
          className={`${columns} border-b-2 border-primary px-3 py-1.5`}
        >
          <span className="print-label">Subject</span>
          <span className="print-label">/ 100</span>
          {showGrades && <span className="print-label">Grade</span>}
        </div>
        <ul className="divide-y divide-border border-b border-border">
          {lines.map(({ subject, slot, choices }) => {
            const slug = subject?.slug ?? null
            const name = subject?.name ?? slot!
            const row = (slug && rows[slug]) || EMPTY_ROW
            const state = slug ? status[slug] : undefined
            const off = !loaded || busy || subject === null
            const link = slug && `/sem/${sem}/${branch}/${slug}`
            return (
              <li key={slug ?? slot} className="px-3 py-2">
                {slot && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="print-label">{slot}</span>
                    {choices && link ? (
                      <Link
                        href={link}
                        className="inline-flex min-h-8 items-center text-sm font-semibold text-primary underline"
                      >
                        See cutoffs
                      </Link>
                    ) : (
                      !choices &&
                      slug &&
                      !saved[slug] && (
                        <button
                          type="button"
                          aria-label={`Remove ${name}`}
                          className="grid size-8 cursor-pointer place-items-center text-muted-foreground hover:bg-secondary"
                          disabled={busy}
                          onClick={() => remove(slug)}
                        >
                          <X aria-hidden="true" className="size-4" />
                        </button>
                      )
                    )}
                  </div>
                )}
                <div className={columns}>
                  {choices ? (
                    <OptionPicker
                      ariaLabel={`${slot}: your subject`}
                      placeholder="Choose subject"
                      value={slug}
                      disabled={!loaded || busy}
                      groups={[
                        {
                          options: choices.map((c) => ({
                            value: c.slug,
                            label: c.name,
                          })),
                        },
                      ]}
                      onChange={(next) => choose(slug, next)}
                    />
                  ) : (
                    <Link
                      href={link!}
                      className="flex min-h-11 items-center gap-0.5 text-sm leading-snug font-semibold hover:underline"
                    >
                      <span>
                        {/* The arrow stays with the last word, so it never
                            wraps onto a line of its own. */}
                        {name.slice(0, name.lastIndexOf(" ") + 1)}
                        <span className="whitespace-nowrap">
                          {name.slice(name.lastIndexOf(" ") + 1)}
                          <ChevronRight
                            aria-hidden="true"
                            className="inline size-4 align-[-0.2em] text-primary"
                          />
                        </span>
                      </span>
                    </Link>
                  )}
                  <Input
                    aria-label={`${name}: total out of 100`}
                    aria-invalid={state?.kind === "error"}
                    inputMode="decimal"
                    autoComplete="off"
                    className="h-11 px-2 text-center"
                    value={row.total}
                    disabled={off}
                    onChange={(e) => change(slug!, { total: e.target.value })}
                  />
                  {showGrades &&
                    (takesGrade(name) ? (
                      <OptionPicker
                        ariaLabel={`${name}: grade you got`}
                        placeholder="–"
                        value={row.grade}
                        disabled={off}
                        className="text-base font-bold"
                        groups={[
                          {
                            options: GRADES.map((g) => ({
                              value: g,
                              label: g,
                            })),
                          },
                        ]}
                        onChange={(grade) =>
                          change(slug!, { grade: grade as Grade })
                        }
                      />
                    ) : (
                      // Labs have fixed cutoffs, so no grade to pick.
                      <span className="text-center text-sm text-muted-foreground">
                        lab
                      </span>
                    ))}
                </div>
                {state && (
                  <p
                    role={state.kind === "error" ? "alert" : "status"}
                    className={`mt-1 text-sm ${state.kind === "error" ? "text-destructive" : "font-semibold text-primary"}`}
                  >
                    {state.kind === "saving" && "Saving…"}
                    {state.kind === "saved" && (
                      <>
                        <Check
                          aria-hidden="true"
                          className="mr-1 inline size-4 align-[-0.125em]"
                        />
                        Saved
                      </>
                    )}
                    {state.kind === "error" && state.message}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        {addGroups.length > 0 && (
          <div className="border-b border-border px-3 py-2">
            <OptionPicker
              ariaLabel="Add a program elective or minor"
              placeholder="+ Add program elective / minor"
              value={null}
              disabled={!loaded || busy}
              groups={addGroups}
              onChange={(slug) => setPicked((p) => [...p, slug])}
              className="border-primary text-primary"
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 p-3">
        <Button
          type="submit"
          className="h-12 w-full text-base"
          disabled={!loaded || busy}
        >
          {busy
            ? "Saving…"
            : toSave === 0
              ? "Save"
              : `Save ${toSave} ${toSave === 1 ? "subject" : "subjects"}`}
        </Button>
        {summary && (
          <p role="status" className="text-center text-sm font-semibold">
            {summary}
          </p>
        )}
        {turnstile.problem && (
          <p role="alert" className="text-center text-sm text-destructive">
            {turnstile.problem}
          </p>
        )}
      </div>
    </form>
  )
}
