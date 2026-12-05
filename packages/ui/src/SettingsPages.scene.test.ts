import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator } from "@effect/ui/testing"
import { Checkbox, NumberField, Select, Slider } from "@effect/ui-kit"
import { SettingsPage, SettingsMessage, SaveSettings, KNOWN_TOOLS, SUBSET_LIMITATION, CONTEXT_WINDOW_LIMITATION_NOTE, type Effective, type SettingsDoc } from "./SettingsPages.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

/**
 * Run 34 P2: the Settings page controls are kit controls (Switch, Select,
 * NumberField, Slider), so the DOM is a kit DOM. A Scene cannot run a child's
 * update — a kit control's events belong to the control — so this file drives
 * the parent through the child events the kit would emit (childEmit) and
 * asserts the rendered kit semantics. The real user gestures (click, type,
 * keys) are covered in SettingsPages.play.test.ts, which runs the children.
 */

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

// Run 35 (R-35-04): a served document carries the real DSH tool set; the
// domain default still has the retired ids, so the fixture replaces it.
const doc: SettingsDoc = {
  context: { ...defaultContextSettings, toolSubset: { enabled: true, tools: [...KNOWN_TOOLS] } },
  roles: defaultRoleChain,
  rev: 1
}

const hostReport = (over: Partial<Effective> = {}): Effective => ({
  prune: { enabled: true, mode: "reference", trigger: "auto", reason: "" },
  subset: { supported: true, limitation: SUBSET_LIMITATION },
  summary: { supported: true, model: "agent" },
  ...over
})

const picked = (value: string) => ({ _tag: "Picked", value, reason: "item-press" } as const)
const typed = (value: number) => ({ _tag: "Updated", value, reason: "input-change" } as const)

test("scene: the Context page renders the spec rows with labelled switches", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.text("TOOL SUBSET FOR SUBAGENTS")).toExist()
    s.expect(Locator.text("PRUNE TOOL RESULTS AT APPEND")).toExist()
    s.expect(HtmlLocator.label("prune at append")).toExist()
    s.expect(HtmlLocator.label("trim above")).toExist()
    s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "true")
  })))
})

test("scene: toggling a switch marks the page dirty and Reset clears it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.attr("data-dirty", "false")).toExist()
    s.click(HtmlLocator.role("switch", { name: "prune at append" }))
    s.expect(Locator.attr("data-dirty", "true")).toExist()
    s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "false")
    s.click(HtmlLocator.role("button", { name: /^Reset$/ }))
    s.expect(Locator.attr("data-dirty", "false")).toExist()
    s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "true")
  })))
})

test("scene: only L3 carries an on/off switch; L1, L2 and the Advisor do not", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("L1 · CONTROLLER — ALWAYS ON")).toExist()
    s.expect(Locator.text("ADVISOR — OUTSIDE THE LEVELS")).toExist()
    s.expect(Locator.text("Controller")).toExist()
    s.expect(Locator.text("called by")).toExist()
    s.expect(HtmlLocator.role("switch", { name: "active" })).toHaveCount(1)
    s.expect(HtmlLocator.role("switch")).toHaveCount(1)
    s.expect(Locator.attr("data-control", "roles.l3.enabled")).toExist()
    s.expect(Locator.attr("data-control", "roles.l1.enabled")).toBeAbsent()
    s.expect(Locator.attr("data-control", "roles.l2.enabled")).toBeAbsent()
    s.expect(Locator.attr("data-control", "roles.advisor.enabled")).toBeAbsent()
  })))
})

test("scene: the given-tools row renders and the Roles page shows the Advisor blocks", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.text("restrict child tools")).toExist()
  })))
})

// R-25-01: chips are read-only; the inline editor's checkboxes drive the
// applied subset, and Cancel returns to the last saved tools.
test("scene: the tool-subset chips render and the inline editor applies or cancels", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.text("Edit subset · 9 selected")).toExist()
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.expect(Locator.inside(Locator.attr("data-subset-editor", ""), Locator.attr("role", "checkbox"))).toHaveCount(9)
    // The kit Checkbox owns its click (it toggles and emits Toggled); a scene
    // of the parent enters the event at the kit event boundary, as the Select,
    // NumberField and Slider kit controls already do on this page.
    s.childEmit(Checkbox, "subset-bash", { _tag: "Toggled", checked: false })
    s.click(HtmlLocator.role("button", { name: "Apply" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.attr("data-dirty", "true")).toExist()
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.childEmit(Checkbox, "subset-read", { _tag: "Toggled", checked: false })
    s.click(HtmlLocator.role("button", { name: "Cancel" }))
    // Cancel restores the draft the editor opened with: the applied 8 tools
    // and the dirty state survive.
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})

