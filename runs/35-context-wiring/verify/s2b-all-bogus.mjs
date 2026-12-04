// All-bogus persisted subset: migration disables it, so the spawn hook makes no call.
import fs from "node:fs"
import { bootHost, hookOf, tempDir, settle, defaultSettings } from "./boot.mjs"

const dir = tempDir("subset-all-retired-hook")
const document = defaultSettings()
document.context.toolSubset = { enabled: true, tools: ["code_run", "list_tools"] }
fs.writeFileSync(dir + "/settings-pages.json", JSON.stringify(document, null, 2))
const calls = []
const host = bootHost(dir)
await settle()
const child = {
  session: { id: "child-all-bogus", header: { origin: "subagent" } },
  ctx: { tools: { view: () => ({ restrictableNames: new Set(["read"]) }), restrict: (f) => { calls.push(f); return () => {} } } }
}
await hookOf(host.hooks, "agent/created").handler({ agent: child, source: "create" })
console.log(JSON.stringify({
  bootWarnings: host.warnings,
  spawnWarnings: host.warnings.filter((w) => /tool subset/.test(w)),
  restrictCalls: calls,
  onDiskSubset: JSON.parse(fs.readFileSync(dir + "/settings-pages.json", "utf8")).context.toolSubset
}, null, 2))
