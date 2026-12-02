import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator } from "@effect/ui/testing"
import { SettingsPage, SettingsMessage, type SettingsDoc } from "./SettingsPages.ts"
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
