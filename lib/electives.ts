// Turns placeholder slots like "Flexible Core - 1 (A1/B1/C1/D1)" or
// "Program Elective - I / Minor Specialization" into one subject per real
// option, using the lists in data/electives/. Each option is a different
// class with different marks, so each gets its own stats page.
//
// Everything here is a plain function of its inputs (no file reading), so
// it is easy to test; lib/subjects.ts passes in the real data.
//
// Rules, in short:
// - Core subjects from data/subjects.json keep their name, credits and slug.
// - A flexible-core slot is replaced by the options for that slot number
//   (A1/B1/... → 1, A2/B2/... → 2, A3/B3/... → 3).
// - All program-elective / minor slots in a semester are replaced, together,
//   by one list of that branch's program electives and minor courses. Each
//   course appears once per semester even though it fits several slots.
// - Options take the credits of the slot they replace.
// - Open electives are pass-only (no grade cutoffs), so they are removed.
// - If the branch has no option list for a slot, the slot stays as it is.

import { slugify } from "@/lib/slug"

// ---- Shapes of the files in data/electives/ ----

export type Course = { code: string | null; name: string }

export type OptionList = {
  group: string // e.g. "FLEXIBLE CORE I" or "I. AERODYNAMICS"
  kind: string // flexible_core | program_elective | minor_specialization | ...
  courses: Course[]
}

export type Programme = {
  code: string // matches the branch codes in data/subjects.json, e.g. "IT"
  source?: string | null // where the list came from
  option_lists: OptionList[]
}

export type Fixes = {
  // Better names for courses, matched by code (or old name if no code).
  names: {
    programme: string
    code?: string
    old_name?: string
    name: string
  }[]
  // subjects.json entries that are flexible-core slots without saying so.
  extra_slots: { key: string; name: string; flexible_core: number }[]
  // Minor headings, keyed by the group name in the source, so the same
  // minor is spelled the same everywhere.
  minor_headings: Record<string, string>
  // Courses in the source lists that should not get a page.
  remove_courses: { programme: string; code: string }[]
}

// ---- What this file produces ----

export type SubjectGroup = {
  id: string // unique within one semester + branch page
  title: string // e.g. "Flexible Core 1: pick yours"
  collapsed: boolean // elective/minor groups start collapsed (long lists)
}

export type MergedSubject = {
  name: string
  slug: string
  credits: number
  code?: string // course code, when the option list has one
  group?: SubjectGroup // set for options, not for core subjects
  unofficial?: boolean // true when the option list came from student posts
  creditsUnconfirmed?: boolean // credits are a guess (data/unconfirmed-credits.json)
}

// ---- Recognising slots in data/subjects.json ----

type Slot =
  | { kind: "flexible_core"; number: number | null }
  | { kind: "elective" } // program elective and/or minor specialization
  | { kind: "open_elective" }

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3 }

// Reads the slot number from text like "Flexible Core - 2", "Flexible
// Core-II" or "FLEXIBLE CORE 1 (5th sem)". Returns null if there is none.
function numberAfterFlexibleCore(text: string): number | null {
  const match = text.match(/flexible core\s*[-–]?\s*(\d|iii|ii|i)\b/i)
  if (!match) return null
  const value = match[1].toLowerCase()
  return ROMAN[value] ?? Number(value)
}

