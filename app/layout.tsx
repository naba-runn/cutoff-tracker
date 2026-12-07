import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { SiteFooter } from "@/components/site-footer"
import { ThemeProvider } from "@/components/theme-provider"
import { siteUrl } from "@/lib/site-url"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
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
        fontMono.variable,
        "font-sans",
        geist.variable
      )}
    >
      {/* A column as tall as the screen: each page's <main> grows to fill
          it (flex-1), which keeps the footer at the bottom on short pages. */}
      <body className="flex min-h-svh flex-col">
        <ThemeProvider>
          {children}
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  )
}
