// /privacy: what the site collects and what it shows, in plain words.
// Keep it in step with what the code actually does: if you start saving
// something new, add it here.
import type { Metadata } from "next"

import { SheetHeader } from "@/components/site-wordmark"
import { EXACT_EXTREMES_FROM } from "@/lib/privacy"
import { MIN_SUBMISSIONS } from "@/lib/stats"

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Cutoff Tracker collects, and what it shows.",
}

export default function PrivacyPage() {
  return (
    <main className="flex flex-1 flex-col gap-6 py-4 sm:py-6">
      <div className="flex flex-col gap-3">
        <SheetHeader />
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.01em]">
          Privacy
        </h1>
        <p className="text-sm text-muted-foreground">
          Short version: no accounts, no names, and only totals across all
          students are ever shown.
        </p>
      </div>

      <Section title="What we save">
        <p>When you submit marks for a subject, we save:</p>
        <ul className="list-disc space-y-1 pl-5 marker:text-primary">
          <li>your marks (internal, mid-sem and end-sem, or just the total)</li>
          <li>
            after results, the grade you got, if you add it (theory subjects
            only), so the site can work out the real cutoffs
          </li>
          <li>the session, semester, branch and subject</li>
          <li>
            an anonymous browser ID: a random code made by your browser, so
            submitting again replaces your entry instead of adding a second one,
            and changing an elective you picked by mistake removes the old entry
          </li>
          <li>when you submitted</li>
        </ul>
      </Section>

      <Section title="What we don't collect">
        <ul className="list-disc space-y-1 pl-5 marker:text-primary">
          <li>no names, registration numbers, emails or phone numbers</li>
          <li>no accounts or logins</li>
          <li>no cookies for tracking or advertising</li>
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
        <p>
          After results, the real cutoffs come from everyone&apos;s grades
          together, and only once at least 5 people have reported each of the
          two grades around a cutoff.
        </p>
      </Section>

      <Section title="On your phone">
        <p>
          Your browser keeps the browser ID and your last entry for each subject
          (and the grade, if you added one), so the form fills itself in when
          you come back. Clearing this site&apos;s data in your browser removes
          them.
        </p>
        <p>
          One preference cookie remembers your last semester and branch on this
          device. No tracking cookies.
        </p>
      </Section>

      <Section title="Visitor counts">
        <p>
          We use Vercel Web Analytics to see how many people visit and which
          pages they open. For each visit it records the page, the referring
          site (for example WhatsApp), and your country, browser and device
          type. It uses no cookies and doesn&apos;t record who you are; it
          isn&apos;t linked to your marks. Visits are counted with a code that
          changes every day, so one person can&apos;t be followed across days.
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
    <section className="flex max-w-[65ch] flex-col gap-2 border-t border-border pt-4 leading-relaxed">
      <h2 className="font-label text-sm font-bold tracking-[0.08em] text-primary uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}
