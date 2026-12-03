import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlCommand } from "@effect/ui/html"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { Popover, Select } from "@effect/ui-kit"
import { AnnounceEditorState, Overview, OverviewMessage, SavePolicy } from "./Overview.ts"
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

test("scene: the scope chip is the kit Select combobox named by its hidden label", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.expect(Locator.text("LIVE")).toExist()
    // P2: the SDK ui-select chip is gone; the chip is the kit Select's combobox.
    s.expect(Locator.tag("ui-select")).toBeAbsent()
    const chip = HtmlLocator.role("combobox", { name: "Subagent scope" })
    s.expect(chip).toExist()
    s.expect(chip).toHaveAttribute("aria-haspopup", "listbox")
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    // A Scene doesn't run a child's update, so the Select's own events are
    // emitted for it (childEmit); the page side is what these tests pin.
    s.childEmit(Select, "subagentScope", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    s.expect(chip).toHaveAttribute("aria-controls", /.+/)
    s.expect(HtmlLocator.role("listbox")).toExist()
    s.expect(Locator.text("Local models only")).toExist()
    s.childEmit(Select, "subagentScope", { _tag: "Picked", value: "localOnly", reason: "item-press" })
    s.resolve(SavePolicy, OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, subagentScope: "localOnly", rev: 2 } }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    s.expect(Locator.text("local models only")).toExist()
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
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.text("Policy changed elsewhere — reopen the editor")).toExist()
  })))
})

test("scene: the main model chip is a kit Select offering the discovered models", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: fixturePolicy,
      overview: null,
      models: [{ provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }, { provider: "deepseek-official", model: "qwen-3-6-plus", label: "Qwen3.6 Plus" }],
      policyError: null
    })
    const chip = HtmlLocator.role("combobox", { name: "Main model" })
    s.expect(chip).toExist()
    s.expect(chip).toHaveAttribute("aria-haspopup", "listbox")
    s.childEmit(Select, "mainModel", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    s.expect(HtmlLocator.role("option", { name: "DeepSeek 4.1 Flash" })).toExist()
    s.expect(HtmlLocator.role("option", { name: "Qwen3.6 Plus" })).toExist()
    s.childEmit(Select, "mainModel", { _tag: "Picked", value: "qwen-3-6-plus", reason: "item-press" })
    s.resolve(SavePolicy, OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, mainModel: { provider: "deepseek-official", model: "qwen-3-6-plus", label: "Qwen3.6 Plus" }, rev: 2 } }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    s.expect(Locator.text("Qwen3.6 Plus")).toExist()
  })))
})

test("scene: the main scope chip is a kit Select with the two approved scopes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    const chip = HtmlLocator.role("combobox", { name: "Main scope" })
    s.expect(chip).toExist()
    s.childEmit(Select, "mainScope", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    s.expect(HtmlLocator.role("option", { name: "Local and remote" })).toExist()
    s.expect(HtmlLocator.role("option", { name: "Remote models only" })).toExist()
  })))
})

test("scene: the floor chip opens the kit Popover as a labelled dialog", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    const chip = HtmlLocator.role("button", { name: "Edit floorTps" })
    // P2: the chip is the Popover's trigger, so the kit owns the aria wiring.
    s.expect(chip).toHaveAttribute("aria-haspopup", "dialog")
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    s.expect(Locator.tag("dialog")).toBeAbsent()
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    const dialog = Locator.tag("dialog")
    s.expect(dialog).toExist()
    s.expect(dialog).toHaveAttribute("aria-labelledby", /.+/)
    s.expect(HtmlLocator.role("heading", { name: "Floor" })).toExist()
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
    // P2: slot occupancy is text inside the kit Meter's status line, not a second graphic.
    s.expect(Locator.text("engine — tps · floor 50 tps · headroom —% · 1 of 8 local slots used · 1 open at this context")).toExist()
    s.expect(Locator.text("session-1:1")).toExist()
    s.expect(Locator.text("local · q4 · floor")).toExist()
    s.expect(Locator.text("LIVE")).toExist()
  })))
})

test("scene: the meter's floor tick follows the policy floor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const policy = { ...fixturePolicy, floorTps: 30 }
    const s = yield* HtmlScene.make(Overview, { initialPolicy: policy, overview: null, models: [], policyError: null })
    // The floor is a tick on the meter, not a second graph: the old scale and
    // its two captions are gone (DEC-34-06 / DEC-34-11).
    s.expect(Locator.text("30 TPS FLOOR")).toBeAbsent()
    s.expect(Locator.attr("data-floor-tick", "")).toHaveAttribute("style", /30%/)
    s.expect(Locator.text("engine — tps · floor 30 tps · headroom unavailable")).toExist()
  })))
})


