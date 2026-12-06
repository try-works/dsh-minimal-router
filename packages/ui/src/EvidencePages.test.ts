import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import {
  ActivityPage,
  ActivityPageMessage,
  EnginePage,
  EnginePageMessage,
  EngineSave,
  serializeKey,
  EvidenceNotice,
  EvidenceStatus,
  GATE_COPY,
  GATE_ORDER,
  ModelsPage,
  ModelsPageMessage,
  RoutingPage,
  EvidenceContentCss,
  NO_MODEL_LABEL,
  activityCsv,
  activityKpis,
  bandRates,
  decisionCeiling,
  decisionDetail,
  decisionSkips,
  engineAdminAbsent,
  engineAdminFactLine,
  engineGapCopy,
  engineKindFact,
  engineKindLabel,
  engineMemoryFact,
  enginePayloadKind,
  enginePressureFact,
  engineStatement,
  engineWaitingFact,
  filterActivityRows,
  modelCatalog,
  modelsAdminAbsent,
  outcomeText,
  MODELS_GAP_NOTE,
  MODELS_MEMORY_GAP_SUB,
  MODELS_MEMORY_GAP_VALUE,
  ENGINE_MEMORY_GAP,
  ENGINE_PRESSURE_GAP,
  ENGINE_WAITING_GAP,
  ENGINE_FACT_NOT_CAPTURED,
  type DecisionDetailView
} from "./EvidencePages.ts"
import {
  fixtureActivityPayload,
  fixtureEmptyModelsPayload,
  fixtureEnginePayload,
  fixtureModelsPayload,
  fixtureRoutingPayload
} from "./evidence.fixtures.ts"

const filters = { window: "24h" as const, decision: "all" as const, gate: null }

test("activity csv exports exactly the filtered rows and a header", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  const lines = activityCsv(rows).split("\n")
  assert.equal(lines.length, rows.length + 1)
  // R-36-08 (DEC-36-12): the CSV shows the role for every row.
  assert.equal(
    lines[0],
    "at,requestId,decision,role,gate,model,provider,selectedModel,contextTokens,latencyMs,applied,reason"
  )
})

test("story: models starts on the selected model and picks a catalog row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(ModelsPage, { payload: fixtureModelsPayload() })
    assert.equal(s.model.selected, "Llama 3.3 70B")
    s.send(ModelsPageMessage.PickedModelRow({ id: "Qwen3.6 Plus" }))
    assert.equal(s.model.selected, "Qwen3.6 Plus")
  })))
})

test("models catalog: local residents plus the policy remote main and advisory models", () => {
  const catalog = modelCatalog(fixtureModelsPayload())
  // Run 36 (R-36-04, DEC-36-04): the engine/remote provider column is gone. The
  // state column carries the residency and the sample's provenance instead.
  assert.deepEqual(
    catalog.map((row) => [row.id, row.state, row.role, row.local]),
    [
      // F-37-48: the role label comes from the settings document, never a literal.
      ["Llama 3.3 70B", "resident · measured", "L2 workers", true],
      ["Qwen3.6 Plus", "resident · measured", "L3 assistants", true],
      ["Qwen3.7 Max", "resident · measured", "L2 workers + L3 assistants · pinned", true],
      ["deepseek-v4-pro", "remote", "Advisor · remote", false],
      ["deepseek-flash", "remote", "L1 controller · remote", false]
    ]
  )
  assert.deepEqual(
    catalog.filter((row) => row.local).map((row) => [row.id, row.tps, row.context, row.memory]),
    [
      ["Llama 3.3 70B", "54", "262k", "38.6 GB"],
      ["Qwen3.6 Plus", "48", "131k", "22.4 GB"],
      ["Qwen3.7 Max", "41", "131k", "31 GB"]
    ]
  )
})