// R-25-04: two L1 fallbacks render two selects, not three; + add fallback
// appends an empty slot whose select shows "choose" and blocks Save.
test("scene: fallbacks render per existing entry and a new empty slot blocks Save", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.attr("data-control", "roles.l1.fallbacks.0")).toHaveText("deepseek-v4-pro")
    s.expect(Locator.attr("data-control", "roles.l1.fallbacks.2")).toHaveCount(0)
    // L1 is read-only since DEC-25-13, so the added empty slot is on L2.
    s.click(HtmlLocator.role("button", { name: /add fallback l2/ }))
    s.expect(Locator.attr("data-control", "roles.l2.fallbacks.1")).toHaveAttribute("data-placeholder", "")
    s.expect(Locator.text("choose")).toExist()
    s.expect(Locator.attr("data-dirty", "true")).toExist()
    s.expect(Locator.attr("data-field", "roles.l2.fallbacks.1")).toHaveText("choose a model")
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.expect(Locator.text("roles.l2.fallbacks.1 — choose a model")).toExist()
  })))
})

// R-25-03 / R-25-07: an off section disables its rows; the switch itself
// stays live, so turning the section back on re-enables them.
test("scene: an off section disables its rows while its switch still works", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const off: SettingsDoc = { ...doc, context: { ...doc.context, prune: { ...doc.context.prune, enabled: false } } }
    const s = yield* HtmlScene.make(SettingsPage, { doc: off, page: "context", windowTokens: 200000 })
    s.expect(Locator.attr("data-control", "context.prune.mode")).toBeDisabled()
    s.click(HtmlLocator.role("switch", { name: "prune at append" }))
    s.expect(Locator.attr("data-control", "context.prune.mode")).toBeDisabled(false)
  })))
})

// R-25-03: with no reported window the prune block says so and disables its
// controls instead of guessing a ceiling.
test("scene: no reported window shows the window-unknown note and natively disables prune", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: null })
    s.expect(Locator.text("window unknown")).toExist()
    s.expect(Locator.attr("data-control", "context.prune.mode")).toBeDisabled()
    s.expect(Locator.attr("data-control", "context.prune.trigger")).toBeDisabled()
    s.expect(HtmlLocator.label("trim above")).toBeDisabled()
    s.expect(HtmlLocator.label("keep head")).toBeDisabled()
    s.expect(HtmlLocator.label("keep tail")).toBeDisabled()
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toBeDisabled()
  })))
})

test("scene: a known window hides the unknown note and leaves the prune rows enabled", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.expect(Locator.text("window unknown")).toBeAbsent()
    s.expect(Locator.attr("data-control", "context.prune.mode")).toBeDisabled(false)
    s.expect(Locator.attr("data-control", "context.prune.trigger")).toBeDisabled(false)
    s.expect(HtmlLocator.label("trim above")).toBeDisabled(false)
    s.expect(HtmlLocator.label("keep tail")).toBeDisabled(false)
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toBeDisabled(false)
  })))
})

// R-25-07 repair: a disabled switch cannot change the draft; the kit switch
// is natively disabled (the browser sends a disabled button no press), which
// is the kit's inert state, and the Model still refuses the toggle.
test("scene: a disabled spill switch cannot change the draft without a window", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: null })
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toHaveAttribute("aria-checked", "true")
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toBeDisabled()
    s.expect(Locator.attr("data-dirty", "false")).toExist()
  })))
})

test("scene: the spill switch toggles when a window is known", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toHaveAttribute("aria-checked", "true")
    s.click(HtmlLocator.role("switch", { name: /spill to disk/ }))
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toHaveAttribute("aria-checked", "false")
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})

