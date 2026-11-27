import assert from "node:assert/strict"
import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator } from "@effect/ui/testing"
import { Overview } from "./Overview.ts"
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

test("scene: opens the scope editor, changes the draft and saves", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy })
    const chip = HtmlLocator.role("button", { name: "Subagent scope: local and remote models" })
    s.expect(Locator.text("Subagents can use local and remote models.")).toExist()
    s.click(chip)
      .expect(HtmlLocator.role("dialog", { name: "Edit subagent scope" })).toExist()
      .click("Use local models only")
      .click("Save scope")
      .expect(Locator.text("Subagents can use local models only.")).toExist()
    assert.ok(s)
  })))
})

test("scene: Escape dismisses the editor without writing", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy })
    const chip = HtmlLocator.role("button", { name: "Subagent scope: local and remote models" })
    const dialog = HtmlLocator.role("dialog", { name: "Edit subagent scope" })
    s.click(chip).expect(dialog).toExist()
    s.fireDocument("keydown", { key: "Escape" })
    s.expect(dialog).toBeAbsent()
    s.expect(Locator.text("Subagents can use local and remote models.")).toExist()
  })))
})

test("scene: outside press dismisses the editor without writing", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy })
    const chip = HtmlLocator.role("button", { name: "Subagent scope: local and remote models" })
    const dialog = HtmlLocator.role("dialog", { name: "Edit subagent scope" })
    s.click(chip).expect(dialog).toExist()
    s.click(Locator.testId("router-overlay"))
    s.expect(dialog).toBeAbsent()
    s.expect(Locator.text("Subagents can use local and remote models.")).toExist()
  })))
})
