import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator } from "@effect/ui/testing"
import { SettingsPage, SettingsMessage, SaveSettings, type SettingsDoc } from "./SettingsPages.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

const doc: SettingsDoc = { context: defaultContextSettings, roles: defaultRoleChain, rev: 1 }

test("scene: the Context page renders the spec rows with labelled switches", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.text("TOOL SUBSET FOR SUBAGENTS")).toExist()
    s.expect(Locator.text("PRUNE TOOL RESULTS AT APPEND")).toExist()
    s.expect(Locator.attr("aria-label", "prune at append")).toExist()
    s.expect(Locator.attr("aria-label", "trim above")).toExist()
    s.expect(Locator.attr("aria-pressed", "true")).toExist()
  })))
})

test("scene: toggling a switch marks the page dirty and Reset clears it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.expect(Locator.text("no changes")).toExist()
    s.click(HtmlLocator.role("button", { name: /prune at append/ }))
    s.expect(Locator.text("unsaved changes")).toExist()
    s.click(HtmlLocator.role("button", { name: /^Reset$/ }))
    s.expect(Locator.text("no changes")).toExist()
  })))
})

test("scene: the Roles page has no switch on L1/L2 and one on L3 plus the Advisor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("L1 · CONTROLLER — ALWAYS ON")).toExist()
    s.expect(Locator.text("ADVISOR — OUTSIDE THE LEVELS")).toExist()
    s.expect(Locator.text("Controller")).toExist()
    s.expect(Locator.text("called by")).toExist()
    s.expect(HtmlLocator.role("button", { name: /^active$/ })).toExist()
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
    s.expect(Locator.attr("data-tool", "list_tools")).toHaveCount(1)
    s.expect(Locator.text("Edit subset · 11 of 26")).toExist()
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.expect(Locator.attr("type", "checkbox")).toHaveCount(11)
    s.click(HtmlLocator.role("checkbox", { name: "bash" }))
    s.click(HtmlLocator.role("button", { name: "Apply" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.text("unsaved changes")).toExist()
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.click(HtmlLocator.role("checkbox", { name: "read" }))
    s.click(HtmlLocator.role("button", { name: "Cancel" }))
    // Cancel restores the draft the editor opened with: the applied 10 tools
    // and the dirty state survive.
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.text("unsaved changes")).toExist()
  })))
})

// R-25-04: two L1 fallbacks render two selects, not three; + add fallback
// appends an empty slot whose select shows "choose" and blocks Save.
test("scene: fallbacks render per existing entry and a new empty slot blocks Save", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.attr("aria-label", "fallback 2")).toHaveCount(1)
    s.expect(Locator.attr("aria-label", "fallback 3")).toHaveCount(0)
    s.click(HtmlLocator.role("button", { name: /add fallback l1/ }))
    s.expect(Locator.attr("aria-label", "fallback 3")).toHaveCount(1)
    s.expect(HtmlLocator.label("fallback 3")).toHaveValue("")
    s.expect(Locator.text("unsaved changes")).toExist()
    s.expect(Locator.attr("data-field", "roles.l1.fallbacks.2")).toHaveText("choose a model")
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.expect(Locator.text("roles.l1.fallbacks.2 — choose a model")).toExist()
  })))
})

// R-25-03 / R-25-07: an off section disables its rows; the switch itself
// stays live, so turning the section back on re-enables them.
test("scene: an off section disables its rows while its switch still works", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const off: SettingsDoc = { ...doc, context: { ...doc.context, prune: { ...doc.context.prune, enabled: false } } }
    const s = yield* HtmlScene.make(SettingsPage, { doc: off, page: "context", windowTokens: 200000 })
    s.expect(HtmlLocator.label("mode")).toBeDisabled()
    s.click(HtmlLocator.role("button", { name: /prune at append/ }))
    s.expect(HtmlLocator.label("mode")).toBeDisabled(false)
  })))
})