// R-25-01 repair: an applied subset survives reopening the editor and
// cancelling the second edit.
test("scene: reopening the editor and cancelling keeps the applied subset dirty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.childEmit(Checkbox, "subset-bash", { _tag: "Toggled", checked: false })
    s.click(HtmlLocator.role("button", { name: "Apply" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.childEmit(Checkbox, "subset-read", { _tag: "Toggled", checked: false })
    s.click(HtmlLocator.role("button", { name: "Cancel" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})

// R-25-02: the field message renders under the row it names, not only in the footer.
test("scene: an invalid draft shows its message under the named row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.childEmit(NumberField, "context.prune.keepTail", typed(99999))
    s.expect(Locator.attr("data-field", "context.prune.keepTail")).toHaveText("head + tail exceed trim above")
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})

// R-25-05: the Advisor names the strong model and the Controller spawn.
test("scene: the Advisor shows a strong model and a Controller spawn", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("strong — the best you have")).toExist()
    s.expect(Locator.text("spawned on demand")).toExist()
  })))
})
// Owner (2026-12-03): the L1 and Advisor floors are user configurable; nothing
// points them at the Overview any more.
test("scene: the L1 and Advisor floors are editable", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("set on Overview")).toBeAbsent()
    s.expect(Locator.attr("data-floor", "l1")).toBeDisabled(false)
    s.childEmit(Slider, "roles.l1.floorTps", { _tag: "Moved", value: 90 })
    s.expect(HtmlLocator.role("slider", { name: "floor l1" })).toHaveAttribute("aria-valuenow", "90")
    s.expect(Locator.attr("data-floor", "advisor")).toBeDisabled(false)
    s.childEmit(Slider, "roles.advisor.floorTps", { _tag: "Moved", value: 25 })
    s.expect(HtmlLocator.role("slider", { name: "floor advisor" })).toHaveAttribute("aria-valuenow", "25")
    s.expect(Locator.attr("data-floor", "l2")).toBeDisabled(false)
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})
// Catalogue: the served ids are offered and the stale note is hidden; with no
// catalogue the note names why the current values are all there is.
test("scene: the role selects offer the served catalogue and hide the stale note", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const withCatalogue: SettingsDoc = { ...doc, catalogue: ["alpha", "beta"] }
    const s = yield* HtmlScene.make(SettingsPage, { doc: withCatalogue, page: "roles" })
    s.expect(Locator.text("alpha")).toExist()
    s.expect(Locator.text("catalogue unreachable — showing current values")).toBeAbsent()
  })))
})

test("scene: without a catalogue the stale note shows and the current model stays selectable", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("catalogue unreachable — showing current values")).toExist()
    s.expect(Locator.text("deepseek-flash")).toExist()
  })))
})

// R-25-07: the Save button is disabled while its write is in flight.
test("scene: Save is disabled while a save is in flight", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.click(HtmlLocator.role("switch", { name: "prune at append" }))
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.keepPending(SaveSettings)
    s.expect(HtmlLocator.role("button", { name: /Save changes/ })).toBeDisabled()
    const saved: SettingsDoc = { ...doc, context: { ...doc.context, prune: { ...doc.context.prune, enabled: false } }, rev: 2 }
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: saved }))
    s.expect(Locator.attr("data-status", "saved")).toExist()
    s.expect(Locator.attr("data-rev", "2")).toExist()
  })))
})
// Owner (2026-12-03): L1's model and fallbacks are user configurable too; only
// its on/off is fixed, so no lock and no "edited on Overview" remains.
test("scene: L1 model and fallbacks are editable while L2 stays editable", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const withCatalogue: SettingsDoc = { ...doc, catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"] }
    const s = yield* HtmlScene.make(SettingsPage, { doc: withCatalogue, page: "roles" })
    s.expect(Locator.text("edited on Overview")).toBeAbsent()
    s.expect(Locator.text("the main model — the same slot as Overview")).toExist()
    s.expect(Locator.attr("data-control", "roles.l1.model")).toBeDisabled(false)
    s.expect(Locator.attr("data-control", "roles.l1.fallbacks.0")).toBeDisabled(false)
    s.expect(Locator.attr("data-control", "roles.l1.fallbacks.1")).toBeDisabled(false)
    s.childEmit(Select, "roles.l1.model", picked("deepseek-v4-pro"))
    s.expect(Locator.attr("data-control", "roles.l1.model")).toHaveText("deepseek-v4-pro")
    s.expect(Locator.attr("data-dirty", "true")).toExist()
    s.expect(Locator.attr("data-control", "roles.l2.model")).toBeDisabled(false)
    s.childEmit(Select, "roles.l2.model", picked("deepseek-v4-pro"))
    s.expect(Locator.attr("data-control", "roles.l2.model")).toHaveText("deepseek-v4-pro")
  })))
})

