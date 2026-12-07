// Words used when a subject page is shared: the message the Share button
// sends, and the stats line on the link preview image (the picture WhatsApp
// shows under a link).

import { MIN_SUBMISSIONS } from "@/lib/stats"

// e.g. "Help predict the Data Structures cutoff — anonymous, 30 seconds:
// https://mit-cutoff-tracker.vercel.app/sem/3/cs/data-structures"
// The link goes inside the message (not as a separate field) so every app
// shows it, and WhatsApp builds its preview from it.
export function shareMessage(subjectName: string, url: string): string {
  return `Help predict the ${subjectName} cutoff — anonymous, 30 seconds: ${url}`
}

type PreviewState =
  | { open: false } // the semester isn't taking marks (OPEN_SEMESTERS)
  | { open: true; count: number; mean: number | null } // mean: null under 15

// The stats line on the preview image. Like the page itself, it only shows
// the average once there are MIN_SUBMISSIONS (15) submissions.
//   "42 submissions — avg 71.3"   or   "6 of 15 needed"
export function previewStatsLine(state: PreviewState): string {
  if (!state.open) return "Submissions aren't open right now"
  if (state.count < MIN_SUBMISSIONS || state.mean === null) {
    return `${state.count} of ${MIN_SUBMISSIONS} needed`
  }
  return `${state.count} submissions — avg ${state.mean}`
}
