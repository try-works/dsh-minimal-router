// Adversarial: does the lazy-summary switch do anything outside prune mode=summary?
import {
  bootHost, hookOf, settingsRoute, invokeRoute, tempDir, writeDocument, subagentExec, textResult,
  acceptingNext, bodyText, settle, defaultSettings
} from "./boot.mjs"

const out = {}
const streamed = []
const llmStream = (request) => {
  streamed.push(request)
  return (async function* () { yield { type: "text-delta", text: "SUMMARISED-V35" } })()
}

// Owner's saved shape: reference mode + lazySummary enabled (his real document).
const document = defaultSettings()
document.context.prune = { enabled: true, mode: "reference", trigger: "auto", trimAbove: 100, keepHead: 20, keepTail: 10, spill: true }
document.context.lazySummary = { enabled: true, model: "agent", reserve: 4, perResult: 1, identifiers: "index" }
const dir = tempDir("summary-coupling")
writeDocument(dir, document)
const rows = []
const host = bootHost(dir, { llmStream, config: { toolResultsWriter: (r) => rows.push(r) } })
await settle()
const route = settingsRoute(host.routes)
const before = await invokeRoute(route)
const exec = subagentExec()
exec.agent.model = { current: () => ({ provider: "deepseek-official", model: "child-v35-model" }) }
const referenceDecision = await hookOf(host.hooks, "tools/post-execute").handler(exec, textResult("ID-1234 " + "x".repeat(400)), acceptingNext)

out.referenceModeWithBlockOn = {
  effective: before.payload.effective,
  modelCalls: streamed.length,
  row: rows[0] ?? null,
  body: bodyText(referenceDecision)
}

// Only the prune mode changes; the block stays on.
const saved = await invokeRoute(route, {
  method: "PUT",
  headers: { "if-match": String(before.payload.rev) },
  body: { expectedRev: before.payload.rev, context: { ...before.payload.context, prune: { ...before.payload.context.prune, mode: "summary" } }, roles: before.payload.roles }
})
const summaryDecision = await hookOf(host.hooks, "tools/post-execute").handler(exec, textResult("ID-1234 " + "x".repeat(400)), acceptingNext)
out.summaryModeWithBlockOn = {
  putStatus: saved.status,
  effective: saved.payload.effective,
  modelCalls: streamed.length,
  row: rows[1] ?? null,
  body: bodyText(summaryDecision)
}

out.readme = "The lazy-summary switch is consulted only when the saved prune mode is 'summary'."
console.log(JSON.stringify(out, null, 2))