// Run 39 (slice 4): the engine-kind naming helpers and the unavailable-value
// copy. A null never coerces to 0 or "ok"; a real 0 still renders "0".
test("engine kind helpers: the statement names the kind, never a guess", () => {
  assert.equal(engineKindLabel("omlx"), "oMLX")
  assert.equal(engineKindLabel("mlx-serve"), "mlx-serve")
  assert.equal(engineKindLabel(null), "unknown")
  assert.equal(engineKindLabel(undefined), "unknown")
  assert.equal(engineKindLabel(""), "unknown")
  assert.equal(engineKindLabel("mtplx"), "mtplx")
  assert.equal(engineStatement("omlx"), "Engine · oMLX")
  assert.equal(engineStatement("mlx-serve"), "Engine · mlx-serve")
  assert.equal(engineStatement(null), "Engine · unknown")
  assert.equal(engineStatement(undefined), "Engine · unknown")
})

test("engine kind helpers: the payload kind reads adapter, backend, then the current entry", () => {
  const omlx = structuredClone(fixtureEnginePayload()) as any
  assert.equal(enginePayloadKind(omlx), "omlx")
  const noAdapter = structuredClone(fixtureEnginePayload()) as any
  delete noAdapter.adapter.kind
  assert.equal(enginePayloadKind(noAdapter), "omlx")
  const noKindAtAll = structuredClone(fixtureEnginePayload()) as any
  delete noKindAtAll.adapter.kind
  delete noKindAtAll.backend.kind
  assert.equal(enginePayloadKind(noKindAtAll), "omlx")
  const nothing = structuredClone(fixtureEnginePayload()) as any
  delete nothing.adapter.kind
  delete nothing.backend.kind
  nothing.adapter.adapters = []
  assert.equal(enginePayloadKind(nothing), null)
})

test("engine kind helpers: the kind fact and the admin capability line", () => {
  assert.equal(engineKindFact("mlx-serve", "mlx-serve"), "mlx-serve · HTTP API")
  assert.equal(engineKindFact(null, "oMLX"), "oMLX · admin API")
  assert.equal(engineKindFact("omlx", "oMLX"), "oMLX · admin API")
  assert.equal(engineAdminFactLine(), "admin API: not available on this engine")
})

test("engine kind helpers: admin absence reads sources.admin === false only", () => {
  const absentEngine = structuredClone(fixtureEnginePayload()) as any
  assert.equal(engineAdminAbsent(absentEngine), false)
  absentEngine.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
  assert.equal(engineAdminAbsent(absentEngine), true)
  absentEngine.capabilities = { fetchedAt: 1, sources: { models: true, admin: true }, advertised: 3, excluded: [] }
  assert.equal(engineAdminAbsent(absentEngine), false)
  const absentModels = structuredClone(fixtureModelsPayload()) as any
  assert.equal(modelsAdminAbsent(absentModels), false)
  absentModels.view.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
  assert.equal(modelsAdminAbsent(absentModels), true)
  absentModels.view.capabilities = "not-a-report"
  assert.equal(modelsAdminAbsent(absentModels), false)
})

test("engine facts: null never coerces to 0 and a real 0 renders 0", () => {
  assert.equal(engineMemoryFact(null, null), ENGINE_FACT_NOT_CAPTURED)
  assert.equal(engineMemoryFact(92 * 1024 ** 3, 128 * 1024 ** 3), "92 / 128 GB")
  assert.equal(engineMemoryFact(0, 128 * 1024 ** 3), "0 / 128 GB")
  assert.equal(enginePressureFact(null), ENGINE_FACT_NOT_CAPTURED)
  assert.equal(enginePressureFact("ok"), "ok")
  assert.equal(engineWaitingFact(null), ENGINE_FACT_NOT_CAPTURED)
  assert.equal(engineWaitingFact(0), "0")
  assert.equal(engineWaitingFact(3), "3")
})

test("run 39 copy constants: the lead strings survive verbatim", () => {
  assert.equal(MODELS_GAP_NOTE, "mlx-serve exposes models, slots and per-request speed; memory pressure and the waiting queue are not part of its API. Start the server with --metrics for memory.")
  assert.equal(MODELS_MEMORY_GAP_VALUE, "not reported")
  assert.equal(MODELS_MEMORY_GAP_SUB, "mlx-serve reports memory only when started with --metrics")
  assert.equal(ENGINE_MEMORY_GAP, "not exposed by mlx-serve (start it with --metrics)")
  assert.equal(ENGINE_PRESSURE_GAP, "not exposed by mlx-serve")
  assert.equal(ENGINE_WAITING_GAP, "mlx-serve has no queue view")
  assert.equal(ENGINE_FACT_NOT_CAPTURED, "not captured")
})

