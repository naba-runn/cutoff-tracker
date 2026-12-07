import Link from "next/link"
import { notFound } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle } from "@/components/ui/card"
import { SEMESTERS, getBranches, parseSemester } from "@/lib/subjects"

// Pre-build /sem/1 … /sem/8 at build time so they load instantly.
export function generateStaticParams() {
  return SEMESTERS.map((sem) => ({ sem: String(sem) }))
}

export default async function SemesterPage(props: PageProps<"/sem/[sem]">) {
  const params = await props.params

  const sem = parseSemester(params.sem)
  if (sem === null) notFound()

  const branches = getBranches(sem)

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-2">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/" />}
        >
          ← All semesters
        </Button>
        <h1 className="text-2xl font-semibold">Semester {sem}</h1>
        <p className="text-sm text-muted-foreground">Pick your branch.</p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {branches.map((branch) => (
          <Link
            key={branch.slug}
            href={`/sem/${sem}/${branch.slug}`}
            className="rounded-xl"
          >
            <Card size="sm" className="h-full transition-colors hover:bg-muted">
              <CardHeader>
                <CardTitle>{branch.label}</CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  )
}
