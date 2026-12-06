import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import {
  ActivityPage,
  EnginePage,
  EnginePageMessage,
  EngineProbe,
  EngineSave,
  EvidenceNotice,
  EvidenceStatus,
  MODELS_GAP_NOTE,
  ModelsPage,
  RoutingPage
} from "./EvidencePages.ts"
import {
  fixtureActivityPayload,
  fixtureEmptyModelsPayload,
  fixtureEnginePayload,
  fixtureModelsPayload,
  fixtureRoutingPayload
} from "./evidence.fixtures.ts"

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

// P4: a parent Scene does not expand a slotted child's tree, so a page-level
// state (EvidenceStatus inside PageFrame's content slot) is asserted on the
// full TestHost tree.
const tree = (component: any, props: any, assertTree: (root: any) => void): Promise<void> =>
  Effect.runPromise(
    Effect.scoped(Effect.gen(function*() {
      const root = yield* TestHost.mount(component, props)
      yield* TestHost.settle
      assertTree(root)
    }).pipe(Effect.provide(TestHost.layer()))) as unknown as Effect.Effect<void, never, never>
  )

test("scene: models shows the model catalog and the selected-model card", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ModelsPage, { payload: fixtureModelsPayload() })
    s.expect(Locator.text("3 of 5")).toExist()
    s.expect(Locator.text("PRESSURE OK")).toExist()
    s.expect(Locator.text("ENGINE MAX —")).toExist()
    s.expect(Locator.text("Catalogue")).toExist()
    // Run 36 (R-36-04, DEC-36-04): no engine/remote provider column. The state
    // column names the residency and the sample's provenance in mono.
    s.expect(Locator.text("Provider")).toBeAbsent()
    s.expect(Locator.text("State")).toExist()
    assert.deepEqual(
      s.all(Locator.attr("class", "router-state-cell")).map((node) => Locator.textOf(node)),
      ["resident · measured", "resident · measured", "resident · measured", "remote", "remote"]
    )
    s.expect(Locator.text("92 / 128")).toExist()
    s.expect(Locator.text("Llama 3.3 70B")).toExist()
    s.expect(Locator.text("deepseek-v4-pro")).toExist()
    s.expect(Locator.text("Advisor · remote")).toExist()
    s.expect(Locator.text("L1 controller · remote")).toExist()
    s.expect(Locator.text("selected · default")).toExist()
    s.click(HtmlLocator.role("button", { name: /Qwen3\.6 Plus/ }))
    s.expect(Locator.text("selected · resident")).toExist()
  })))
})

test("scene: models renders remote policy rows when telemetry is empty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ModelsPage, { payload: fixtureEmptyModelsPayload() })
    s.expect(Locator.text("0 of 1")).toExist()
    s.expect(Locator.text("1 remote")).toExist()
    s.expect(Locator.text("deepseek-v4-pro")).toExist()
    s.expect(Locator.text("Advisor · remote")).toExist()
    s.expect(Locator.text("selected · remote")).toExist()
  })))
})

