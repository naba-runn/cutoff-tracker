// Works out the academic session a date belongs to, e.g. "2026-27-odd".
// Students never pick it: every submission is tagged with the session it was
// made in, so each year's marks are kept separate from the last.
//
//   odd semesters  = July–December    → "2026-27-odd"  (Jul–Dec 2026)
//   even semesters = January–June     → "2026-27-even" (Jan–Jun 2027)
//
// Only semesters running in the current session take submissions:
// 1, 3, 5, 7 in an odd session; 2, 4, 6, 8 in an even one.
//
// Plain functions with no server code, so both the API and the browser use
// them. Each takes an optional date (default: now) so tests can pick one.

// The college is in India, so use Indian time. Servers (e.g. Vercel) run on
// UTC, which would still say "31 December" for the first 5½ hours of 1 January.
const TIME_ZONE = "Asia/Kolkata"

// The year and month (1–12) of `date` in Indian time.
function yearAndMonthInIndia(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
  }).formatToParts(date)

  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)

  return { year: get("year"), month: get("month") }
}

// Which half of which academic year `date` falls in, e.g. for March 2027:
// { startYear: 2026, isOdd: false }. The academic year starts in July.
function sessionParts(date: Date): { startYear: number; isOdd: boolean } {
  const { year, month } = yearAndMonthInIndia(date)
  const isOdd = month >= 7
  return { startYear: isOdd ? year : year - 1, isOdd }
}

// e.g. 2027 → "27", 2100 → "00"
function lastTwoDigits(year: number): string {
  return String(year % 100).padStart(2, "0")
}

// e.g. "2026-27-odd"
export function getCurrentSession(date: Date = new Date()): string {
  const { startYear, isOdd } = sessionParts(date)
  return `${startYear}-${lastTwoDigits(startYear + 1)}-${isOdd ? "odd" : "even"}`
}

// The months the current session covers, for showing on the form,
// e.g. "Jul–Dec 2026" or "Jan–Jun 2027".
export function sessionMonths(date: Date = new Date()): string {
  const { startYear, isOdd } = sessionParts(date)
  return isOdd ? `Jul–Dec ${startYear}` : `Jan–Jun ${startYear + 1}`
}

// Is this semester running now? Odd semesters in an odd session,
// even semesters in an even session.
export function isSemesterOpen(sem: number, date: Date = new Date()): boolean {
  const semIsOdd = sem % 2 === 1
  return semIsOdd === sessionParts(date).isOdd
}

// The month a semester's session starts, for "Submissions open in <month>":
// odd semesters start in July, even ones in January.
export function semesterOpensIn(sem: number): string {
  return sem % 2 === 1 ? "July" : "January"
}
