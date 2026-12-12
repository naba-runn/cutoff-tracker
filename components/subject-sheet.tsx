"use client"

// Every theory subject on one screen: a row each with the total and the
// grade, and one Save button. This is the subject step of the home page
// (app/page.tsx) for semesters that take marks. Tapping a subject's name
// opens its cutoffs. Labs aren't listed: their cutoffs are fixed.
//
// An elective slot (e.g. "Program Elective III") is a row like any other,
// except that its name is picked from a list first.
//
// Each changed row is sent to POST /api/submit on its own, one after the
// other, exactly as the single-subject form would (the same checks, and a
// fresh bot-check token each time). What to send for a row is decided by
// planRow (lib/sheet.ts).
//
// Changing a slot whose marks are already saved moves them: after the new
// subject saves, the old entry is removed (DELETE /api/submit).
//
// What's typed is kept in this browser as a draft, so opening a subject's
// cutoffs and coming back loses nothing.

import { Check, ChevronDown, ChevronRight } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { GradeBubbles } from "@/components/grade-bubbles"
import { Bubble } from "@/components/omr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useTurnstile } from "@/components/use-turnstile"
import { getBrowserId } from "@/lib/browser-id"
import { fetchWithRetry } from "@/lib/fetch-retry"
import type { Grade } from "@/lib/grade-check"
import {
  loadSubmission,
  removeSubmission,
  saveSubmission,
  type SavedSubmission,
} from "@/lib/saved-submission"
import { getCurrentSession } from "@/lib/session"
import { fillSlots, planRow, replacedSubject, sheetTotal } from "@/lib/sheet"

export type SheetSubject = {
  slug: string
  name: string
  group?: string // the heading in an elective list, e.g. "Fintech minor"
}

export type SheetSlot = { name: string; options: string[] }

// A row is a core subject (id = its slug) or an elective slot (id = its name).
type Entry = { total: string; grade: Grade | null }

type RowStatus =
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; field: "subject" | "total" | "grade"; message: string }

// What's kept between visits to this page.
type Draft = {
  entries: Record<string, Entry>
  chosen: Record<string, string> // slot name → subject slug
  // slot name → subject whose saved entry is removed at the next save
  replaces?: Record<string, string>
}

const EMPTY: Entry = { total: "", grade: null }

// Subject, total, grade.
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_4rem_3.5rem] items-center gap-2"
const NO_GRADE = "grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-2"

function loadDraft(key: string): Draft {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as Draft
  } catch {
    // Storage blocked or the draft is corrupted: start empty.
  }
  return { entries: {}, chosen: {} }
}

