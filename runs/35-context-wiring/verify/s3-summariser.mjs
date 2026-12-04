// R-35-03 SUMMARISER: the lazy-summary block drives per-result summarisation.
import {
  bootHost, hookOf, settingsRoute, invokeRoute, tempDir, writeDocument, subagentExec, textResult,
  acceptingNext, bodyText, settle, defaultSettings
} from "./boot.mjs"

const out = {}

const summaryDoc = (block, prune = {}) => {
  const document = defaultSettings()
  document.context.prune = { enabled: true, mode: "summary", trigger: "auto", trimAbove: 100, keepHead: 20, keepTail: 10, spill: true, ...prune }
  document.context.lazySummary = { enabled: true, model: "agent", reserve: 4, perResult: 1, identifiers: "index", ...block }
  return document
}

const collectingStream = (chunks = [{ type: "text-delta", text: "VERIFIED-CONDENSED" }]) => {
  const calls = []
  const stream = (request) => {
    calls.push(request)
    return (async function* () {
      for (const chunk of chunks) yield chunk
    })()
  }
  return { stream, calls }
}

const execWithModel = (selection) => {
  const exec = subagentExec()
  exec.agent.model = { current: () => selection }
  return exec
}

// --- A: enabled -> summary produced, row summarised:true + model ---
{
  const dir = tempDir("sum-enabled")
  writeDocument(dir, summaryDoc({}))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.enabled = {
    decisionKind: decision.kind,
    body: bodyText(decision),
    modelCalls: llm.calls.length,
    request: llm.calls[0] ? { provider: llm.calls[0].provider, model: llm.calls[0].model, maxTokens: llm.calls[0].maxTokens, messageRoles: llm.calls[0].messages.map((m) => m.role), promptHasBody: llm.calls[0].messages.some((m) => String(m.content?.[0]?.text ?? "").includes("ID-1234")) } : null,
    row: rows[0] ?? null,
    warnings: host.warnings
  }
}

// --- B: identifiers=drop omits the index ---
{
  const dir = tempDir("sum-drop")
  writeDocument(dir, summaryDoc({ identifiers: "drop" }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.identifiersDrop = { body: bodyText(decision), rowMode: rows[0]?.mode ?? null }
}

// --- C: block disabled -> no model call (and no summmarised row at all) ---
{
  const dir = tempDir("sum-disabled")
  writeDocument(dir, summaryDoc({ enabled: false }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  const got = await invokeRoute(settingsRoute(host.routes))
  out.disabled = {
    decisionKind: decision.kind,
    contentReplaced: decision.content !== undefined,
    modelCalls: llm.calls.length,
    rowCount: rows.length,
    warnings: host.warnings,
    effective: got.payload.effective
  }
}

// --- D: model throws -> original body survives, row summarise-unavailable ---
{
  const dir = tempDir("sum-throw")
  writeDocument(dir, summaryDoc({}))
  const rows = []
  const calls = []
  const throwing = async function* (request) {
    calls.push(request)
    throw new Error("model unreachable")
  }
  const host = bootHost(dir, { llmStream: throwing, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.throwingModel = {
    decisionKind: decision.kind,
    contentReplaced: decision.content !== undefined,
    modelCalls: calls.length,
    row: rows[0] ?? null
  }
}

// --- E: empty summary -> summarise-unavailable too ---
{
  const dir = tempDir("sum-empty")
  writeDocument(dir, summaryDoc({}))
  const rows = []
  const llm = collectingStream([])
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.emptySummary = { contentReplaced: decision.content !== undefined, row: rows[0] ?? null }
}

// --- F: perResult bounds the per-turn allowance ---
{
  const dir = tempDir("sum-perresult")
  writeDocument(dir, summaryDoc({ perResult: 1 }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const hook = hookOf(host.hooks, "tools/post-execute")
  const one = await hook.handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  const two = await hook.handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-5678 " + "y".repeat(200)), acceptingNext)
  out.perResult = {
    firstReplaced: one.content !== undefined,
    secondReplaced: two.content !== undefined,
    modelCalls: llm.calls.length,
    rows: rows.map((r) => ({ mode: r.mode, summarised: r.summarised, summarySkipped: r.summarySkipped })),
    secondText: bodyText(two)
  }
}

// --- G: model=local uses the local route the host advertises ---
{
  const dir = tempDir("sum-local")
  writeDocument(dir, summaryDoc({ model: "local" }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, {
    llmStream: llm.stream,
    config: { toolResultsWriter: (r) => rows.push(r) },
    llmModels: [{ id: "local-v35", name: "local-v35" }]
  })
  await settle(120)
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.localRoute = { replaced: decision.content !== undefined, request: llm.calls[0] ? { provider: llm.calls[0].provider, model: llm.calls[0].model } : null, row: rows[0]?.summariser ?? null }
}

// --- H: model=remote uses the policy main model ---
{
  const dir = tempDir("sum-remote")
  writeDocument(dir, summaryDoc({ model: "remote" }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const policyTool = host.tools.find((t) => t.name === "router_policy")
  const written = await policyTool.execute({ action: "write", expectedRev: 1, patch: { mainModel: { provider: "deepseek-official", model: "remote-v35", label: "remote-v35" } } })
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("ID-1234 " + "x".repeat(200)), acceptingNext)
  out.remoteRoute = { policyWriteOk: written?.ok === true, replaced: decision.content !== undefined, request: llm.calls[0] ? { provider: llm.calls[0].provider, model: llm.calls[0].model } : null, row: rows[0]?.summariser ?? null }
}

// --- I: reserve floor: a body under the token floor is not sent to a model ---
{
  const dir = tempDir("sum-reserve")
  writeDocument(dir, summaryDoc({ reserve: 1000 }))
  const rows = []
  const llm = collectingStream()
  const host = bootHost(dir, { llmStream: llm.stream, config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const decision = await hookOf(host.hooks, "tools/post-execute").handler(execWithModel({ provider: "deepseek-official", model: "child-v35-model" }), textResult("small " + "x".repeat(200)), acceptingNext)
  out.reserveFloor = { modelCalls: llm.calls.length, row: rows[0] ? { mode: rows[0].mode, summarySkipped: rows[0].summarySkipped } : null, contentReplaced: decision.content !== undefined }
}

console.log(JSON.stringify(out, null, 2))