test("scene: routing shows the model-first decision, the four gates, the skips and four escapes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload: fixtureRoutingPayload() })
    s.expect(Locator.text("Refactor auth tests")).toExist()
    // Run 36 (DEC-36-03, R-36-06): the model is always named first - never the
    // "Remote · <tps>" line whose model field was empty. Role and sample source
    // follow when the row carries them.
    s.expect(Locator.text("Llama 3.3 70B · l1 · local · 54 tps · measured")).toExist()
    s.expect(Locator.text("applied")).toExist()
    // DEC-36-08: every candidate the role chain skipped is named with its reason.
    s.expect(Locator.text("skipped: local-a below floor (12 of 30 tps)")).toExist()
    // S3 acceptance, re-pointed at Run 36: FOUR gates render in fixed order.
    s.expect(Locator.text("Decision order")).toExist()
    s.expect(Locator.attr("class", "router-gate")).toHaveCount(4)
    s.expect(Locator.attr("class", "router-step")).toHaveCount(4)
    for (const gate of ["Residency", "Headroom", "Floor", "Fallback"]) {
      s.expect(Locator.text(gate)).toExist()
    }
    s.expect(Locator.text("Scope")).toBeAbsent()
    // DEC-36-15: the Fallback gate's meaning is the role chain, not "remote".
    s.expect(Locator.text("The request goes to the next model in this role's chain.")).toExist()
    for (const source of ["adapter", "derived", "router"]) {
      s.expect(Locator.text(source)).toExist()
    }
    // Escapes are one row per gate, four now.
    s.expect(Locator.attr("class", "router-escape")).toHaveCount(4)
    s.expect(Locator.text("Contract limits")).toExist()
    s.expect(Locator.text("Pinned")).toExist()
    s.expect(Locator.text("Context bands")).toExist()
    s.expect(Locator.text("4 concurrent")).toExist()
    s.expect(Locator.text("Escapes · 2 of 5 · 40%")).toExist()
  })))
})

test("scene: routing renders a not-applied reason, the skipped candidates and a legacy scope gate by name", async () => {
  const payload = structuredClone(fixtureRoutingPayload()) as any
  payload.view.current = {
    ...payload.view.current,
    applied: false,
    notAppliedReason: "model.select unavailable",
    skips: [
      { model: "local-a", reason: "below floor (12 of 30 tps)" },
      { model: "local-b", reason: "no headroom (0.04 of 0.15)" }
    ]
  }
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload })
    // R-36-06: non-application is an integration fact with a reason; it never
    // replaces the decision and it is never called deferred.
    s.expect(Locator.text("not applied · model.select unavailable")).toExist()
    s.expect(Locator.text("deferred")).toBeAbsent()
    s.expect(Locator.text("skipped: local-b no headroom (0.04 of 0.15)")).toExist()
    s.expect(Locator.text("Decision order")).toExist()
  })))
  // DEC-36-05: a row written before Run 36 keeps the removed gate and renders
  // by name; the stepper stays four steps and claims none of them.
  const legacy = structuredClone(fixtureRoutingPayload()) as any
  legacy.view.current.gate = "scope"
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload: legacy })
    s.expect(Locator.text("scope")).toExist()
    s.expect(Locator.attr("class", "router-step")).toHaveCount(4)
    s.expect(Locator.text("Llama 3.3 70B · l1 · local · 54 tps · measured")).toExist()
  })))
})

test("scene: routing renders a no-model decision honestly, keeps the outcome, and shows a recorded ceiling in mono", async () => {
  // F-36-V3: a decision with no usable model used to render " · l1 · remote ·
  // 65 tps" - a dangling separator and no subject. The line names the state,
  // keeps the role and the speed, and the outcome still carries its reason.
  const noModel = structuredClone(fixtureRoutingPayload()) as any
  noModel.view.current = {
    ...noModel.view.current,
    model: "",
    decision: "remote",
    role: "l1",
    tpsSource: undefined,
    applied: false,
    notAppliedReason: "model.select unavailable"
  }
  noModel.evidence.telemetry.snapshot.observedTps = 65
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload: noModel })
    assert.deepEqual(
      s.all(Locator.attr("class", "router-decision-sub")).map((node) => Locator.textOf(node)),
      ["no usable model · l1 · remote · 65 tps"]
    )
    s.expect(Locator.text("no usable model · l1 · remote · 65 tps", { exact: true })).toExist()
    // The role still renders, and there is no ceiling to show on this row.
    s.expect(Locator.text("l1")).toExist()
    s.expect(Locator.attr("class", "router-decision-ceiling")).toBeAbsent()
    s.expect(Locator.text("not applied · model.select unavailable", { exact: true })).toExist()
  })))

  // R-36-10/F-36-V2: a row that recorded the concurrency ceiling renders it
  // after the decision sentence, in the mono data role.
  const withCeiling = structuredClone(fixtureRoutingPayload()) as any
  withCeiling.view.current.concurrencyCeiling = 16
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload: withCeiling })
    assert.deepEqual(
      s.all(Locator.attr("class", "router-decision-sub")).map((node) => Locator.textOf(node)),
      ["Llama 3.3 70B · l1 · local · 54 tps · measured · ceiling 16"]
    )
    assert.deepEqual(
      s.all(Locator.attr("class", "router-decision-ceiling")).map((node) => Locator.textOf(node)),
      [" · ceiling 16"]
    )
  })))
})

