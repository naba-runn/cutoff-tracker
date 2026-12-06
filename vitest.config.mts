// Settings for Vitest, the test runner (`npm test`).
import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    // Lets tests understand "@/..." imports, like tsconfig.json's "paths".
    // e.g. "@/data/subjects.json" → <project folder>/data/subjects.json
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    // We only test plain functions, so no fake browser is needed.
    environment: "node",
    // Tests live next to the code they test, e.g. lib/stats.test.ts.
    include: ["lib/**/*.test.ts"],
  },
})
