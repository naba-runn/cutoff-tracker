// Shown instead of the marks form and stats for a semester that isn't
// open for marks (not in OPEN_SEMESTERS in lib/site-config.ts).
// Rendered on the server: no JavaScript, so nothing flashes on load.

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function SemesterClosed() {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Add your marks</CardTitle>
          <CardDescription>
            Anonymous. Only totals across all students are ever shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Submissions for this semester aren&apos;t open right now.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Class stats</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Stats only cover the current session, and nobody can submit for
              this semester yet, so there's nothing to show (or share). */}
          <p className="text-sm text-muted-foreground">
            Stats appear once submissions open.
          </p>
        </CardContent>
      </Card>
    </>
  )
}
