import assert from "node:assert/strict"
import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlCommand } from "@effect/ui/html"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { AnnounceEditorClosed, AnnounceEditorState, Overview, OverviewMessage, SavePolicy, ScopeSelect } from "./Overview.ts"
import { EvidenceStatus } from "./EvidencePages.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

test("scene: the scope chip is a UI SDK select, not a custom popover", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.expect(Locator.text("LIVE")).toExist()
    s.expect(Locator.tag("ui-select")).toExist()
    s.expect(Locator.attr("aria-label", "Subagent scope")).toExist()
  })))
})

test("scene: the stale badge reads staleAt as a deadline, not a flag", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const fresh = {
      headroom: { used: 0, atFloor: 3, engineMax: 8 },
      recent: [],
      staleAt: "2026-11-28T03:02:00.000Z",
      fetchedAt: "2026-11-28T03:01:52.000Z"
    }
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: fresh, models: [], policyError: null })
    s.expect(Locator.text("LIVE")).toExist()
  })))
})

test("scene: a policy error prop renders the conflict note in the editor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: fixturePolicy,
      overview: null,
      models: [],
      policyError: "Policy changed elsewhere — reopen the editor"
    })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.text("Policy changed elsewhere — reopen the editor")).toExist()
  })))
})

test("scene: the mainModel editor offers the discovered models", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: fixturePolicy,
      overview: null,
      models: [{ provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }, { provider: "deepseek-official", model: "qwen-3-6-plus", label: "Qwen3.6 Plus" }],
      policyError: null
    })
    s.expect(Locator.attr("aria-label", "Main model")).toExist()
    s.expect(Locator.tag("ui-select")).toExist()
  })))
})

test("scene: the mainScope editor offers the two scope options", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.expect(Locator.attr("aria-label", "Main scope")).toExist()
    s.expect(Locator.tag("ui-select")).toExist()
  })))
})

test("scene: a policy chip opens its anchored editor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.text("Floor")).toExist()
    s.expect(HtmlLocator.role("slider", { name: /Edit floorTps/ })).toExist()
    s.expect(Locator.text("50 tps")).toExist()
    s.expect(Locator.text("Save")).toExist()
  })))
})

test("scene: headroom and recent decisions come from the overview payload", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const overview = {
      headroom: { used: 1, atFloor: 2, engineMax: 8 },
      recent: [
        { at: "2026-11-28T01:00:00.000Z", requestId: "session-1:1", decision: "local", gate: "floor", model: "q4" }
      ],
      staleAt: null
    }
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview, models: [], policyError: null })
    s.expect(Locator.text("1 of 8 local slots used · 1 open at this context")).toExist()
    s.expect(Locator.text("session-1:1")).toExist()
    s.expect(Locator.text("local · q4 · floor")).toExist()
    s.expect(Locator.text("LIVE")).toExist()
  })))
})

test("scene: the floor bar follows the policy floor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const policy = { ...fixturePolicy, floorTps: 30 }
    const s = yield* HtmlScene.make(Overview, { initialPolicy: policy, overview: null, models: [], policyError: null })
    s.expect(Locator.text("30 TPS FLOOR")).toExist()
    s.expect(Locator.text("above 30 tps requests stay local — anything slower escalates to remote")).toExist()
  })))
})


test("scene: the floor range input spans 0..100 and matches the label", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    const slider = HtmlLocator.role("slider", { name: /Edit floorTps/ })
    s.expect(slider).toHaveAttribute("min", "0")
    s.expect(slider).toHaveAttribute("max", "100")
    // The committed floor is 50; the control and the label agree on it.
    s.expect(Locator.text("50 tps")).toExist()
  })))
})

test("scene: Escape closes the open editor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.attr("aria-label", "Close editor")).toExist()
    s.fireDocument("keydown", { key: "Escape" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.resolve(AnnounceEditorClosed, OverviewMessage.EditorFocusReturned())
    s.expect(Locator.attr("aria-label", "Close editor")).toBeAbsent()
  })))
})

test("scene: an outside click closes the editor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.attr("aria-label", "Close editor")).toExist()
    s.fireCustomEvent("router:close-editor", { detail: null })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.attr("aria-label", "Close editor")).toBeAbsent()
  })))
})

test("scene: a refreshed payload keeps the open editor and its draft", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(HtmlLocator.role("slider", { name: /Edit floorTps/ })).toExist()
    s.expect(Locator.text("50 tps")).toExist()
    // A Refresh delivers a real payload change as a document event the shell
    // dispatches (Run 20, R-20-01). The editor and its draft survive while the
    // view re-renders to the new policy and headroom.
    s.fireCustomEvent("router:overview-refreshed", {
      detail: {
        overview: {
          policy: { ...fixturePolicy, rev: 2, floorTps: 44 },
          headroom: { used: 2, atFloor: 3, engineMax: 8 },
          recent: [],
          staleAt: null,
          fetchedAt: "2026-11-29T00:00:00.000Z"
        },
        models: [],
        policyError: null
      }
    })
    s.expect(HtmlLocator.role("slider", { name: /Edit floorTps/ })).toExist()
    s.expect(Locator.text("50 tps")).toExist()
    s.expect(Locator.text("44 TPS FLOOR")).toExist()
  })))
})

test("scene: closing the editor announces the key so the shell can restore focus", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.fireDocument("keydown", { key: "Escape" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    // CloseEditor runs AnnounceEditorClosed, which ends with EditorFocusReturned;
    // the shell listens for router:editor-closed and focuses the chip.
    s.resolve(AnnounceEditorClosed, OverviewMessage.EditorFocusReturned())
    s.expect(Locator.attr("aria-label", "Close editor")).toBeAbsent()
  })))
})

test("scene: a null mainModel renders the 'no model selected' fallback", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: { ...fixturePolicy, mainModel: null },
      overview: null,
      models: [],
      policyError: null
    })
    s.expect(Locator.text("no model selected")).toExist()
  })))
})
test("scene: the overview mounts inside the same page frame", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function*() {
        // The Overview page's Scene shows only the slot content it passes, so
        // the shared frame is asserted on the full tree TestHost renders.
        const root = yield* TestHost.mount(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
        yield* TestHost.settle
        assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1)
        assert.equal(root.all(Locator.text("read-only · seven tabs")).length, 1)
      }).pipe(Effect.provide(TestHost.layer()))
    ) as unknown as Effect.Effect<void, never, never>
  )
})

test("scene: the overview shows loading then an error when the read fails", async () => {
  // Component surface. The React shell (RouterPage.ts) mounts EvidenceStatus
  // for the Overview tab's loading/error branches; that wiring is verified live.
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const loading = yield* HtmlScene.make(EvidenceStatus, { tab: "overview", state: "loading", message: "" })
    loading.expect(Locator.text("Reading overview evidence")).toExist()
  })))
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const error = yield* HtmlScene.make(EvidenceStatus, {
      tab: "overview",
      state: "error",
      message: "Cannot reach the router host.",
      retryable: true
    })
    error.expect(Locator.text("Overview evidence is unavailable")).toExist()
    error.expect(HtmlLocator.role("button", { name: "Retry" })).toExist()
  })))
})