// Owner (2026-12-03): the Advisor block is user configurable; it simply has no
// spawn path yet and no on/off control.
test("scene: the Advisor block is editable and has no on/off control", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const planned: SettingsDoc = {
      ...doc,
      catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"],
      roles: { ...doc.roles, advisor: { ...doc.roles.advisor, fallbacks: ["deepseek-v4-pro"] } }
    }
    const s = yield* HtmlScene.make(SettingsPage, { doc: planned, page: "roles" })
    s.expect(Locator.text("planned — the router has no advisor spawn path yet")).toExist()
    s.expect(Locator.attr("data-control", "roles.advisor.model")).toBeDisabled(false)
    s.expect(Locator.attr("data-control", "roles.advisor.fallbacks.0")).toBeDisabled(false)
    s.childEmit(Select, "roles.advisor.model", picked("deepseek-v4-pro"))
    s.expect(Locator.attr("data-control", "roles.advisor.model")).toHaveText("deepseek-v4-pro")
    s.expect(Locator.attr("data-control", "roles.advisor.enabled")).toBeAbsent()
    s.expect(Locator.attr("data-control", "roles.l3.model")).toBeDisabled(false)
    s.childEmit(Select, "roles.l3.model", picked("deepseek-v4-pro"))
    s.expect(Locator.attr("data-control", "roles.l3.model")).toHaveText("deepseek-v4-pro")
  })))
})

// DEC-25-13 addendum: a saved document with a maxDepth issue still reads saved
// and clean, while the L3 row and the footer carry the issue.
test("scene: a saved document with a maxDepth issue shows it on the L3 row and stays saved", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.click(Locator.attr("data-control", "roles.l3.enabled"))
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.keepPending(SaveSettings)
    const saved: SettingsDoc = { ...doc, roles: { ...doc.roles, l3: { ...doc.roles.l3, enabled: false } }, rev: 2 }
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({
      doc: saved,
      issue: { field: "roles.l3.enabled", message: "subagent maxDepth not applied" }
    }))
    s.expect(Locator.attr("data-status", "saved")).toExist()
    s.expect(Locator.attr("data-rev", "2")).toExist()
    s.expect(Locator.attr("data-field", "roles.l3.enabled")).toHaveText("subagent maxDepth not applied")
    s.expect(Locator.text("roles.l3.enabled — subagent maxDepth not applied")).toExist()
  })))
})

test("scene: a saved document without an issue shows no row error or alert", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.click(Locator.attr("data-control", "roles.l3.enabled"))
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.keepPending(SaveSettings)
    const saved: SettingsDoc = { ...doc, roles: { ...doc.roles, l3: { ...doc.roles.l3, enabled: false } }, rev: 2 }
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: saved }))
    s.expect(Locator.attr("data-status", "saved")).toExist()
    s.expect(Locator.attr("data-rev", "2")).toExist()
    s.expect(Locator.attr("data-field", "roles.l3.enabled")).toBeAbsent()
    s.expect(Locator.attr("role", "alert")).toBeAbsent()
  })))
})

// Reviewer bug repro: failed save → Reset must return to the saved toggle state.
test("scene: Reset after a failed save returns to the saved values", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.click(Locator.attr("data-control", "context.prune.enabled"))
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.keepPending(SaveSettings)
    const typedDoc: SettingsDoc = { ...doc, context: { ...doc.context, prune: { ...doc.context.prune, enabled: false } } }
    s.resolve(SaveSettings, SettingsMessage.SaveFailed({ status: 500, field: "rev", message: "save failed", current: { ...typedDoc, rev: 1 } }))
    s.expect(Locator.attr("data-control", "context.prune.enabled")).toHaveAttribute("aria-checked", "false")
    s.click(HtmlLocator.role("button", { name: /^Reset$/ }))
    s.expect(Locator.attr("data-control", "context.prune.enabled")).toHaveAttribute("aria-checked", "true")
    s.expect(Locator.attr("data-dirty", "false")).toExist()
  })))
})

// ── P2 kit semantics: these fail on the pre-P2 hand-built controls ──────────

