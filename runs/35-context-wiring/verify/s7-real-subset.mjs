// Adversarial: after migration, the real saved subset is enforced on every child.
import fs from "node:fs"
import {
  bootHost, hookOf, tempDir, LIVE_GLOBAL_NAMES, settle
} from "./boot.mjs"

const REAL = "/Users/erik/.dsh/storages/dsh-local-router/settings-pages.json"
const dir = tempDir("real-subset-enforced")
fs.copyFileSync(REAL, dir + "/settings-pages.json")

const host = bootHost(dir)
await settle()
const calls = []
const child = {
  session: { id: "child-real-v35", header: { origin: "subagent", parentSession: "main" } },
  ctx: {
    tools: {
      view: () => ({ restrictableNames: new Set(LIVE_GLOBAL_NAMES), knownNames: new Set(LIVE_GLOBAL_NAMES), visible: new Map() }),
      restrict: (filter) => { calls.push(filter); return () => {} }
    }
  }
}
await hookOf(host.hooks, "agent/created").handler({ agent: child, source: "create" })
const allowed = new Set(calls[0]?.allow ?? [])
const masked = [...LIVE_GLOBAL_NAMES].filter((n) => !allowed.has(n))
console.log(JSON.stringify({
  bootWarnings: host.warnings,
  restrictCalls: calls,
  allowed: calls[0]?.allow ?? null,
  masked,
  liveGlobalCount: LIVE_GLOBAL_NAMES.length,
  onDiskSubset: JSON.parse(fs.readFileSync(dir + "/settings-pages.json", "utf8")).context.toolSubset
}, null, 2))
