import Link from "next/link"
import { notFound } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  SEMESTERS,
  findBranch,
  getBranches,
  getSubjects,
  parseSemester,
} from "@/lib/subjects"

// Pre-build every semester + branch combination, e.g. /sem/3/cs.
export function generateStaticParams() {
  return SEMESTERS.flatMap((sem) =>
    getBranches(sem).map((branch) => ({
      sem: String(sem),
      branch: branch.slug,
    }))
  )
}

export default async function BranchPage(
  props: PageProps<"/sem/[sem]/[branch]">
) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branch = findBranch(sem, params.branch)
  if (branch === null) notFound()

  const subjects = getSubjects(sem, branch)

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-2">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/sem/${sem}`} />}
        >
          ← Semester {sem}
        </Button>
        <h1 className="text-2xl font-semibold">{branch.label}</h1>
        <p className="text-sm text-muted-foreground">
          Semester {sem} · Pick a subject.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {subjects.map((subject) => (
          <Link
            key={subject.slug}
            href={`/sem/${sem}/${branch.slug}/${subject.slug}`}
            className="rounded-xl"
          >
            <Card size="sm" className="transition-colors hover:bg-muted">
              <CardHeader>
                <CardTitle>{subject.name}</CardTitle>
                <CardDescription>
                  {subject.credits}{" "}
                  {subject.credits === 1 ? "credit" : "credits"}
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  )
}