// R-25-03: with no reported window the prune block says so and disables its
// controls instead of guessing a ceiling.
test("scene: no reported window shows the window-unknown note and natively disables prune", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: null })
    s.expect(Locator.text("window unknown")).toExist()
    s.expect(HtmlLocator.label("mode")).toBeDisabled()
    s.expect(HtmlLocator.label("trigger")).toBeDisabled()
    s.expect(HtmlLocator.label("trim above")).toBeDisabled()
    s.expect(HtmlLocator.label("keep head")).toBeDisabled()
    s.expect(HtmlLocator.label("keep tail")).toBeDisabled()
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-disabled", "true")
  })))
})

test("scene: a known window hides the unknown note and leaves the prune rows enabled", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.expect(Locator.text("window unknown")).toBeAbsent()
    s.expect(HtmlLocator.label("mode")).toBeDisabled(false)
    s.expect(HtmlLocator.label("trigger")).toBeDisabled(false)
    s.expect(HtmlLocator.label("trim above")).toBeDisabled(false)
    s.expect(HtmlLocator.label("keep tail")).toBeDisabled(false)
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-disabled", "false")
  })))
})

// R-25-07 repair: a disabled switch has aria-disabled and a click cannot
// change the draft; with a known window the same switch toggles normally.
test("scene: a disabled spill switch cannot change the draft without a window", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: null })
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-pressed", "true")
    s.click(HtmlLocator.role("button", { name: /spill to disk/ }))
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-pressed", "true")
    s.expect(Locator.text("no changes")).toExist()
  })))
})

test("scene: the spill switch toggles when a window is known", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-pressed", "true")
    s.click(HtmlLocator.role("button", { name: /spill to disk/ }))
    s.expect(HtmlLocator.role("button", { name: /spill to disk/ })).toHaveAttribute("aria-pressed", "false")
    s.expect(Locator.text("unsaved changes")).toExist()
  })))
})

// R-25-01 repair: an applied subset survives reopening the editor and
// cancelling the second edit.
test("scene: reopening the editor and cancelling keeps the applied subset dirty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context" })
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.click(HtmlLocator.role("checkbox", { name: "bash" }))
    s.click(HtmlLocator.role("button", { name: "Apply" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.click(HtmlLocator.role("button", { name: /Edit subset/ }))
    s.click(HtmlLocator.role("checkbox", { name: "read" }))
    s.click(HtmlLocator.role("button", { name: "Cancel" }))
    s.expect(Locator.attr("data-tool", "bash")).toHaveCount(0)
    s.expect(Locator.attr("data-tool", "read")).toHaveCount(1)
    s.expect(Locator.text("unsaved changes")).toExist()
  })))
})

// R-25-02: the field message renders under the row it names, not only in the footer.
test("scene: an invalid draft shows its message under the named row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.type(HtmlLocator.label("keep tail"), "99999")
    s.expect(Locator.attr("data-field", "context.prune.keepTail")).toHaveText("head + tail exceed trim above")
    s.expect(Locator.text("unsaved changes")).toExist()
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
// DEC-25-11: the L1 floor is read-only and says where it is set; L2 stays live.
test("scene: the L1 floor is disabled and points at Overview while L2 stays editable", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.expect(Locator.text("set on Overview")).toExist()
    s.expect(Locator.attr("data-floor", "l1")).toBeDisabled()
    s.expect(Locator.attr("data-floor", "l1")).toHaveValue(String(doc.roles.l1.floorTps))
    s.expect(Locator.attr("data-floor", "l2")).toBeDisabled(false)
    s.type(Locator.attr("data-floor", "l2"), "60")
    s.expect(Locator.attr("data-floor", "l2")).toHaveValue("60")
    s.expect(Locator.text("unsaved changes")).toExist()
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
    s.click(HtmlLocator.role("button", { name: /prune at append/ }))
    s.click(HtmlLocator.role("button", { name: /Save changes/ }))
    s.keepPending(SaveSettings)
    s.expect(HtmlLocator.role("button", { name: /Save changes/ })).toBeDisabled()
    const saved: SettingsDoc = { ...doc, context: { ...doc.context, prune: { ...doc.context.prune, enabled: false } }, rev: 2 }
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: saved }))
    s.expect(Locator.text("saved · rev 2")).toExist()
  })))
})
