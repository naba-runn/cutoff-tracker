// /privacy: what the site collects and what it shows, in plain words.
// Keep it in step with what the code actually does: if you start saving
// something new, add it here.
import type { Metadata } from "next"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import { MIN_SUBMISSIONS } from "@/lib/stats"

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Cutoff Tracker collects, and what it shows.",
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-2">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/" />}
        >
          ← Home
        </Button>
        <h1 className="text-2xl font-semibold">Privacy</h1>
        <p className="text-sm text-muted-foreground">
          Short version: no accounts, no names, and only totals across all
          students are ever shown.
        </p>
      </header>

      <Section title="What we save">
        <p>When you submit marks for a subject, we save:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your marks (internal, mid-sem and end-sem, or just the total)</li>
          <li>the session, semester, branch and subject</li>
          <li>
            an anonymous browser ID: a random code made by your browser, so
            submitting again replaces your entry instead of adding a second one
          </li>
          <li>when you submitted</li>
        </ul>
      </Section>

      <Section title="What we don't collect">
        <ul className="list-disc space-y-1 pl-5">
          <li>no names, registration numbers, emails or phone numbers</li>
          <li>no accounts or logins</li>
          <li>no tracking cookies and no analytics</li>
        </ul>
      </Section>

      <Section title="What other people see">
        <p>
          Only numbers worked out from everyone&apos;s marks together (average,
          spread and so on), never anyone&apos;s individual entry. Nothing is
          shown for a subject until it has {MIN_SUBMISSIONS} submissions, and
          until it has {EXACT_EXTREMES_FROM}, the highest and lowest marks are
          rounded to the nearest 5.
        </p>
      </Section>

      <Section title="On your phone">
        <p>
          Your browser keeps the browser ID and your last entry for each
          subject, so the form fills itself in when you come back. Clearing this
          site&apos;s data in your browser removes them.
        </p>
        <p>
          One preference cookie remembers your last semester and branch on this
          device. No tracking cookies.
        </p>
      </Section>

      <Section title="Other services">
        <p>
          Cloudflare Turnstile checks that a real browser is submitting, not a
          bot. To do that, Cloudflare looks at technical details of your
          browser. The site runs on Vercel and stores marks in Supabase; like
          any website, they may keep standard request logs (such as IP
          addresses) for a short time. Your IP address is never saved with your
          marks.
        </p>
      </Section>
    </main>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2 text-sm leading-relaxed">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}