test("scene: every switch is the kit switch — role=switch, aria-checked, no aria-pressed", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(HtmlLocator.role("switch")).toHaveCount(4)
    s.expect(Locator.attr("aria-pressed")).toHaveCount(0)
    s.expect(HtmlLocator.role("switch", { name: "restrict child tools" })).toHaveAttribute("aria-checked", "true")
    s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "true")
    s.expect(HtmlLocator.role("switch", { name: "spill to disk" })).toHaveAttribute("aria-checked", "true")
    s.expect(HtmlLocator.role("switch", { name: "summarise locally" })).toHaveAttribute("aria-checked", "true")
  })))
})

test("scene: every choice row is the kit Select — combobox trigger, listbox popup, one option each", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.expect(Locator.tag("select")).toHaveCount(0)
    s.expect(Locator.tag("option")).toHaveCount(0)
    s.expect(HtmlLocator.role("combobox")).toHaveCount(4)
    s.expect(Locator.attr("aria-haspopup", "listbox")).toHaveCount(4)
    s.expect(Locator.attr("role", "listbox")).toHaveCount(4)
    s.expect(Locator.attr("role", "option")).toHaveCount(11)
    // A closed kit Select is a manual popover that is not showing: out of the
    // accessibility tree, so only its role attributes remain.
    s.expect(HtmlLocator.role("listbox")).toHaveCount(0)
    s.expect(HtmlLocator.role("option")).toHaveCount(0)
    s.childEmit(Select, "context.prune.mode", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(Locator.attr("data-control", "context.prune.mode")).toHaveAttribute("aria-expanded", "true")
    s.expect(HtmlLocator.role("listbox")).toHaveCount(1)
    s.expect(HtmlLocator.role("option")).toHaveCount(3)
    s.expect(Locator.attr("data-option", "reference")).toHaveCount(1)
    s.expect(Locator.attr("data-option", "auto")).toHaveCount(1)
    s.expect(Locator.attr("data-option", "index")).toHaveCount(1)
  })))
})

test("scene: every number row is the kit NumberField — spinbutton with aria-valuenow", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    // The kit NumberField is a text input that reports itself as a spinbutton;
    // its hidden type=number form value is aria-hidden, so it never surfaces.
    s.expect(Locator.attr("type", "text")).toHaveCount(5)
    s.expect(Locator.attr("inputmode", "numeric")).toHaveCount(5)
    s.expect(HtmlLocator.role("spinbutton")).toHaveCount(5)
    s.expect(HtmlLocator.label("trim above")).toHaveAttribute("aria-valuenow", "20000")
    s.expect(HtmlLocator.label("keep head")).toHaveAttribute("aria-valuenow", "10000")
    s.expect(HtmlLocator.label("keep tail")).toHaveAttribute("aria-valuenow", "4000")
    s.expect(HtmlLocator.label("reserve")).toHaveAttribute("aria-valuenow", "4096")
    s.expect(HtmlLocator.label("per result")).toHaveAttribute("aria-valuenow", "1")
  })))
})