// Reads the number from a label like "(A2)" or "(A2/B2/C2)".
function numberFromLabel(text: string): number | null {
  const match = text.match(/\(\s*[A-D]\s*(\d)/)
  return match ? Number(match[1]) : null
}

// Is this subjects.json name a slot? Returns null for real subjects.
export function classifySlot(name: string, sem: number): Slot | null {
  // Mini Project (Minor Specialization) is a graded project, not a slot.
  if (/mini project/i.test(name)) return null

  if (/open elective/i.test(name)) {
    // "Open Elective - III / Minor Specialization" can also be filled with a
    // minor course, so it counts as an elective slot; plain open electives
    // are removed.
    return /minor speciali/i.test(name)
      ? { kind: "elective" }
      : { kind: "open_elective" }
  }

  if (/flexible core/i.test(name)) {
    // "(A2/B2)" first, because Chem's sem-6 "Flexible Core 1 (A1/B1)" must
    // read as 1. Then "Flexible Core II". Then guess from the semester:
    // ECE just says "Flexible Core" in sem 5 (slot 1) and sem 6 (slot 2).
    const number =
      numberFromLabel(name) ??
      numberAfterFlexibleCore(name) ??
      (sem === 5 ? 1 : sem === 6 ? 2 : null)
    return { kind: "flexible_core", number }
  }

  if (
    /program(me)?\s*elective/i.test(name) ||
    /\bPE\s*[-–]/.test(name) ||
    /minor speciali/i.test(name)
  ) {
    return { kind: "elective" }
  }

  return null
}

// ---- Reading the option lists ----

type Option = { code: string | null; name: string; group: string }

// "Smart sensors (A1)" → "Smart sensors"
function removeSlotLabel(name: string): string {
  return name
    .replace(/\s*\(\s*[A-D]\s*\d\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function isRemovedCourse(
  programme: string,
  course: Course,
  fixes: Fixes
): boolean {
  return fixes.remove_courses.some(
    (r) => r.programme === programme && r.code === course.code
  )
}

function applyNameFix(programme: string, course: Course, fixes: Fixes): string {
  const fix = fixes.names.find(
    (f) =>
      f.programme === programme &&
      (f.code ? f.code === course.code : f.old_name === course.name)
  )
  return fix ? fix.name : course.name
}

// Which flexible-core slot (1, 2, 3) does this option fill?
// 1. its label, e.g. "Machine learning (A2)"
// 2. its group, e.g. "FLEXIBLE CORE II"
// 3. its course code: "ELE 3127" is a 31xx (5th sem) course → slot 1,
//    "ELE 3225" is a 32xx (6th sem) course → slot 2.
function flexibleCoreNumber(
  fixedName: string,
  code: string | null,
  group: string
): number | null {
  const fromLabel = numberFromLabel(fixedName)
  if (fromLabel !== null) return fromLabel
  const fromGroup = numberAfterFlexibleCore(group)
  if (fromGroup !== null) return fromGroup
  const fromCode = code?.match(/^[A-Z]+\s*3([12])\d\d$/)
  return fromCode ? Number(fromCode[1]) : null
}

function flexibleCoreOptions(
  programme: Programme,
  slotNumber: number,
  fixes: Fixes
): Option[] {
  const options: Option[] = []
  for (const list of programme.option_lists) {
    if (list.kind !== "flexible_core") continue
    for (const course of list.courses) {
      if (isRemovedCourse(programme.code, course, fixes)) continue
      const fixedName = applyNameFix(programme.code, course, fixes)
      if (flexibleCoreNumber(fixedName, course.code, list.group) !== slotNumber)
        continue
      options.push({
        code: course.code,
        name: removeSlotLabel(fixedName),
        group: `Flexible Core ${slotNumber}: pick yours`,
      })
    }
  }
  return options
}

const SMALL_WORDS = new Set(["and", "of", "in", "for", "the", "to", "on"])
const ACRONYMS: Record<string, string> = {
  ev: "EV",
  bfsi: "BFSI",
  vlsi: "VLSI",
  iot: "IoT",
  ai: "AI",
  ml: "ML",
}

// "I. AERODYNAMICS" → "Aerodynamics";
// "MINOR STREAM 2: NETWORK ANALYTICS" → "Network Analytics";
// "STREAM: FINTECH (HUM)" → "Fintech"
export function tidyGroupName(group: string): string {
  const text = group
    .replace(
      /^\s*(?:minor stream\s*\d+\s*:|stream\s*:|(?:[IVX]+\s?)+\.?\s+)/i,
      ""
    )
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
  // Only change the case of ALL-CAPS names; leave mixed-case ones alone.
  if (text !== text.toUpperCase()) return text
  return text
    .toLowerCase()
    .split(" ")
    .map((word, index) => {
      if (ACRONYMS[word]) return ACRONYMS[word]
      if (index > 0 && SMALL_WORDS.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(" ")
}

function electiveOptions(programme: Programme, fixes: Fixes): Option[] {
  // Minor tracks first, then the other program electives, so a course that
  // is in both lists shows up under its minor.
  const minors = programme.option_lists.filter(
    (l) => l.kind === "minor_specialization"
  )
  const others = programme.option_lists.filter(
    (l) => l.kind === "program_elective"
  )
  const options: Option[] = []
  for (const list of [...minors, ...others]) {
    const title =
      list.kind === "minor_specialization"
        ? `${fixes.minor_headings[list.group] ?? tidyGroupName(list.group)} minor: pick yours`
        : /coursera/i.test(list.group)
          ? "Program electives via Coursera: pick yours"
          : "Program electives: pick yours"
    for (const course of list.courses) {
      if (isRemovedCourse(programme.code, course, fixes)) continue
      options.push({
        code: course.code,
        name: removeSlotLabel(applyNameFix(programme.code, course, fixes)),
        group: title,
      })
    }
  }
  return options
}

// ---- Putting it together ----

// An elective slot on a student's timetable, e.g. "Program Elective III",
// with the subjects (slugs) it can be filled with.
export type ElectiveSlot = { name: string; options: string[] }

// "Program Elective - III / Minor Specialization" → "Program Elective III"
export function tidySlotName(name: string): string {
  return name
    .replace(/\(.*?\)/g, "")
    .replace(/\/\s*minor speciali[sz]ation/i, "")
    .replace(/\s*[-–]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export type MergeResult = {
  subjects: MergedSubject[]
  slots: ElectiveSlot[]
  // Slugs of subjects.json entries that are no longer pages (replaced slots
  // and open electives). Their old URLs redirect to the branch page.
  removedSlugs: string[]
}

export function mergeSubjects(
  sem: number,
  branchCode: string,
  core: Record<string, number>, // this semester + branch from subjects.json
  programme: Programme | undefined, // option lists for this branch, if any
  fixes: Fixes
): MergeResult {
  const key = `${sem}-${branchCode}`
  const hasElectiveLists =
    programme?.option_lists.some(
      (l) => l.kind === "program_elective" || l.kind === "minor_specialization"
    ) ?? false

  // Step 1: decide what happens to each subjects.json entry.
  type Entry = {
    name: string
    credits: number
    action: "keep" | "remove" | "flexible_core" | "elective"
    options: Option[]
  }
  const entries: Entry[] = Object.entries(core).map(([rawName, credits]) => {
    const name = rawName.trim()
    const extra = fixes.extra_slots.find(
      (s) => s.key === key && s.name === name
    )
    const slot: Slot | null = extra
      ? { kind: "flexible_core", number: extra.flexible_core }
      : classifySlot(name, sem)

    if (slot?.kind === "open_elective") {
      return { name, credits, action: "remove", options: [] }
    }
    if (slot?.kind === "flexible_core" && programme && slot.number !== null) {
      const options = flexibleCoreOptions(programme, slot.number, fixes)
      if (options.length > 0) {
        return { name, credits, action: "flexible_core", options }
      }
    }
    if (slot?.kind === "elective" && programme && hasElectiveLists) {
      return {
        name,
        credits,
        action: "elective",
        options: electiveOptions(programme, fixes),
      }
    }
    return { name, credits, action: "keep", options: [] }
  })

  // Step 2: build the list. Core subjects first claim their slugs, so an
  // option can never take a core subject's URL.
  const usedSlugs = new Set(
    entries.filter((e) => e.action === "keep").map((e) => slugify(e.name))
  )
  const seenCourses = new Set<string>() // one page per course per semester
  // Lists from Reddit (sources say "Reddit" or "r/Manipal_Academics") are
  // student posts, not an official document.
  const unofficial = /reddit|\br\/\w/i.test(programme?.source ?? "")
  const subjects: MergedSubject[] = []
  const removedSlugs: string[] = []
  // Each slot that became a list, with which list it takes from.
  const slotEntries: {
    name: string
    action: Entry["action"]
    index: number
  }[] = []
  const optionSlugs = new Map<number, string[]>() // entry index → slugs
  let electivesIndex = -1
  let electivesAdded = false
  let groupCount = 0

  for (const [index, entry] of entries.entries()) {
    if (entry.action === "keep") {
      subjects.push({
        name: entry.name,
        slug: slugify(entry.name),
        credits: entry.credits,
      })
      continue
    }

    removedSlugs.push(slugify(entry.name))
    if (entry.action === "remove") continue
    slotEntries.push({
      name: tidySlotName(entry.name),
      action: entry.action,
      index,
    })
    // All elective slots share one list, added at the first slot.
    if (entry.action === "elective") {
      if (electivesAdded) continue
      electivesAdded = true
      electivesIndex = index
    }
    const slugs: string[] = []
    optionSlugs.set(index, slugs)

    const groups = new Map<string, SubjectGroup>()
    for (const option of entry.options) {
      const courseKey = option.code ?? option.name.toLowerCase()
      if (seenCourses.has(courseKey)) continue
      seenCourses.add(courseKey)

      let group = groups.get(option.group)
      if (!group) {
        groupCount++
        group = {
          id: `group-${groupCount}`,
          title: option.group,
          collapsed: entry.action === "elective",
        }
        groups.set(option.group, group)
      }

      const subject: MergedSubject = {
        name: option.name,
        slug: uniqueSlug(option, usedSlugs),
        credits: entry.credits,
        group,
      }
      if (option.code) subject.code = option.code
      if (unofficial) subject.unofficial = true
      subjects.push(subject)
      slugs.push(subject.slug)
    }
  }

  const slots = slotEntries.map(({ name, action, index }) => ({
    name,
    options:
      optionSlugs.get(action === "elective" ? electivesIndex : index) ?? [],
  }))
  return {
    subjects,
    removedSlugs,
    slots: slots.filter((s) => s.options.length),
  }
}

// "web-technologies", or "web-technologies-ict-3131" if that is taken.
function uniqueSlug(option: Option, usedSlugs: Set<string>): string {
  const base = slugify(option.name)
  let slug = base
  if (usedSlugs.has(slug) && option.code) {
    slug = `${base}-${slugify(option.code)}`
  }
  let counter = 2
  while (usedSlugs.has(slug)) {
    slug = `${base}-${counter}`
    counter++
  }
  usedSlugs.add(slug)
  return slug
}
