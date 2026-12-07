// Turns a subject name into a readable URL piece:
// "Engineering Mathematics – III" → "engineering-mathematics-iii"
// (Lives in its own file so lib/subjects.ts and lib/electives.ts can both
// use it without importing each other.)
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-") // anything that isn't a letter/number → "-"
    .replace(/^-+|-+$/g, "") // trim dashes at the start and end
}