test("models catalog: a gap engine names the cause in the row instead of a false pin", () => {
  const payload = structuredClone(fixtureModelsPayload()) as any
  payload.view.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
  payload.evidence.telemetry.snapshot = null
  const catalog = modelCatalog(payload)
  const llama = catalog.find((row) => row.id === "Llama 3.3 70B")
  // No pinned suffix, no preferred marker: the engine cannot report them.
  assert.ok(llama !== undefined)
  assert.equal(llama.role, "L2 workers")
  assert.equal(llama.pinned, false)
  assert.equal(llama.preferred, false)
  // F-40-03: the cell carries "unknown"; the cause is stated once on the page
  // (banner + KPI sub) instead of repeated inside every row, which wrapped.
  assert.equal(llama.context, "unknown")
  assert.equal(llama.memory, "unknown")
  assert.equal(llama.tps, "—")
})

test("models catalog: a gap engine keeps a real sample when the snapshot exists", () => {
  const payload = structuredClone(fixtureModelsPayload()) as any
  payload.view.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
  const catalog = modelCatalog(payload)
  const llama = catalog.find((row) => row.id === "Llama 3.3 70B")
  assert.ok(llama !== undefined)
  // The pin is suppressed even when the sample knows it; the real context stays.
  assert.equal(llama.context, "262k")
  assert.equal(llama.memory, "38.6 GB")
  assert.equal(llama.tps, "54")
  const qwen = catalog.find((row) => row.id === "Qwen3.7 Max")
  assert.ok(qwen !== undefined)
  assert.equal(qwen.role, "L2 workers + L3 assistants")
  assert.equal(qwen.pinned, false)
})

test("models catalog: remote policy rows render when telemetry is empty", () => {
  assert.deepEqual(
    modelCatalog(fixtureEmptyModelsPayload()).map((row) => [row.id, row.state, row.role, row.local]),
    [["deepseek-v4-pro", "remote", "Advisor · remote", false]]
  )
})

test("models catalog: the state column names the residency and the sample's provenance", () => {
  const measured = modelCatalog(fixtureModelsPayload()).find((row) => row.id === "Llama 3.3 70B")
  assert.equal(measured?.state, "resident · measured")
  // A stored (non-live) sample is the probed speed, not traffic (DEC-36-06).
  const probed = structuredClone(fixtureModelsPayload()) as any
  probed.evidence.telemetry.snapshot.observedTpsSource = "historical"
  assert.equal(
    modelCatalog(probed).find((row) => row.id === "Llama 3.3 70B")?.state,
    "resident · probe"
  )
  // No sample yet: the model is being probed, never guessed at.
  const probing = structuredClone(fixtureModelsPayload()) as any
  probing.evidence.telemetry.snapshot.models[0].tps = null
  assert.equal(
    modelCatalog(probing).find((row) => row.id === "Llama 3.3 70B")?.state,
    "probing"
  )
  // A remote row never carries a tps: no local floor can be measured there.
  const remote = modelCatalog(fixtureModelsPayload()).find((row) => row.id === "deepseek-v4-pro")
  assert.equal(remote?.state, "remote")
  assert.equal(remote?.tps, "—")
  assert.equal(remote?.tpsValue, null)
})

test("story: routing is a single read-only page and the model stays empty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(RoutingPage, { payload: fixtureRoutingPayload() })
    assert.deepEqual(s.model, {})
  })))
})

test("routing: the decision order is the four gates and there is no scope gate", () => {
  // Run 36 (DEC-36-02): residency -> headroom -> floor -> fallback. The scope
  // gate is gone from the engine, so it is gone from the order, the copy and
  // the escapes.
  assert.deepEqual([...GATE_ORDER], ["residency", "headroom", "floor", "fallback"])
  assert.equal(Object.hasOwn(GATE_COPY, "scope"), false)
  for (const gate of GATE_ORDER) assert.ok(GATE_COPY[gate], gate + " has copy")
  assert.equal(
    GATE_COPY.fallback?.meaning,
    "The request goes to the next model in this role's chain."
  )
})