test("scene: the floor range input spans 0..100 and matches the label", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    const slider = HtmlLocator.role("slider", { name: /Edit floorTps/ })
    s.expect(slider).toHaveAttribute("min", "0")
    s.expect(slider).toHaveAttribute("max", "100")
    // The committed floor is 50; the control and the label agree on it.
    s.expect(Locator.text("50 tps")).toExist()
  })))
})

test("scene: Escape, outside press and focus return belong to the kit Popover, not the page", async () => {
  // The kit's Popover owns dismissal and focus in its Dialog mount, which a
  // TestHost does not run. So the unit contract is ownership: the page carries
  // no Escape listener, no outside-click event and no focus command, all of
  // which the pre-P2 editor implemented by hand. The behaviour itself is proven
  // on the running host (DevTools/CDP transcript in the P2 report).
  const source = readFileSync(new URL("./Overview.ts", import.meta.url), "utf8")
  assert.doesNotMatch(source, /router:close-editor/)
  assert.doesNotMatch(source, /router:editor-closed/)
  assert.doesNotMatch(source, /AnnounceEditorClosed/)
  assert.doesNotMatch(source, /onDocument\("keydown"/)
  assert.doesNotMatch(source, /\.focus\(\)/, "focus return is the kit Popover's")
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.tag("dialog")).toExist()
    // No page-level document listener exists to close it: Escape is the kit's
    // Dialog mount, and the source guard above pins that ownership.
  })))
})

test("scene: a refreshed payload keeps the open editor and its draft", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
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
    s.expect(Locator.text("engine — tps · floor 44 tps · headroom —% · 2 of 8 local slots used · 1 open at this context")).toExist()
  })))
})

test("scene: closing the editor still announces the open state the shell's refresh decision reads", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    // The kit's close part asks the page to close; the page still announces the
    // state (router:editor-state) so a Refresh keeps an open draft.
    // Cancel is drawn by the page in the popover's closure, so it is a parent
    // handler and clicking it is a parent step; the kit's own close part is
    // covered by the RequestedClose emit.
    s.click(HtmlLocator.role("button", { name: "Cancel" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.tag("dialog")).toBeAbsent()
    s.childEmit(Popover, "floorTps", { _tag: "RequestedOpen", triggerId: null, reason: "trigger-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.tag("dialog")).toExist()
    s.childEmit(Popover, "floorTps", { _tag: "RequestedClose", reason: "close-press" })
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.expect(Locator.tag("dialog")).toBeAbsent()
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
test("scene: the engine status area is the kit Meter with the approved value, floor tick and readout", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const overview = {
      headroom: { used: 0, atFloor: 3, engineMax: 8 },
      recent: [],
      staleAt: null,
      engineTps: 64.5,
      engineTpsSource: "live" as const,
      headroomRatio: 0.85
    }
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: { ...fixturePolicy, floorTps: 30 },
      overview,
      models: [],
      policyError: null
    })
    const meter = Locator.attr("role", "meter")
    s.expect(meter).toExist()
    s.expect(meter).toHaveAttribute("aria-valuemin", "0")
    s.expect(meter).toHaveAttribute("aria-valuemax", "100")
    s.expect(meter).toHaveAttribute("aria-valuenow", "64.5")
    s.expect(meter).toHaveAttribute("aria-valuetext", "64.5 tps")
    s.expect(meter).toHaveAttribute("aria-labelledby", /.+/)
    s.expect(meter).toHaveAttribute("data-floor-tps", "30")
    s.expect(meter).toHaveAttribute("data-engine-tps", "64.5")
    // The label is the kit's label part, and the mono readout is the value part.
    s.expect(Locator.text("engine status")).toExist()
    s.expect(Locator.text("64.5 tps")).toExist()
    // The indicator is 64.5% of the 0..100 scale; the floor tick sits at 30%.
    s.expect(Locator.attr("data-meter-indicator", "")).toHaveAttribute("style", /64\.5%/)
    s.expect(Locator.attr("data-floor-tick", "")).toHaveAttribute("style", /30%/)
    s.expect(
      Locator.text("engine 64.5 tps · floor 30 tps · headroom 85% · 0 of 8 local slots used · 3 open at this context")
    ).toExist()
    // One status graphic only: the native meter of the pre-P2 page is gone.
    s.expect(Locator.tag("meter")).toBeAbsent()
  })))
})

test("scene: an engine below the floor reads the danger state on the meter", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const overview = {
      headroom: { used: 2, atFloor: 3, engineMax: 8 },
      recent: [],
      staleAt: null,
      engineTps: 24,
      headroomRatio: 0.5
    }
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: { ...fixturePolicy, floorTps: 30 },
      overview,
      models: [],
      policyError: null
    })
    s.expect(Locator.attr("role", "meter")).toHaveAttribute("data-below-floor", "")
    s.expect(Locator.attr("data-meter-indicator", "")).toHaveAttribute("style", /danger/)
    s.expect(Locator.text("engine 24 tps · floor 30 tps · headroom 50% · 2 of 8 local slots used · 1 open at this context")).toExist()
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