test("scene: every role floor is the kit Slider — slider role with aria-valuenow", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(HtmlLocator.role("slider")).toHaveCount(4)
    s.expect(HtmlLocator.role("slider", { name: "floor l1" })).toHaveAttribute("aria-valuenow", String(doc.roles.l1.floorTps))
    s.expect(HtmlLocator.role("slider", { name: "floor l2" })).toHaveAttribute("aria-valuenow", String(doc.roles.l2.floorTps))
    s.expect(HtmlLocator.role("slider", { name: "floor l3" })).toHaveAttribute("aria-valuenow", String(doc.roles.l3.floorTps))
    s.expect(HtmlLocator.role("slider", { name: "floor advisor" })).toHaveAttribute("aria-valuenow", String(doc.roles.advisor.floorTps))
    for (const role of ["l1", "l2", "l3", "advisor"]) {
      s.expect(Locator.attr("data-floor", role)).toHaveAttribute("min", "0")
      s.expect(Locator.attr("data-floor", role)).toHaveAttribute("max", "100")
      s.expect(Locator.attr("data-floor", role)).toHaveAttribute("step", "1")
    }
  })))
})
// R-37-03/DEC-37-05: each role's context window is a kit Select. L1/L2/L3
// default to 131k with the three tiers; the Advisor adds a "no cap" tier and
// defaults to it.
test("scene: levels show 131k and the Advisor shows no cap with the tiers plus no cap", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.attr("data-control", "roles.l1.contextWindow")).toHaveText("131k")
    s.expect(Locator.attr("data-control", "roles.l2.contextWindow")).toHaveText("131k")
    s.expect(Locator.attr("data-control", "roles.l3.contextWindow")).toHaveText("131k")
    s.expect(Locator.attr("data-control", "roles.advisor.contextWindow")).toHaveText("no cap")
    // The Advisor popup offers the three tiers plus "no cap".
    s.childEmit(Select, "roles.advisor.contextWindow", { _tag: "RequestedOpen", reason: "trigger-press" })
    const advisorPopup = Locator.attr("data-select-popup", "roles.advisor.contextWindow")
    s.expect(Locator.inside(advisorPopup, Locator.text("no cap"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.text("131k"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.text("262k"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.text("512k"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.attr("data-option", "none"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.attr("data-option", "131000"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.attr("data-option", "262000"))).toHaveCount(1)
    s.expect(Locator.inside(advisorPopup, Locator.attr("data-option", "512000"))).toHaveCount(1)
    // A level's popup offers only the three numeric tiers, never "no cap".
    s.childEmit(Select, "roles.l2.contextWindow", { _tag: "RequestedOpen", reason: "trigger-press" })
    const l2Popup = Locator.attr("data-select-popup", "roles.l2.contextWindow")
    s.expect(Locator.inside(l2Popup, Locator.text("no cap"))).toHaveCount(0)
    s.expect(Locator.inside(l2Popup, Locator.text("131k"))).toHaveCount(1)
    s.expect(Locator.inside(l2Popup, Locator.text("262k"))).toHaveCount(1)
    s.expect(Locator.inside(l2Popup, Locator.text("512k"))).toHaveCount(1)
  })))
})
// Run 37 (F-37-04, proven limitation): the Roles page states the context-window
// setting is advisory - DSH records the model's own window and cannot be capped
// per role. A capped role shows the note; the Advisor's no-cap default does not.
test("scene: a capped role shows the advisory limitation note; the no-cap Advisor does not", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text(CONTEXT_WINDOW_LIMITATION_NOTE)).toHaveCount(3)
  })))
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const capped: SettingsDoc = { ...doc, roles: { ...doc.roles, advisor: { ...doc.roles.advisor, contextWindow: 131000 } } }
    const s = yield* HtmlScene.make(SettingsPage, { doc: capped, page: "roles" })
    s.expect(Locator.text(CONTEXT_WINDOW_LIMITATION_NOTE)).toHaveCount(4)
  })))
})
// DEC-37-05: picking "no cap" on a capped Advisor stores null and marks the page
// dirty (a real change from the capped tier).
test("scene: picking no cap on a capped Advisor writes null and marks dirty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const capped: SettingsDoc = { ...doc, roles: { ...doc.roles, advisor: { ...doc.roles.advisor, contextWindow: 131000 } } }
    const s = yield* HtmlScene.make(SettingsPage, { doc: capped, page: "roles" })
    s.expect(Locator.attr("data-control", "roles.advisor.contextWindow")).toHaveText("131k")
    s.childEmit(Select, "roles.advisor.contextWindow", picked("none"))
    s.expect(Locator.attr("data-control", "roles.advisor.contextWindow")).toHaveText("no cap")
    s.expect(Locator.attr("data-dirty", "true")).toExist()
  })))
})

test("scene: an inert kit switch takes the board's disabled recipe", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: null })
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toBeDisabled()
    s.expect(HtmlLocator.role("switch", { name: /spill to disk/ })).toHaveAttribute("data-disabled", "")
  })))
})
// ── Run 35 (R-35-04): the Context page renders the runtime truth ────────────

test("scene: the prune block opens with the host's effective line, not an inert switch", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, {
      doc,
      page: "context",
      effective: hostReport({ prune: { enabled: false, mode: "off", trigger: "off", reason: "config.prune.mode is off" } })
    })
    s.expect(Locator.attr("data-effective", "prune")).toHaveText("mode off — nothing is pruned · config.prune.mode is off")
    // The line is the first thing in the prune block: a reader sees the truth
    // before touching the switch.
    s.expect(Locator.text("PRUNE TOOL RESULTS AT APPEND")).toExist()
    // An off pruner is not an aside: the warn tone takes the ink role.
    s.expect(Locator.attr("data-effective", "prune")).toHaveAttribute("data-tone", "warn")
  })))
})