test("routing: the current decision always names its model, then its role, target and sample source", () => {
  const current = fixtureRoutingPayload().view.current
  assert.ok(current !== null)
  assert.equal(decisionDetail(current, 54), "Llama 3.3 70B · l1 · local · 54 tps · measured")
  // The old line rendered "Remote · —" when the host had no model. The model is
  // always named now; role and source are only shown when the row carries them.
  assert.equal(
    decisionDetail({ ...current, role: undefined, tpsSource: undefined }, null),
    "Llama 3.3 70B · local"
  )
  assert.equal(decisionDetail(current, null), "Llama 3.3 70B · l1 · local · measured")
})

test("routing: a no-model decision names the state, keeps its role and never dangles a separator", () => {
  const current = fixtureRoutingPayload().view.current
  assert.ok(current !== null)
  // F-36-V3: the accepted no-model decision (a chain with no usable candidate)
  // carries model "" and still knows the role, the target and the speed.
  const noModel: DecisionDetailView = { ...current, model: "", decision: "remote", tpsSource: undefined }
  const detail = decisionDetail(noModel, 65)
  assert.equal(detail, "no usable model · l1 · remote · 65 tps")
  assert.equal(detail, NO_MODEL_LABEL + " · l1 · remote · 65 tps")
  // The sample's provenance still follows when the row recorded one.
  assert.equal(
    decisionDetail({ ...noModel, tpsSource: "measured" }, 65),
    "no usable model · l1 · remote · 65 tps · measured"
  )
  // The proof there is no dangling or doubled separator: every split part has
  // text, and the role is still one of them.
  assert.deepEqual(detail.split(" · "), ["no usable model", "l1", "remote", "65 tps"])
  // A whitespace-only model is the same state, not a second empty part.
  assert.equal(decisionDetail({ ...noModel, model: "   " }, 65), detail)
  // Without a role the line simply shortens - it never ends or doubles on "·".
  assert.equal(
    decisionDetail({ ...noModel, role: undefined }, null),
    "no usable model · remote"
  )
  assert.doesNotMatch(detail, /^ ·|· $| ·  · /)
  // R-36-06: the outcome is independent of the missing model - a host failure
  // still reads "not applied · <reason>".
  assert.equal(outcomeText(false, "model.select unavailable"), "not applied · model.select unavailable")
})

test("routing: a decision row that recorded the concurrency ceiling renders it in the detail, in mono", () => {
  const current = fixtureRoutingPayload().view.current
  assert.ok(current !== null)
  // A row written before the ceiling was recorded shows no ceiling fact.
  assert.equal(decisionCeiling(current), null)
  // R-36-10/F-36-V2: the headroom gate's ceiling is explainable from the row.
  const withCeiling: DecisionDetailView = { ...current, concurrencyCeiling: 16 }
  assert.equal(decisionCeiling(withCeiling), "ceiling 16")
  // A null or non-finite value is not a ceiling and is not shown.
  assert.equal(decisionCeiling({ ...current, concurrencyCeiling: null }), null)
  assert.equal(decisionCeiling({ ...current, concurrencyCeiling: Number.NaN }), null)
  // The fragment is the mono data role inside the Inter decision sentence.
  assert.match(
    EvidenceContentCss,
    /\.router-decision-ceiling \{[^}]*font-family: var\(--font-mono\)/
  )
})

test("routing: skips render as the model and the reason it was passed over", () => {
  const current = fixtureRoutingPayload().view.current
  assert.ok(current !== null)
  assert.deepEqual(decisionSkips(current), ["skipped: local-a below floor (12 of 30 tps)"])
  assert.deepEqual(decisionSkips({ ...current, skips: undefined }), [])
  assert.deepEqual(decisionSkips(null), [])
})

