import Link from "next/link"

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { SEMESTERS, getBranches } from "@/lib/subjects"

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Cutoff Tracker</h1>
        <p className="text-sm text-muted-foreground">
          MIT Manipal · Pick your semester to get started.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SEMESTERS.map((sem) => (
          <Link key={sem} href={`/sem/${sem}`} className="rounded-xl">
            <Card className="h-full transition-colors hover:bg-muted">
              <CardHeader>
                <CardDescription>Semester</CardDescription>
                <CardTitle className="text-3xl">{sem}</CardTitle>
                <CardDescription>
                  {getBranches(sem).length} options
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  )
}
