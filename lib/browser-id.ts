// A random ID saved in this browser's localStorage. It isn't linked to a
// person: it only lets us spot repeat submissions from the same browser, so
// re-submitting for a subject replaces the earlier entry instead of adding a
// duplicate.

const STORAGE_KEY = "cutoff-browser-id"

export function getBrowserId(): string {
  let id = localStorage.getItem(STORAGE_KEY)
  if (!id) {
    id = makeUuid()
    localStorage.setItem(STORAGE_KEY, id)
  }
  return id
}

// crypto.randomUUID() only exists on https:// and localhost. When testing on a
// phone over plain http (e.g. http://192.168.x.x:3000) it's missing, so build a
// UUID from crypto.getRandomValues(), which works everywhere.
function makeUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
