import type { Metadata } from "next"
import { Analytics } from "@vercel/analytics/next"
import { Barlow, Barlow_Condensed } from "next/font/google"

import "./globals.css"
import { SiteFooter } from "@/components/site-footer"
import { ThemeProvider } from "@/components/theme-provider"
import { siteUrl } from "@/lib/site-url"
import { cn } from "@/lib/utils"

// Barlow: modelled on DIN, the lettering of printed forms, road signs and
// answer sheets, so the site reads like the sheet it's drawn as. The
// condensed cut is for the small labels inside boxes ("SEMESTER").
// Both are downloaded at build time and served from this site. Barlow has
// no variable version, so only the weights the site uses are loaded.
const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
})

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-label",
})

// Defaults for every page. A page can set its own title: it's shown as
// "<page title> | Cutoff Tracker" (see `template`).
export const metadata: Metadata = {
  // Link previews need full URLs for images; relative ones are added to this.
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Cutoff Tracker · MIT Manipal",
    template: "%s | Cutoff Tracker",
  },
  description:
    "Anonymous marks from MIT Manipal students, to estimate grade cutoffs for every subject.",
  openGraph: { siteName: "Cutoff Tracker", type: "website" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        "font-sans",
        barlow.variable,
        barlowCondensed.variable
      )}
    >
      <body>
        <ThemeProvider>
          {/* The sheet: one column with timing marks down its edge
              (.sheet in globals.css), as tall as the screen. Each page's
              <main> grows to fill it (flex-1), which keeps the footer at
              the bottom on short pages. */}
          <div className="sheet flex min-h-svh flex-col">
            {children}
            <SiteFooter />
          </div>
        </ThemeProvider>
        {/* Vercel Web Analytics: counts page views (page, country, device
            type, referrer). No cookies and nothing that identifies a
            student; see the privacy page. Only sends data on Vercel. */}
        <Analytics />
      </body>
    </html>
  )
}