test("scene: activity filters the ledger, pages and joins the selected record", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ActivityPage, { payload: fixtureActivityPayload() })
    s.expect(Locator.text("Requests")).toExist()
    // S4 acceptance: the joined record explains queue/prefill/decode/outcome.
    s.expect(Locator.text("Queue")).toExist()
    s.expect(Locator.text("Prefill")).toExist()
    s.expect(Locator.text("Decode")).toExist()
    s.expect(Locator.text("oMLX join")).toExist()
    s.expect(Locator.text("join missing")).toExist()
    s.expect(Locator.text("5 rows · page 1 of 1")).toExist()
    // R-36-08 (DEC-36-12): every row carries its role; the Outcome cell names
    // the integration reason when the host could not apply the decision.
    s.expect(Locator.text("Role")).toExist()
    assert.deepEqual(
      s.all(Locator.attr("class", "router-activity-role")).map((node) => Locator.textOf(node)),
      ["l1", "l2", "l3", "l1", "unknown"]
    )
    s.expect(Locator.text("not applied · agent not ready")).toExist()
    // DEC-36-05: the pre-Run-36 row's gate renders by name, not as a blank.
    s.expect(Locator.text("scope")).toExist()
    s.click(HtmlLocator.role("button", { name: /Search index backfill/ }))
    s.expect(Locator.text("Joined record · 14:26 · Search index backfill")).toExist()
    s.expect(Locator.text("open decision →")).toExist()
    s.click(HtmlLocator.role("button", { name: "All decisions" }))
    s.expect(Locator.text("Local decisions")).toExist()
    // The gate filter cycles the four current gates (no scope chip remains).
    s.click(HtmlLocator.role("button", { name: "All gates" }))
    s.expect(Locator.text("Residency")).toExist()
    s.expect(Locator.text("0 rows")).toExist()
    // P4 (13RU-0): the inline empty is the one state component; its T2 title
    // carries the existing sentence without the title's terminal period.
    // The inline empty state is a slotted child of PageFrame; the P4 States
    // tests assert its anatomy on TestHost. Here the filter's contract is that
    // no row survives it.
    s.expect(Locator.text("Refactor auth tests")).toBeAbsent()
  })))
})

test("scene: the activity role column names an advisor and an em dash when the role is absent", async () => {
  const payload = structuredClone(fixtureActivityPayload()) as any
  payload.evidence.ledger.rows[0].role = "advisor"
  delete payload.evidence.ledger.rows[1].role
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ActivityPage, { payload })
    assert.deepEqual(
      s.all(Locator.attr("class", "router-activity-role")).map((node) => Locator.textOf(node)),
      ["advisor", "—", "l3", "l1", "unknown"]
    )
  })))
})

test("scene: activity export link carries the class and attributes the CSV rule relies on", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ActivityPage, { payload: fixtureActivityPayload() })
    const link = HtmlLocator.role("link", { name: "csv" })
    // The Scene layer has no computed-size API (happy-dom), so the 24px
    // box is verified live at 1440/390; here we pin the class the
    // .router-export { box-sizing: border-box; min-height: 24px } rule
    // targets, plus the href/download the link must keep to stay usable.
    s.expect(link).toExist()
    s.expect(link).toHaveAttribute("class", /router-export/)
    s.expect(link).toHaveAttribute("download", "router-activity.csv")
    s.expect(link).toHaveAttribute("href", /^data:text\/csv/)
  })))
})

