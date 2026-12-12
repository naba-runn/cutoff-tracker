"use client"

// Every subject on one page: a row each with the total (and the grade, after
// results), and one Save button.
//
// Each changed row is sent to POST /api/submit on its own, one after the
// other, exactly as the single-subject form would (the same checks, and a
// fresh bot-check token each time). What to send for a row is decided by
// planRow (lib/sheet.ts). Rows this browser saved before start filled in.

import { Check, ChevronDown } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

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
import { planRow, sheetTotal } from "@/lib/sheet"

type SheetSubject = {
  slug: string
  name: string
  group: string | null // e.g. "Flexible Core 1", null for core subjects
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

  const core = subjects.filter((s) => s.group === null)
  const electives = picked.flatMap(
    (slug) => subjects.find((s) => s.slug === slug) ?? []
  )
  const shown = [...core, ...electives]
  const others = subjects.filter((s) => s.group && !picked.includes(s.slug))
  const groups = [...new Set(others.map((s) => s.group!))]
  const showGrades = gradeEntryOpen && shown.some((s) => takesGrade(s.name))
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
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      {turnstile.widget}

      <div className="border-2 border-primary">
        <div
          aria-hidden="true"
          className={`${columns} border-b-2 border-primary px-3 py-1.5`}
        >
          <span className="print-label">Subject</span>
          <span className="print-label">/ 100</span>
          {showGrades && <span className="print-label">Grade</span>}
        </div>
        <ul className="divide-y divide-border">
          {shown.map(({ slug, name }) => {
            const row = rows[slug] ?? EMPTY_ROW
            const state = status[slug]
            return (
              <li key={slug} className="px-3 py-2">
                <div className={columns}>
                  <Link
                    href={`/sem/${sem}/${branch}/${slug}`}
                    className="text-sm leading-snug font-semibold underline-offset-2 hover:underline"
                  >
                    {name}
                  </Link>
                  <Input
                    aria-label={`${name}: total out of 100`}
                    aria-invalid={state?.kind === "error"}
                    inputMode="decimal"
                    autoComplete="off"
                    className="h-11 px-2 text-center"
                    value={row.total}
                    disabled={!loaded || busy}
                    onChange={(e) => change(slug, { total: e.target.value })}
                  />
                  {showGrades &&
                    (takesGrade(name) ? (
                      <select
                        aria-label={`${name}: grade you got`}
                        className="h-11 w-full border-2 border-input bg-background px-1 text-base font-bold disabled:opacity-50"
                        value={row.grade ?? ""}
                        disabled={!loaded || busy}
                        onChange={(e) =>
                          change(slug, {
                            grade: (e.target.value || null) as Grade | null,
                          })
                        }
                      >
                        <option value="">–</option>
                        {GRADES.map((grade) => (
                          <option key={grade} value={grade}>
                            {grade}
                          </option>
                        ))}
                      </select>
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
        {others.length > 0 && (
          <label className="relative flex items-center border-t border-border">
            <span className="sr-only">Add an elective</span>
            <select
              className="h-12 w-full appearance-none bg-transparent px-3 text-sm font-semibold text-primary"
              value=""
              disabled={!loaded || busy}
              onChange={(e) => setPicked([...picked, e.target.value])}
            >
              <option value="">+ Add an elective</option>
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {others
                    .filter((s) => s.group === group)
                    .map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 size-4 text-primary"
            />
          </label>
        )}
      </div>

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
    </form>
  )
}
