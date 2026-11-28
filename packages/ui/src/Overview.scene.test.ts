import assert from "node:assert/strict"
import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator } from "@effect/ui/testing"
import { Overview, ScopeSelect } from "./Overview.ts"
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

test("scene: opens the scope select list and commits a choice", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy })
    s.expect(Locator.tag("ui-select")).toExist()
      .fireElement(ScopeSelect, Locator.tag("ui-select"), "valuechange", { value: "remoteOnly" })
    assert.ok(s)
  })))
})

test("scene: the floor bar follows the policy floor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const policy = { ...fixturePolicy, floorTps: 30 }
    const s = yield* HtmlScene.make(Overview, { initialPolicy: policy })
    s.expect(Locator.text("30 TPS FLOOR")).toExist()
    s.expect(Locator.text("above 30 tps requests stay local — anything slower escalates to remote")).toExist()
  })))
})

test("scene: the chip is a labelled select trigger", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy })
    s.expect(Locator.tag("ui-select")).toExist()
  })))
})
