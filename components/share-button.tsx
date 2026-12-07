"use client"

// Shares the current subject page, e.g. into a WhatsApp group.
//
// On phones it opens the phone's own share menu (the Web Share API), with a
// message like "Help predict the Data Structures cutoff — anonymous,
// 30 seconds: <link>". Where that isn't available (most computers), it copies
// the same message so it can be pasted anywhere.

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { shareMessage } from "@/lib/share"

type ShareButtonProps = {
  subjectName: string // e.g. "Data Structures"
  // "default" fills it with the accent colour, for when sharing is the main
  // thing to do next (right after submitting); "outline" otherwise.
  variant?: "default" | "outline"
}

export function ShareButton({
  subjectName,
  variant = "outline",
}: ShareButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")

  async function share() {
    const message = shareMessage(subjectName, window.location.href)

    if (navigator.share) {
      try {
        await navigator.share({ text: message })
        return
      } catch (error) {
        // The student closed the share menu: nothing to do.
        if (error instanceof DOMException && error.name === "AbortError") {
          return
        }
        // Anything else (e.g. sharing blocked): fall back to copying.
      }
    }

    try {
      await navigator.clipboard.writeText(message)
      setState("copied")
      setTimeout(() => setState("idle"), 2000)
    } catch {
      // Clipboard access can be blocked (e.g. on plain http://), so show the
      // message instead and let the student copy it by hand.
      setState("failed")
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant={variant}
        className="h-11 w-full text-base"
        onClick={share}
      >
        {state === "copied"
          ? "✓ Copied, paste it in your group"
          : "Share with your class"}
      </Button>
      {state === "failed" && (
        <p className="text-sm break-all text-muted-foreground select-all">
          Couldn&apos;t copy automatically. Here&apos;s the message:{" "}
          {shareMessage(subjectName, window.location.href)}
        </p>
      )}
    </div>
  )
}