test("scene: engine shows adapter, endpoint, masked key, models and health", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(EnginePage, { payload: fixtureEnginePayload() })
    // Run 39: the card names the active engine kind, never "Adapter".
    s.expect(Locator.text("Engine · oMLX")).toExist()
    s.expect(Locator.text("oMLX · admin API")).toExist()
    s.expect(Locator.text("oMLX · current")).toExist()
    s.expect(Locator.text("mtplx · later")).toExist()
    s.expect(HtmlLocator.label("Endpoint")).toHaveValue("127.0.0.1:8000/admin/api")
    s.expect(HtmlLocator.label("Endpoint")).toHaveAttribute("readonly", false)
    s.expect(HtmlLocator.label("API key")).toHaveAttribute("type", "password")
    s.expect(HtmlLocator.label("API key")).toHaveAttribute("readonly", false)
    s.expect(Locator.text("Save")).toExist()
    s.expect(Locator.text("Reset")).toBeAbsent()
    s.expect(Locator.text("Test connection")).toExist()
    s.expect(Locator.text("llama-3.3-70b")).toExist()
    // Board 17RD-0: KIND / ENDPOINT / AUTH / HEALTH replace the prose status line.
    s.expect(Locator.text("kind")).toExist()
    s.expect(Locator.text("health")).toExist()
    // Run 39: the memory/pressure/waiting facts render the snapshot values.
    s.expect(Locator.text("memory")).toExist()
    s.expect(Locator.text("92 / 128 GB")).toExist()
    s.expect(Locator.text("pressure")).toExist()
    s.expect(Locator.text("waiting")).toExist()
    s.expect(Locator.text("last test")).toBeAbsent()
    s.expect(Locator.text("of 3 models")).toBeAbsent()
    s.expect(Locator.text("3 resident")).toExist()
    s.click(HtmlLocator.role("button", { name: "Test connection" }))
    s.resolve(EngineProbe, EnginePageMessage.ProbeSucceeded({ status: 200, latencyMs: 8 }))
  })))
})

test("scene: the kit ListNavigation keys move the Models catalogue selection and Enter keeps it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ModelsPage, { payload: fixtureModelsPayload() })
    const first = HtmlLocator.role("button", { name: /Llama 3\.3 70B/ })
    s.expect(Locator.text("selected · default")).toExist()
    // ArrowDown moves the selected row (and the detail) without re-clicking.
    s.keydown(first, "ArrowDown")
    s.expect(Locator.text("selected · resident")).toExist()
    // Enter on the focused row keeps the joined selection: it never reverts to
    // the row that still holds DOM focus.
    s.keydown(first, "Enter")
    s.expect(Locator.text("selected · resident")).toExist()
    s.keydown(first, "End")
    s.expect(Locator.text("selected · remote")).toExist()
    s.keydown(first, "Home")
    s.expect(Locator.text("selected · default")).toExist()
  })))
})

test("scene: the kit ListNavigation keys move the Activity ledger selection and Enter keeps the joined record", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ActivityPage, { payload: fixtureActivityPayload() })
    const first = HtmlLocator.role("button", { name: /Refactor auth tests/ })
    s.expect(Locator.text("Joined record · 14:32 · Refactor auth tests")).toExist()
    s.keydown(first, "ArrowDown")
    s.expect(Locator.text("Joined record · 14:31 · Summarise incident 2481")).toExist()
    // Enter keeps the joined record the arrows just moved to.
    s.keydown(first, "Enter")
    s.expect(Locator.text("Joined record · 14:31 · Summarise incident 2481")).toExist()
    s.keydown(first, "End")
    s.expect(Locator.text("Joined record · 14:26 · Search index backfill")).toExist()
  })))
})

