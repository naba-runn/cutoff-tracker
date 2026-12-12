// /sem/3/cs/all: enter every subject's marks on one page
// (components/subject-sheet.tsx). Only while the semester takes marks.

import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { SheetHeader } from "@/components/site-wordmark"
import { SubjectSheet } from "@/components/subject-sheet"
import { pickerHref } from "@/lib/picker"
import {
  getCurrentSession,
  isGradeEntryOpen,
  isSemesterOpen,
  sessionLabel,
} from "@/lib/session"
import { findBranch, getSubjects, parseSemester } from "@/lib/subjects"

export async function generateMetadata(
  props: PageProps<"/sem/[sem]/[branch]/all">
): Promise<Metadata> {
  const params = await props.params
  const sem = parseSemester(params.sem)
  const branch = sem === null ? null : findBranch(sem, params.branch)
  if (sem === null || branch === null) return {}

  const title = `All subjects · Sem ${sem} ${branch.label}`
  return { title, openGraph: { title } }
}

export default async function AllSubjectsPage(
  props: PageProps<"/sem/[sem]/[branch]/all">
) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branch = findBranch(sem, params.branch)
  if (branch === null) notFound()

  if (!isSemesterOpen(sem)) redirect(pickerHref(sem, branch))

  const subjects = getSubjects(sem, branch).map((subject) => ({
    slug: subject.slug,
    name: subject.name,
    group: subject.group?.title ?? null,
  }))

  return (
    <main className="flex flex-1 flex-col gap-4 py-4 sm:py-6">
      <SheetHeader
        fields={[
          { label: "Semester", value: sem, href: pickerHref(sem) },
          {
            label: "Branch",
            value: branch.label,
            href: pickerHref(sem, branch),
          },
        ]}
      />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl leading-tight font-extrabold">All subjects</h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Fill in the ones you know. Anonymous,{" "}
          {sessionLabel(getCurrentSession())}.
        </p>
      </div>
      <SubjectSheet
        sem={sem}
        branch={branch.slug}
        subjects={subjects}
        gradeEntryOpen={isGradeEntryOpen(sem)}
      />
    </main>
  )
}
