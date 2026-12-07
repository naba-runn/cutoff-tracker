"use client"

// Scrolls a newly revealed picker step into view (e.g. the branch buttons
// after you tap a semester). Put it at the top of the step; `step` names
// the step, e.g. "branches-5", so a new step means a new scroll.
//
// It doesn't scroll on the first page load: a shared /?sem=5&branch=it link
// should open at the top, with the chips and the list just below.
import { useEffect, useRef } from "react"

// Survives client-side navigations (the module isn't reloaded), so only the
// very first render after a full page load skips scrolling.
let pageHasLoaded = false

export function PickerScroll({ step }: { step: string }) {
  const marker = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pageHasLoaded) {
      pageHasLoaded = true
      return
    }
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    marker.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    })
  }, [step])

  // An empty marker; scroll-mt leaves a little room above the step.
  return <div ref={marker} aria-hidden className="scroll-mt-4" />
}
