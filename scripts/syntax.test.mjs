import assert from "node:assert/strict"
import { test } from "node:test"
import { execFileSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// Gate: every script in scripts/ must at least parse. The verify-ui harness once
// shipped a call-site typo that made it exit 1 with no report, and nothing ran it
// in the suite - so a syntax check is the cheapest thing that would have caught it.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const scripts = readdirSync(join(root, "scripts"))
  .filter((name) => name.endsWith(".mjs") || name.endsWith(".js") || name.endsWith(".ts"))
  .sort()

for (const name of scripts) {
  test("scripts/" + name + " parses", () => {
    assert.doesNotThrow(
      () => execFileSync(process.execPath, ["--check", join(root, "scripts", name)], { stdio: "pipe" }),
      "scripts/" + name + " failed node --check"
    )
  })
}
