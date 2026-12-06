// Works out the academic session a date belongs to, e.g. "2026-27-odd".
// Students never pick it: every submission is tagged with the session it was
// made in, so each year's marks are kept separate from the last.
//
//   odd semesters  = July–December    → "2026-27-odd"  (Jul–Dec 2026)
//   even semesters = January–June     → "2026-27-even" (Jan–Jun 2027)
//
// Plain function with no server code, so both the API and the browser use it.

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

// e.g. 2027 → "27", 2100 → "00"
function lastTwoDigits(year: number): string {
  return String(year % 100).padStart(2, "0")
}

export function getCurrentSession(date: Date = new Date()): string {
  const { year, month } = yearAndMonthInIndia(date)

  // The academic year starts in July.
  const isOdd = month >= 7
  const startYear = isOdd ? year : year - 1

  return `${startYear}-${lastTwoDigits(startYear + 1)}-${isOdd ? "odd" : "even"}`
}
