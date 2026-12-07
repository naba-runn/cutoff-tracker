// Remembers your last semester + branch in the "last_pick" cookie, so the
// home page can show them straight away next time (see lib/picker.ts).
//
// Why here: Next.js pages can read cookies but not set them, so the cookie
// is set on the response before the page renders. It only runs for the home
// page, and never for prefetches (Next.js loads links in the background as
// they scroll into view; those aren't choices the student made).
import { type NextRequest, NextResponse } from "next/server"

import {
  LAST_PICK_COOKIE,
  LAST_PICK_MAX_AGE,
  lastPickToSave,
  toSearchParams,
} from "@/lib/picker"

export function proxy(request: NextRequest) {
  const response = NextResponse.next()
  const value = lastPickToSave(toSearchParams(request.nextUrl.searchParams))
  if (
    value !== null &&
    request.cookies.get(LAST_PICK_COOKIE)?.value !== value
  ) {
    response.cookies.set(LAST_PICK_COOKIE, value, {
      path: "/",
      maxAge: LAST_PICK_MAX_AGE,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      // Only the server reads it; the page never needs it in JavaScript.
      httpOnly: true,
    })
  }
  return response
}

export const config = {
  matcher: [
    {
      source: "/",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
}