test("outcome copy: applied, or not applied with the reason the host recorded", () => {
  assert.equal(outcomeText(true, undefined), "applied")
  assert.equal(outcomeText(false, "agent not ready"), "not applied · agent not ready")
  assert.equal(outcomeText(false, undefined), "not applied · no reason recorded")
  assert.equal(outcomeText(null, undefined), "not applied · no reason recorded")
  // R-36-06: the removed deferred state is not a routing outcome.
  assert.doesNotMatch(outcomeText(false, undefined), /deferred/i)
})

test("evidence pages: no page or fixture names the removed deferred state", () => {
  for (const file of ["EvidencePages.ts", "evidence.fixtures.ts"] as const) {
    const text = readFileSync(new URL("./" + file, import.meta.url), "utf8")
    assert.doesNotMatch(text, /deferred/i, file + " still names the deferred state")
  }
})

test("routing bands: context bands count admitted decisions from the ledger", () => {
  const rows = fixtureRoutingPayload().evidence.ledger.rows
  assert.deepEqual(bandRates(rows), [
    { id: "0-8k", label: "0-8k", admitted: 4, total: 5 },
    { id: "8-32k", label: "8-32k", admitted: 0, total: 0 },
    { id: "32k+", label: "32k+", admitted: 0, total: 0 }
  ])
})

test("story: activity filters, pages and selects a row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(ActivityPage, { payload: fixtureActivityPayload() })
    assert.equal(s.model.window, "24h")
    assert.equal(s.model.decision, "all")
    assert.equal(s.model.gate, null)
    s.send(ActivityPageMessage.PickedActivityDecision({ decision: "remote" }))
    assert.equal(s.model.decision, "remote")
    s.send(ActivityPageMessage.PickedActivityGate({ gate: "residency" }))
    assert.equal(s.model.gate, "residency")
    s.send(ActivityPageMessage.RequestedActivityPage({ page: 2 }))
    assert.equal(s.model.page, 2)
    s.send(ActivityPageMessage.PickedActivityRow({ id: "4f85:30" }))
    assert.equal(s.model.selectedId, "4f85:30")
    s.send(ActivityPageMessage.PickedActivityWindow({ window: "all" }))
    assert.equal(s.model.window, "all")
    assert.equal(s.model.page, 1)
  })))
})

test("activity filters: decision and gate narrow the ledger rows", () => {
  const rows = fixtureActivityPayload().evidence.ledger.rows
  assert.equal(filterActivityRows(rows, filters, "2026-11-27T14:32:05.000Z").length, 5)
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, decision: "remote" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f88:c1", "4f88:9a"]
  )
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, gate: "floor" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f89:07", "4f87:5e"]
  )
  assert.deepEqual(
    filterActivityRows(rows, { ...filters, window: "all", gate: "headroom" }, "2026-11-27T14:32:05.000Z").map((row) => row.id),
    ["4f88:9a", "4f85:30"]
  )
})

test("activity kpis: counts, context tokens and median decision latency", () => {
  assert.deepEqual(activityKpis(fixtureActivityPayload().evidence.ledger.rows), {
    total: 5,
    local: 3,
    remote: 2,
    applied: 4,
    contextTokens: 6000,
    medianDecisionMs: 1200
  })
  assert.deepEqual(activityKpis([]), {
    total: 0,
    local: 0,
    remote: 0,
    applied: 0,
    contextTokens: 0,
    medianDecisionMs: 0
  })
})



test("story: the shared status and notice shells render every state", async () => {
  for (const state of ["loading", "empty", "error"] as const) {
    await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const s = yield* Story.make(EvidenceStatus, { tab: "activity", state, message: "" })
      assert.deepEqual(s.model, {})
    })))
  }
  for (const state of ["stale", "offline", "partial"] as const) {
    await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const s = yield* Story.make(EvidenceNotice, { state, title: "Title", message: "Message" })
      assert.deepEqual(s.model, {})
    })))
  }
})
test("models catalog surfaces engine modalities and context window", () => {
  const payload = structuredClone(fixtureModelsPayload()) as any
  payload.view.residents[0].inputModalities = ["text", "image"]
  payload.view.residents[0].contextWindow = 1048576
  const row = modelCatalog(payload).find((entry) => entry.id === payload.view.residents[0].id)!
  assert.equal(row.modalities, "text + image")
  assert.equal(row.contextWindow, 1048576)
})
test("story: engine save success clears pending and the error", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.UpdatedKey({ key: "sk-new" }))
    s.send(EnginePageMessage.RequestedSave())
    assert.equal(s.model.pending, true)
    s.resolve(EngineSave, EnginePageMessage.SaveSucceeded())
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, null)
  })))
})