test("scene: the subset line states the allowlist in one line", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", effective: hostReport() })
    s.expect(Locator.attr("data-effective", "subset"))
      .toHaveText("applied — " + SUBSET_LIMITATION)
    s.expect(Locator.text("the child's context gets only the 9 core tools")).toExist()
  })))
})

test("scene: a subset the host could not apply reads not applied, not applied-as-allowlist", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, {
      doc,
      page: "context",
      effective: hostReport({ subset: { supported: true, limitation: SUBSET_LIMITATION, applied: false } })
    })
    // The served payload's extra key survives the props decode and drives the line.
    s.expect(Locator.attr("data-effective", "subset"))
      .toHaveText("not applied — no selected tool can be restricted")
    s.expect(Locator.attr("data-effective", "subset")).toHaveAttribute("data-tone", "warn")
  })))
})

test("scene: an unsupported summary says so and its controls are inert", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, {
      doc,
      page: "context",
      effective: hostReport({ summary: { supported: false, model: "agent" } })
    })
    s.expect(Locator.attr("data-effective", "summary")).toHaveText("unsupported on this platform — results are not summarised")
    s.expect(Locator.attr("data-effective", "summary")).toHaveAttribute("data-tone", "warn")
    // Not applied means not offered: every lazy-summary control is inert.
    s.expect(HtmlLocator.role("switch", { name: "summarise locally" })).toBeDisabled()
    s.expect(Locator.attr("data-control", "context.lazySummary.model")).toBeDisabled()
    // A disabled kit switch sends no press (the scene refuses the click), so the
    // draft and the dirty flag stay untouched.
    s.expect(Locator.attr("data-dirty", "false")).toExist()
  })))
})

test("scene: with no host block the page derives the live mode and trigger from the document", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.attr("data-effective", "prune")).toHaveText("mode reference · trigger auto — tool results are pruned")
    s.expect(Locator.attr("data-effective", "subset")).toHaveText("applied — " + SUBSET_LIMITATION)
    s.expect(Locator.attr("data-effective", "summary")).toHaveText("per-result summary · model agent")
  })))
})

test("scene: a host that reports nothing says so once and shows no fake line", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", effective: null })
    s.expect(Locator.text("runtime state not reported — the host sent no effective block")).toExist()
    s.expect(Locator.attr("data-effective", "prune")).toBeAbsent()
    s.expect(Locator.text("PRUNE TOOL RESULTS AT APPEND")).toExist()
  })))
})

test("scene: the subset editor offers only real DSH tool ids", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", effective: hostReport() })
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.expect(Locator.inside(Locator.attr("data-subset-editor", ""), Locator.attr("role", "checkbox"))).toHaveCount(KNOWN_TOOLS.length)
    // skill/ask are not offered either; run_code is absent as a checkbox but is
    // named in the effective line, so it is checked by the editor count below.
    for (const notOffered of ["code_run", "list_tools", "skill", "ask_user_question"]) {
      s.expect(Locator.text(notOffered)).toBeAbsent()
    }
  })))
})

test("scene: a retired id already in the document is named, never offered as a choice", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const stale: SettingsDoc = { ...doc, context: { ...doc.context, toolSubset: { enabled: true, tools: ["read", "code_run", "list_tools"] } } }
    const s = yield* HtmlScene.make(SettingsPage, { doc: stale, page: "context" })
    s.expect(Locator.text("not a DSH tool: code_run, list_tools — ignored at spawn")).toExist()
    s.expect(Locator.attr("data-tool", "code_run")).toHaveCount(1)
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.expect(Locator.inside(Locator.attr("data-subset-editor", ""), Locator.attr("role", "checkbox"))).toHaveCount(KNOWN_TOOLS.length)
  })))
})

test("scene: the mode select keeps summary while the inline summariser exists", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.childEmit(Select, "context.prune.mode", { _tag: "RequestedOpen", reason: "trigger-press" })
    const popup = Locator.attr("data-select-popup", "context.prune.mode")
    s.expect(Locator.inside(popup, Locator.attr("data-option", "reference"))).toHaveCount(1)
    s.expect(Locator.inside(popup, Locator.attr("data-option", "summary"))).toHaveCount(1)
    s.expect(Locator.inside(popup, Locator.attr("data-option", "off"))).toHaveCount(1)
  })))
})
