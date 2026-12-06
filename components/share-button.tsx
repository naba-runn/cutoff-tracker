"use client"

// Copies the current page's link so students can paste it into WhatsApp.

import { useState } from "react"

import { Button } from "@/components/ui/button"

export function ShareButton() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setState("copied")
      setTimeout(() => setState("idle"), 2000)
    } catch {
      // Clipboard access can be blocked (e.g. on plain http://), so show the
      // link instead and let the student copy it by hand.
      setState("failed")
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full text-base"
        onClick={copyLink}
      >
        {state === "copied" ? "✓ Link copied" : "Copy link to share"}
      </Button>
      {state === "failed" && (
        <p className="text-sm break-all text-muted-foreground select-all">
          Couldn&apos;t copy automatically. Here&apos;s the link:{" "}
          {window.location.href}
        </p>
      )}
    </div>
  )
}