test("story: engine save failure shows the server message", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.RequestedSave())
    s.resolve(EngineSave, EnginePageMessage.SaveFailed({ message: "invalid endpoint" }))
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "invalid endpoint")
  })))
})

test("story: keyDraft is redacted in the model", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(EnginePage, { payload: fixtureEnginePayload() })
    s.send(EnginePageMessage.UpdatedKey({ key: "sk-secret-123" }))
    assert.equal(serializeKey(s.model.keyDraft), "sk-secret-123")
    assert.equal(String(s.model.keyDraft), "<redacted>")
  })))
})

// Owner report (2026-12-05): a long model name beside a card title squeezed the
// title into "Ceilin g". The head layout must keep the title intact.
test("evidence pages: a card title is nowrap and never shrinks beside its meta", () => {
  const source = readFileSync(new URL("./EvidencePages.ts", import.meta.url), "utf8")
  assert.match(source, /\.router-card-head \.router-card-label \{[^}]*flex: 0 0 auto[^}]*white-space: nowrap/u)
  assert.match(source, /\.router-card-head \.router-card-meta \{[^}]*min-width: 0/u)
})

// The concurrency line quotes the engine ceiling the router routes against, not a
// hardcoded em dash (F-37-48 follow-up).
test("evidence pages: the concurrency line quotes the engine ceiling", () => {
  const source = readFileSync(new URL("./EvidencePages.ts", import.meta.url), "utf8")
  assert.match(source, /active · limit \$\{Number\.isFinite\(snapshot\.engineMax\)/u)
})

// Run 40 F-40-01: the layout gate found that a loading/empty/error surface had no
// .page-body, so it sat outside the page grid every other tab uses and no layout
// check could measure it. A status page is still a page.
test("status page keeps the page body every page shares", () => {
  // The layout gate (scripts/layout-check.mjs) requires .page-body inside the active
  // tab wrapper for every page that is not Overview or Engine. The status surface is
  // also a page, so it must carry the same grid. Story exposes no markup accessor in
  // this snapshot, so the invariant is asserted on the render source itself.
  const source = readFileSync(new URL("./EvidencePages.ts", import.meta.url), "utf8")
  const index = source.indexOf('key: "evidence-state",')
  assert.ok(index > 0, "the status surface exists")
  const around = source.slice(Math.max(0, index - 900), index)
  assert.match(around, /h\.div\.class\("page-body"\)\.children\(/u,
    "the status surface is wrapped in .page-body, like every other page")
})

// F-40-05 (found by visual verification): the gap copy was hard-coded to mlx-serve, so
// an oMLX engine with an unreachable admin API also read "not exposed by mlx-serve" -
// naming a different engine than the one connected.
test("gap copy follows the connected engine, never a fixed label", () => {
  const mlx = engineGapCopy("mlx-serve")
  assert.match(mlx.memory, /not exposed by mlx-serve \(start it with --metrics\)/u)
  assert.match(mlx.waiting, /mlx-serve has no queue view/u)
  assert.equal(mlx.adminLine, "admin API: not available on this engine")

  const omlx = engineGapCopy("omlx")
  assert.doesNotMatch(omlx.memory, /mlx-serve/u, "an oMLX engine never names mlx-serve")
  assert.match(omlx.memory, /oMLX admin API is unreachable/u)
  assert.equal(omlx.adminLine, "admin API: unreachable")

  const unknown = engineGapCopy(null)
  assert.equal(unknown.memory, "not reported")
  assert.equal(unknown.adminLine, "admin API: not reported")
})
