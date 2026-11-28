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

test("scene: the scope chip opens a list of the three scopes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit subagentScope/ }))
    s.expect(HtmlLocator.role("button", { name: /Set subagentScope to localAndRemote/ })).toExist()
    s.expect(HtmlLocator.role("button", { name: /Set subagentScope to localOnly/ })).toExist()
    s.expect(HtmlLocator.role("button", { name: /Set subagentScope to remoteOnly/ })).toExist()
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
    s.expect(Locator.text("Policy changed elsewhere — reopen the editor")).toExist()
  })))
})

test("scene: the mainModel editor offers the discovered models", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: fixturePolicy,
      overview: null,
      models: ["DeepSeek 4.1 Flash", "Qwen3.6 Plus"],
      policyError: null
    })
    s.click(HtmlLocator.role("button", { name: /Edit mainModel/ }))
    s.expect(HtmlLocator.role("button", { name: /Set mainModel to Qwen3\.6 Plus/ })).toExist()
  })))
})

test("scene: the mainScope editor offers the two scope options", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit mainScope/ }))
    s.expect(HtmlLocator.role("button", { name: /Set mainScope to localAndRemote/ })).toExist()
    s.expect(HtmlLocator.role("button", { name: /Set mainScope to remoteOnly/ })).toExist()
  })))
})

test("scene: a policy chip opens its anchored editor", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.click(HtmlLocator.role("button", { name: /Edit floorTps/ }))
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

test("scene: the scope chip is a labelled editor button", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.expect(HtmlLocator.role("button", { name: /Edit subagentScope/ })).toExist()
  })))
})