test("scene: the engine endpoint and API key are kit Field + Input pairs", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(EnginePage, { payload: fixtureEnginePayload() })
    // Field generates the control id and points the label at it, and reports
    // the filled state; the input carries the value and the edit message.
    const endpoint = HtmlLocator.label("Endpoint")
    s.expect(endpoint).toHaveAttribute("id", /.+/)
    s.expect(endpoint).toHaveAttribute("data-filled", "")
    s.expect(endpoint).toHaveValue("127.0.0.1:8000/admin/api")
    s.type(endpoint, "127.0.0.1:9000/admin/api")
    s.expect(HtmlLocator.label("Endpoint")).toHaveValue("127.0.0.1:9000/admin/api")
    const key = HtmlLocator.label("API key")
    s.expect(key).toHaveAttribute("type", "password")
    s.type(key, "sk-new")
    s.expect(HtmlLocator.label("API key")).toHaveValue("sk-new")
    // The save path is unchanged: the draft goes through EngineSave.
    s.click(HtmlLocator.role("button", { name: "Save" }))
    s.resolve(EngineSave, EnginePageMessage.SaveSucceeded())
    s.expect(HtmlLocator.role("button", { name: "Save" })).toExist()
  })))
})

test("scene: engine names the active kind and the memory cause on mlx-serve", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const payload = structuredClone(fixtureEnginePayload()) as any
    payload.backend.kind = "mlx-serve"
    payload.adapter.kind = "mlx-serve"
    payload.adapter.label = "mlx-serve"
    payload.adapter.adapters = [
      { id: "mlx-serve", label: "mlx-serve", current: true, enabled: true },
      { id: "mtplx", label: "mtplx", current: false, enabled: false }
    ]
    payload.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
    payload.models = payload.models.map((model: any) => ({ ...model, default: false, loaded: true }))
    const s = yield* HtmlScene.make(EnginePage, { payload })
    // Run 39: the active kind is named, and the admin API line is the cause.
    s.expect(Locator.text("Engine · mlx-serve")).toExist()
    s.expect(Locator.text("mlx-serve · HTTP API")).toExist()
    s.expect(Locator.text("admin API: not available on this engine")).toExist()
    s.expect(Locator.text("oMLX · admin API")).toBeAbsent()
    // The unavailable fields name their cause, in the muted meta role.
    s.expect(Locator.text("not exposed by mlx-serve (start it with --metrics)")).toExist()
    s.expect(Locator.text("not exposed by mlx-serve")).toExist()
    s.expect(Locator.text("mlx-serve has no queue view")).toExist()
    // mlx-serve reports the served state, not admin-API residency semantics.
    s.expect(Locator.text("served")).toExist()
    s.expect(Locator.text("default · loaded")).toBeAbsent()
    s.expect(HtmlLocator.label("Endpoint")).toExist()
    s.click(HtmlLocator.role("button", { name: "Test connection" }))
    s.resolve(EngineProbe, EnginePageMessage.ProbeSucceeded({ status: 200, latencyMs: 8 }))
  })))
})

