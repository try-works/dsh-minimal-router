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

test("scene: models shows the local+remote catalog and the selected-model card", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(ModelsPage, { payload: fixtureModelsPayload() })
    s.expect(Locator.text("3 of 5")).toExist()
    s.expect(Locator.text("PRESSURE OK")).toExist()
    s.expect(Locator.text("ENGINE MAX —")).toExist()
    s.expect(Locator.text("Catalogue")).toExist()
    s.expect(Locator.text("Provider")).toExist()
    s.expect(Locator.text("92 / 128")).toExist()
    s.expect(Locator.text("Llama 3.3 70B")).toExist()
    s.expect(Locator.text("deepseek-v4-pro")).toExist()
    s.expect(Locator.text("main · remote")).toExist()
    s.expect(Locator.text("advisory · remote")).toExist()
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
    s.expect(Locator.text("main · remote")).toExist()
    s.expect(Locator.text("selected · remote")).toExist()
  })))
})

test("scene: routing shows the current decision, gate order, bands and escapes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(RoutingPage, { payload: fixtureRoutingPayload() })
    s.expect(Locator.text("Refactor auth tests")).toExist()
    s.expect(Locator.text("Local · Llama 3.3 70B · 54 tps")).toExist()
    s.expect(Locator.text("APPLIED")).toExist()
    // S3 acceptance: the five gates render in fixed order with source labels.
    s.expect(Locator.text("Decision order")).toExist()
    for (const gate of ["Scope", "Residency", "Headroom", "Floor", "Fallback"]) {
      s.expect(Locator.text(gate)).toExist()
    }
    for (const source of ["policy", "adapter", "derived", "router"]) {
      s.expect(Locator.text(source)).toExist()
    }
    s.expect(Locator.text("Contract limits")).toExist()
    s.expect(Locator.text("Pinned")).toExist()
    s.expect(Locator.text("Decision order")).toExist()
    s.expect(Locator.text("Residency")).toExist()
    s.expect(Locator.text("Context bands")).toExist()
    s.expect(Locator.text("4 concurrent")).toExist()
    s.expect(Locator.text("Escapes · 2 of 5 · 40%")).toExist()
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
    s.click(HtmlLocator.role("button", { name: /Search index backfill/ }))
    s.expect(Locator.text("Joined record · 14:26 · Search index backfill")).toExist()
    s.expect(Locator.text("open decision →")).toExist()
    s.click(HtmlLocator.role("button", { name: "All decisions" }))
    s.expect(Locator.text("Local decisions")).toExist()
    s.click(HtmlLocator.role("button", { name: "All gates" }))
    s.expect(Locator.text("Scope")).toExist()
    // P4 (13RU-0): the inline empty is the one state component; its T2 title
    // carries the existing sentence without the title's terminal period.
    // The inline empty state is a slotted child of PageFrame; the P4 States
    // tests assert its anatomy on TestHost. Here the filter's contract is that
    // no row survives it.
    s.expect(Locator.text("Refactor auth tests")).toBeAbsent()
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
    s.expect(Locator.text("Adapter")).toExist()
    s.expect(Locator.text("oMLX · current")).toExist()
    s.expect(Locator.text("mtplx · later")).toExist()
    s.expect(HtmlLocator.label("Admin endpoint")).toHaveValue("127.0.0.1:8000/admin/api")
    s.expect(HtmlLocator.label("Admin endpoint")).toHaveAttribute("readonly", false)
    s.expect(HtmlLocator.label("API key")).toHaveAttribute("type", "password")
    s.expect(HtmlLocator.label("API key")).toHaveAttribute("readonly", false)
    s.expect(Locator.text("Save")).toExist()
    s.expect(Locator.text("Reset")).toBeAbsent()
    s.expect(Locator.text("Test connection")).toExist()
    s.expect(Locator.text("llama-3.3-70b")).toExist()
    // Board 17RD-0: KIND / ENDPOINT / AUTH / HEALTH replace the prose status line.
    s.expect(Locator.text("kind")).toExist()
    s.expect(Locator.text("health")).toExist()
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
    const endpoint = HtmlLocator.label("Admin endpoint")
    s.expect(endpoint).toHaveAttribute("id", /.+/)
    s.expect(endpoint).toHaveAttribute("data-filled", "")
    s.expect(endpoint).toHaveValue("127.0.0.1:8000/admin/api")
    s.type(endpoint, "127.0.0.1:9000/admin/api")
    s.expect(HtmlLocator.label("Admin endpoint")).toHaveValue("127.0.0.1:9000/admin/api")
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
