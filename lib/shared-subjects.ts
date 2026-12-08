// Subjects that several branches take as one class, graded together, so
// their stats and cutoffs are worked out from all those branches'
// submissions at once (a "pool").
//
// The list lives in data/shared-subjects.json and is kept by hand: two
// branches having a subject with the same name doesn't always mean one
// class graded together.
//
// Submissions are still saved under each student's own branch. Pooling
// only changes which submissions are read when working out the stats.

import sharedSubjects from "@/data/shared-subjects.json"

type SharedSubject = {
  semester: number
  subject: string // the subject's slug, the same on every branch
  branches: string[] // branch slugs, e.g. ["cs", "it"]
}

const SHARED: SharedSubject[] = sharedSubjects

// The branches whose submissions count for this subject page: the whole
// pool if the subject is shared, otherwise just this branch. Always in the
// same (alphabetical) order, so every branch in a pool gets the same list.
export function poolBranches(
  sem: number,
  branch: string,
  subject: string
): string[] {
  const shared = SHARED.find(
    (s) =>
      s.semester === sem && s.subject === subject && s.branches.includes(branch)
  )
  return shared ? [...shared.branches].sort() : [branch]
}

// One name for a pool, used in cache keys: "aiml+cce+cs+it", or just "it"
// for a subject that isn't shared.
export function poolKey(branches: string[]): string {
  return branches.join("+")
}

// Every shared subject, for tests that check the list.
export function allSharedSubjects(): SharedSubject[] {
  return SHARED
}