test("scene: models names the cause of every unavailable value on mlx-serve", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const payload = structuredClone(fixtureModelsPayload()) as any
    payload.backend.kind = "mlx-serve"
    payload.view.capabilities = { fetchedAt: 1, sources: { models: true, admin: false }, advertised: 3, excluded: [] }
    payload.evidence.telemetry.snapshot = null
    payload.view.kpis.engineMax = 128
    const s = yield* HtmlScene.make(ModelsPage, { payload })
    // The note banner names what mlx-serve does and does not expose.
    s.expect(Locator.text("mlx-serve exposes models, slots and per-request speed; memory pressure and the waiting queue are not part of its API. Start the server with --metrics for memory.")).toExist()
    // The memory KPI names the cause instead of reading as zero.
    s.expect(Locator.text("not reported")).toExist()
    s.expect(Locator.text("mlx-serve reports memory only when started with --metrics")).toExist()
    // The pressure strip keeps the real ceiling and names the rest.
    s.expect(Locator.text("PRESSURE — not reported by mlx-serve")).toExist()
    s.expect(Locator.text("HEADROOM — unknown")).toExist()
    s.expect(Locator.text("ACTIVE 3 · WAITING not reported")).toExist()
    s.expect(Locator.text("ENGINE MAX 128")).toExist()
    // Rows never carry a false pin: the preferred marker is suppressed and the
    // gap cells name the cause.
    s.expect(Locator.text("· pinned")).toBeAbsent()
    // F-40-03: the row cell states the gap; the page banner states the cause once.
    s.expect(Locator.text("unknown")).toExist()
    s.expect(Locator.text(MODELS_GAP_NOTE)).toExist()
    s.expect(Locator.text("selected · default")).toBeAbsent()
    s.expect(Locator.text("selected · resident")).toExist()
  })))
})

test("scene: shared status states show copy and recovery actions", async () => {
  await tree(EvidenceStatus, { tab: "activity", state: "loading", message: "" }, (root) => {
    assert.match(root.text(), /Reading activity evidence/)
  })
  await tree(EvidenceStatus, {
    tab: "models",
    state: "empty",
    message: "Start a model in the backend, then Refresh."
  }, (root) => {
    assert.match(root.text(), /No models evidence yet/)
    assert.match(root.text(), /Open Engine/)
  })
  await tree(EvidenceStatus, {
    tab: "routing",
    state: "error",
    message: "Ledger unavailable — cached rows retained with a timestamp. Retry."
  }, (root) => {
    assert.match(root.text(), /Routing evidence is unavailable/)
    assert.match(root.text(), /Retry/)
  })
})

test("scene: the error state names the field that diverged and offers Retry", async () => {
  await tree(EvidenceStatus, {
    tab: "routing",
    state: "error",
    message: "The host answered but its evidence body did not match the shared schema.",
    field: "evidence.policy.mainModel",
    retryable: true
  }, (root) => {
    assert.match(root.text(), /Routing evidence is unavailable/)
    assert.match(root.text(), /evidence\.policy\.mainModel/)
    assert.match(root.text(), /Retry/)
  })
})

test("scene: a non-retryable error offers Reload page, not Retry, and names the field", async () => {
  await tree(EvidenceStatus, {
    tab: "routing",
    state: "error",
    message: "The host answered but its evidence body did not match the shared schema.",
    field: "evidence.policy.mainModel",
    retryable: false
  }, (root) => {
    const text = root.text()
    assert.match(text, /Reload page/)
    assert.doesNotMatch(text, /\bRetry\b/)
    assert.match(text, /evidence\.policy\.mainModel/)
    assert.match(text, /Reloading only re-reads this client bundle — if the mismatch persists, restart DSH\./)
  })
})

test("scene: routing and activity empty states use the shared wording", async () => {
  // P3 (Run 29, DEC-29-02/DEC-29-07): routing and activity reach the shared
  // EvidenceStatus empty state — the shell no longer special-cases them into
  // inline .router-empty blocks. Assert both the rendered shared wording AND
  // that RouterPage.ts no longer branches those two tabs away (a source guard
  // so the special-case cannot silently return).
  const routerSource = readFileSync(new URL("../../plugin/client/RouterPage.ts", import.meta.url), "utf8")
  assert.doesNotMatch(routerSource, /evidenceTab !== "routing" && evidenceTab !== "activity"/)
  await tree(EvidenceStatus, {
    tab: "routing",
    state: "empty",
    message: "Enable Auto routing for this session, then send a message. Each decision is written to the ledger and kept across restarts.",
    hint: "policy r7 · 5 gates · ledger 0 rows"
  }, (root) => {
    assert.match(root.text(), /No routing evidence yet/)
    assert.match(root.text(), /policy r7 · 5 gates · ledger 0 rows/)
  })
  await tree(EvidenceStatus, {
    tab: "activity",
    state: "empty",
    message: "Decisions appear here once routing records a request. History is persisted in the ledger file and survives restarts.",
    hint: "last 24 h · 0 rows · policy r7"
  }, (root) => {
    assert.match(root.text(), /No activity evidence yet/)
    assert.match(root.text(), /last 24 h · 0 rows · policy r7/)
  })
})