export function SubjectSheet({
  sem,
  branch,
  subjects,
  core,
  slots,
  askGrade,
}: {
  sem: number
  branch: string
  subjects: SheetSubject[] // every theory subject, elective options included
  core: string[] // slugs of the core ones, in list order
  slots: SheetSlot[]
  askGrade: boolean // results are out for this semester
}) {
  const [saved, setSaved] = useState<Record<string, SavedSubmission>>({})
  const [draft, setDraft] = useState<Draft>({ entries: {}, chosen: {} })
  const [status, setStatus] = useState<Record<string, RowStatus>>({})
  const [summary, setSummary] = useState<string | null>(null)
  // The one row that has its grade bubbles or subject list open.
  const [open, setOpen] = useState<{
    id: string
    panel: "grade" | "subject"
  } | null>(null)
  const [busy, setBusy] = useState(false)
  // Inputs stay disabled until this browser's entries are read, so reading
  // them can't overwrite something just typed.
  const [loaded, setLoaded] = useState(false)
  const turnstile = useTurnstile()

  const draftKey = `cutoff-draft:${getCurrentSession()}:${sem}:${branch}`
  const bySlug = new Map(subjects.map((s) => [s.slug, s]))

  useEffect(() => {
    const stored: Record<string, SavedSubmission> = {}
    for (const { slug } of subjects) {
      const entry = loadSubmission(sem, branch, slug)
      if (entry) stored[slug] = entry
    }
    const kept = loadDraft(draftKey)
    const leaving = Object.values(kept.replaces ?? {})
    const chosen = fillSlots(
      slots,
      kept.chosen,
      Object.keys(stored).filter(
        (slug) => !core.includes(slug) && !leaving.includes(slug)
      )
    )
    // Saved entries first, then anything typed since on top.
    const entries: Record<string, Entry> = {}
    const rows = [
      ...core.map((slug) => [slug, slug]),
      ...Object.entries(chosen),
    ]
    for (const [id, slug] of rows) {
      const entry = stored[slug]
      if (!entry) continue
      entries[id] = {
        total: sheetTotal(entry),
        grade: entry.finalGrade ?? null,
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
    setSaved(stored)
    setDraft({
      entries: { ...entries, ...kept.entries },
      chosen,
      replaces: kept.replaces,
    })
    setLoaded(true)
    // Read once: the page keys this component by semester and branch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft))
    } catch {
      // Not being able to keep a draft isn't worth bothering the student.
    }
  }, [draft, draftKey, loaded])

  const rows = [
    ...core.map((slug) => ({ id: slug, slug, slot: null })),
    ...slots.map((slot) => ({
      id: slot.name,
      slug: draft.chosen[slot.name] ?? null,
      slot,
    })),
  ]

  const plans = rows.map(({ id, slug }) => {
    const entry = draft.entries[id] ?? EMPTY
    if (slug === null) {
      const typed = entry.total.trim() !== "" || entry.grade !== null
      return {
        id,
        slug,
        entry,
        plan: typed
          ? ({
              kind: "error",
              field: "subject",
              message: "Choose your subject first.",
            } as const)
          : ({ kind: "skip" } as const),
      }
    }
    const plan = planRow({ ...entry, saved: saved[slug] ?? null, askGrade })
    return { id, slug, entry, plan }
  })
  // A row also has something to save if an old entry is waiting to go.
  const toSave = plans.filter(
    (p) => p.plan.kind !== "skip" || draft.replaces?.[p.id] !== undefined
  ).length

  function clearStatus(id: string) {
    setStatus((s) => {
      const rest = { ...s }
      delete rest[id]
      return rest
    })
    setSummary(null)
  }

  function change(id: string, part: Partial<Entry>) {
    setDraft((d) => ({
      ...d,
      entries: {
        ...d.entries,
        [id]: { ...(d.entries[id] ?? EMPTY), ...part },
      },
    }))
    clearStatus(id)
  }

  // Puts a subject in a slot. If this browser saved that subject before, the
  // row shows what was saved; otherwise what's already typed stays.
  function choose(id: string, slug: string) {
    const entry = saved[slug]
    const replaced = replacedSubject(
      draft.replaces?.[id],
      draft.chosen[id] ?? null,
      slug,
      (s) => saved[s] !== undefined
    )
    const replaces = { ...draft.replaces }
    if (replaced) replaces[id] = replaced
    else delete replaces[id]
    setDraft((d) => ({
      replaces,
      chosen: { ...d.chosen, [id]: slug },
      entries: entry
        ? {
            ...d.entries,
            [id]: {
              total: sheetTotal(entry),
              grade: entry.finalGrade ?? null,
            },
          }
        : d.entries,
    }))
    clearStatus(id)
    setOpen(null)
  }

  function toggle(id: string, panel: "grade" | "subject") {
    setOpen((o) => (o?.id === id && o.panel === panel ? null : { id, panel }))
  }

  // Removes the entry a slot was switched away from. Only called once the
  // row's new subject is saved, so marks are never lost.
  async function removeOld(id: string, old: string): Promise<boolean> {
    try {
      const response = await fetchWithRetry("/api/submit", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sem,
          branch,
          subject: old,
          browserId: getBrowserId(),
        }),
      })
      if (!response.ok) return false
    } catch (error) {
      console.error("Removing the old entry failed:", error)
      return false
    }
    removeSubmission(sem, branch, old)
    setSaved((s) => {
      const rest = { ...s }
      delete rest[old]
      return rest
    })
    setDraft((d) => {
      const replaces = { ...d.replaces }
      delete replaces[id]
      return { ...d, replaces }
    })
    return true
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setSummary(null)
    setOpen(null)

    let done = 0
    let failed = 0
    const mark = (id: string, next: RowStatus) => {
      setStatus((s) => ({ ...s, [id]: next }))
      if (next.kind === "saved") done++
      if (next.kind === "error") failed++
    }

    // Marks the row saved, after removing the entry it replaces (if any).
    const finish = async (id: string) => {
      const old = draft.replaces?.[id]
      if (old !== undefined && !(await removeOld(id, old))) {
        mark(id, {
          kind: "error",
          field: "total",
          message: `Saved, but your old entry under ${bySlug.get(old)?.name ?? "the other subject"} is still counted. Tap Save to try again.`,
        })
        return
      }
      mark(id, { kind: "saved" })
    }

    for (const { id, slug, entry, plan } of plans) {
      if (plan.kind === "skip") {
        // Nothing new to send, but an old entry may still need removing.
        const complete = slug !== null && saved[slug] !== undefined
        if (complete && draft.replaces?.[id] !== undefined) await finish(id)
        continue
      }
      if (plan.kind === "error") {
        mark(id, plan)
        continue
      }
      if (slug === null) continue
      mark(id, { kind: "saving" })

      let token: string | null = null
      if (plan.kind === "marks") {
        token = await turnstile.getToken()
        if (token === null) {
          mark(id, {
            kind: "error",
            field: "total",
            message: turnstile.missingMessage,
          })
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
          mark(id, {
            kind: "error",
            // The server's "that grade isn't possible" is about the grade.
            field: plan.grade !== null ? "grade" : "total",
            message: data?.error ?? "Something went wrong. Please try again.",
          })
          continue
        }

        const before = saved[slug]
        const next: SavedSubmission =
          plan.kind === "grade"
            ? { ...before, finalGrade: plan.grade }
            : {
                mode: "total",
                marks: { internal: "", midsem: "", endsem: "" },
                total: entry.total,
                savedTotal: data.total,
                percentile: data.percentile,
                finalGrade: plan.grade ?? before?.finalGrade,
              }
        saveSubmission(sem, branch, slug, next)
        setSaved((s) => ({ ...s, [slug]: next }))
        await finish(id)
      } catch (error) {
        console.error("Saving a subject failed:", error)
        mark(id, {
          kind: "error",
          field: "total",
          message: "Couldn't send this one. Check your connection.",
        })
      } finally {
        if (plan.kind === "marks") turnstile.renewToken()
      }
    }

    setBusy(false)
    setSummary(
      done === 0 && failed === 0
        ? "Nothing new to save."
        : `Saved ${done}.` + (failed > 0 ? ` ${failed} to fix above.` : "")
    )
  }

  const columns = askGrade ? COLUMNS : NO_GRADE

  return (
    <form onSubmit={save} noValidate className="flex flex-col">
      {turnstile.widget}

      <div
        aria-hidden="true"
        className={`${columns} border-b-2 border-primary px-3 py-1.5`}
      >
        <span className="print-label">Subject</span>
        <span className="print-label text-center">/ 100</span>
        {askGrade && <span className="print-label text-center">Grade</span>}
      </div>

      <ul className="divide-y divide-border border-b border-border">
        {rows.map(({ id, slug, slot }) => {
          const entry = draft.entries[id] ?? EMPTY
          const state = status[id]
          const subject = slug === null ? null : bySlug.get(slug)
          const name = subject?.name ?? slot!.name
          const before = slug === null ? undefined : saved[slug]
          const isSaved =
            before !== undefined &&
            entry.total === sheetTotal(before) &&
            entry.grade === (before.finalGrade ?? null)
          const panel = open?.id === id ? open.panel : null
          const old = draft.replaces?.[id]
          const replacedName = old === undefined ? null : bySlug.get(old)?.name
          const invalid = state?.kind === "error" ? state.field : null
          const errorId = `error-${id.replace(/\W+/g, "-")}`
          const gradeLabelId = `grade-${id.replace(/\W+/g, "-")}`
          const savedMark = isSaved && (
            <>
              <Check
                aria-hidden="true"
                className="mr-1 inline size-4 align-[-0.125em] text-primary"
              />
              <span className="sr-only">Saved: </span>
            </>
          )

          return (
            <li key={id} className="px-3 py-1.5">
              <div className={columns}>
                {slug === null ? (
                  <button
                    type="button"
                    aria-expanded={panel === "subject"}
                    className={`flex min-h-11 cursor-pointer items-center justify-between gap-1 text-left text-sm font-semibold text-primary ${invalid === "subject" ? "text-destructive" : ""}`}
                    disabled={!loaded || busy}
                    onClick={() => toggle(id, "subject")}
                  >
                    {slot!.name}
                    <ChevronDown aria-hidden="true" className="size-4" />
                  </button>
                ) : (
                  <div className="flex min-w-0 items-center">
                    <Link
                      href={`/sem/${sem}/${branch}/${slug}`}
                      className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-sm leading-snug font-semibold hover:underline"
                    >
                      {slot && <span className="print-label">{slot.name}</span>}
                      <span>
                        {savedMark}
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
                    {slot && (
                      <button
                        type="button"
                        aria-label={`Change subject for ${slot.name}`}
                        aria-expanded={panel === "subject"}
                        className="grid size-11 shrink-0 cursor-pointer place-items-center text-primary hover:bg-secondary"
                        disabled={busy}
                        onClick={() => toggle(id, "subject")}
                      >
                        <ChevronDown aria-hidden="true" className="size-4" />
                      </button>
                    )}
                  </div>
                )}

                <Input
                  aria-label={`${name}: total out of 100`}
                  aria-invalid={invalid === "total"}
                  aria-describedby={state ? errorId : undefined}
                  inputMode="decimal"
                  autoComplete="off"
                  className="h-11 px-1 text-center"
                  value={entry.total}
                  disabled={!loaded || busy}
                  onChange={(e) => change(id, { total: e.target.value })}
                />

                {askGrade && (
                  <button
                    type="button"
                    aria-label={`${name}: grade ${entry.grade ?? "not picked"}`}
                    aria-expanded={panel === "grade"}
                    className={`grid h-11 cursor-pointer place-items-center border-2 hover:bg-secondary ${invalid === "grade" ? "border-destructive" : "border-input"}`}
                    disabled={!loaded || busy}
                    onClick={() => toggle(id, "grade")}
                  >
                    <Bubble
                      fill={entry.grade ? "you" : "empty"}
                      className="h-6 w-9 text-sm font-bold"
                    >
                      {entry.grade}
                    </Bubble>
                  </button>
                )}
              </div>

              {panel === "grade" && (
                <div className="pt-2">
                  <p id={gradeLabelId} className="sr-only">
                    Grade you got in {name}
                  </p>
                  <GradeBubbles
                    name={gradeLabelId}
                    labelledBy={gradeLabelId}
                    value={entry.grade}
                    onChange={(grade) => change(id, { grade })}
                    onTap={() => setOpen(null)}
                  />
                </div>
              )}

              {panel === "subject" && (
                <SubjectChoices
                  slot={slot!}
                  bySlug={bySlug}
                  current={slug}
                  // A subject can only sit in one slot.
                  taken={Object.entries(draft.chosen)
                    .filter(([other]) => other !== id)
                    .map(([, s]) => s)}
                  onChoose={(next) => choose(id, next)}
                />
              )}

              {replacedName && (
                <p className="pt-1 text-sm text-muted-foreground">
                  Saving moves your marks here from {replacedName}.
                </p>
              )}

              {state && (
                <p
                  id={errorId}
                  role={state.kind === "error" ? "alert" : "status"}
                  className={`pt-1 text-sm ${state.kind === "error" ? "text-destructive" : "font-semibold text-primary"}`}
                >
                  {state.kind === "saving" && "Saving…"}
                  {state.kind === "saved" && "Saved"}
                  {state.kind === "error" && state.message}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-col gap-2 p-3">
        <Button
          type="submit"
          className="h-12 w-full text-base"
          disabled={!loaded || busy}
        >
          {busy ? "Saving…" : toSave === 0 ? "Save" : `Save ${toSave}`}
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

// The subjects an elective slot can be, listed under its row. Long lists get
// a search box.
function SubjectChoices({
  slot,
  bySlug,
  current,
  taken,
  onChoose,
}: {
  slot: SheetSlot
  bySlug: Map<string, SheetSubject>
  current: string | null
  taken: string[]
  onChoose: (slug: string) => void
}) {
  const [search, setSearch] = useState("")
  const words = search.trim().toLowerCase()
  const options = slot.options
    .filter((slug) => !taken.includes(slug))
    .flatMap((slug) => bySlug.get(slug) ?? [])
  const shown = options.filter((o) =>
    `${o.name} ${o.group ?? ""}`.toLowerCase().includes(words)
  )

  return (
    <div className="mt-1 border-2 border-primary">
      {options.length > 10 && (
        <Input
          aria-label={`Search subjects for ${slot.name}`}
          placeholder="Search"
          autoComplete="off"
          className="h-11 border-0 border-b border-border"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // Enter here shouldn't save the whole table.
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault()
          }}
        />
      )}
      <ul className="max-h-64 overflow-y-auto">
        {shown.map((option, i) => (
          <li key={option.slug}>
            {option.group && option.group !== shown[i - 1]?.group && (
              <p className="print-label bg-muted px-3 py-1.5">{option.group}</p>
            )}
            <button
              type="button"
              aria-pressed={option.slug === current}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 border-b border-border px-3 py-1.5 text-left text-sm hover:bg-secondary aria-pressed:font-bold"
              onClick={() => onChoose(option.slug)}
            >
              <Bubble
                fill={option.slug === current ? "you" : "empty"}
                className="h-4 w-6 shrink-0"
              />
              {option.name}
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-3 py-2 text-sm text-muted-foreground">
            No subject matches.
          </li>
        )}
      </ul>
    </div>
  )
}