test("scene: shared notices label stale, offline and partial evidence", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const stale = yield* HtmlScene.make(EvidenceNotice, {
      state: "stale",
      title: "Snapshot 14:22 · stale",
      message: "Pool memory and KV may have moved. Refresh."
    })
    stale.expect(Locator.text("cached")).toExist()
    stale.expect(Locator.text("Snapshot 14:22 · stale")).toExist()
  })))
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const offline = yield* HtmlScene.make(EvidenceNotice, {
      state: "offline",
      title: "Local backend offline",
      message: "Policy only. Remote models still routable."
    })
    offline.expect(Locator.text("offline")).toExist()
    offline.expect(HtmlLocator.role("button", { name: "Open Engine" })).toExist()
  })))
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const partial = yield* HtmlScene.make(EvidenceNotice, {
      state: "partial",
      title: "Pool metrics missing",
      message: "Model list and policy loaded."
    })
    partial.expect(Locator.text("partial")).toExist()
  })))
})
test("scene: models renders modalities and the capability source strip", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const payload = structuredClone(fixtureModelsPayload()) as any
    payload.view.residents[0].inputModalities = ["text", "image"]
    payload.view.residents[0].contextWindow = 1048576
    payload.view.capabilities = {
      fetchedAt: 1,
      sources: { models: true, admin: true },
      advertised: 3,
      excluded: []
    }
    const s = yield* HtmlScene.make(ModelsPage, { payload })
    s.expect(Locator.text("text + image")).toExist()
  })))
})



test("scene: the engine adapter row names its current entry and is a labelled group", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(EnginePage, { payload: fixtureEnginePayload() })
    s.expect(Locator.attr("data-current", "true")).toExist()
    s.expect(Locator.text("current", { exact: false })).toExist()
    s.expect(Locator.attr("role", "group")).toExist()
  })))
})
test("scene: every evidence page mounts inside one shared page frame with the footer", async () => {
  // A parent's Scene shows only the slot content it passes, not the child
  // frame's own view, so the shared PageFrame is asserted on the full tree
  // TestHost renders: every tab mounts inside one frame with exactly one footer.
  const inFrame = (component: any, props: any, footers: number = 0): Effect.Effect<void, never, never> =>
    Effect.scoped(
      Effect.gen(function*() {
        const root = yield* TestHost.mount(component, props)
        yield* TestHost.settle
        assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1)
        // P3: the frame footer is actions-only; an evidence page carries no
        // status footer (DEC-34-03). D6 (P6): Engine carries the board's
        // page-bottom Test/Save cluster (17RD-0), which is actions, not status.
        assert.equal(root.all(Locator.attr("data-frame-footer", "")).length, footers)
      }).pipe(Effect.provide(TestHost.layer()))
    ) as unknown as Effect.Effect<void, never, never>
  await Effect.runPromise(inFrame(ModelsPage, { payload: fixtureModelsPayload() }))
  await Effect.runPromise(inFrame(RoutingPage, { payload: fixtureRoutingPayload() }))
  await Effect.runPromise(inFrame(ActivityPage, { payload: fixtureActivityPayload() }))
  await Effect.runPromise(inFrame(EnginePage, { payload: fixtureEnginePayload() }, 1))
  await Effect.runPromise(inFrame(EvidenceStatus, { tab: "models", state: "empty", message: "" }))
})
