import { test } from "node:test"
import { Effect } from "effect"
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { type SettingsDoc, SettingsPage } from "./SettingsPages.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

/**
 * Run 34 P2: the settings controls are kit controls, so the user gestures
 * belong to the controls. An HtmlPlay runs the children (a Scene cannot), so
 * this file drives the real kit interactions a person has: a switch press, a
 * select opened by pointer and by keyboard, Escape, a typed number, and a
 * slider key. Each one is asserted through the kit's own semantics.
 */

const doc: SettingsDoc = {
  context: defaultContextSettings,
  roles: defaultRoleChain,
  rev: 1,
  catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
}

const run = (effect: Effect.Effect<void, any, any>) =>
  Effect.runPromise(Effect.scoped(Effect.provide(effect, TestHost.layer())) as Effect.Effect<void, any, never>)

const contextPlay = (windowTokens: number | null = 200000) =>
  HtmlPlay.make(SettingsPage, { doc, page: "context", windowTokens })

const rolesPlay = () => HtmlPlay.make(SettingsPage, { doc, page: "roles" })

test("play: pressing the kit switch writes the draft and marks the page dirty", async () => {
  await run(Effect.gen(function*() {
    const s = yield* contextPlay()
    yield* s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "true")
    yield* s.click(HtmlLocator.role("switch", { name: "prune at append" }))
    yield* s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "false")
    yield* s.expect(Locator.attr("data-dirty", "true")).toExist()
    yield* s.click(HtmlLocator.role("button", { name: /^Reset$/ }))
    yield* s.expect(HtmlLocator.role("switch", { name: "prune at append" })).toHaveAttribute("aria-checked", "true")
    yield* s.expect(Locator.attr("data-dirty", "false")).toExist()
  }))
})

test("play: the kit Select opens by pointer and a picked option writes the row", async () => {
  await run(Effect.gen(function*() {
    const s = yield* rolesPlay()
    const trigger = Locator.attr("data-control", "roles.l1.model")
    const popup = Locator.attr("data-select-popup", "roles.l1.model")
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "false")
    yield* s.click(trigger)
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "true")
    yield* s.click(Locator.inside(popup, Locator.attr("data-option", "deepseek-v4-pro")))
    yield* s.expect(trigger).toHaveText("deepseek-v4-pro")
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "false")
    yield* s.expect(Locator.attr("data-dirty", "true")).toExist()
  }))
})

test("play: ArrowDown on the closed Select opens it (keyboard open)", async () => {
  await run(Effect.gen(function*() {
    const s = yield* rolesPlay()
    const trigger = Locator.attr("data-control", "roles.l1.model")
    yield* s.keydown(trigger, "ArrowDown")
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "true")
  }))
})

test("play: Escape closes the open Select without changing the value", async () => {
  await run(Effect.gen(function*() {
    const s = yield* rolesPlay()
    const trigger = Locator.attr("data-control", "roles.l1.model")
    const popup = Locator.attr("data-select-popup", "roles.l1.model")
    yield* s.click(trigger)
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "true")
    yield* s.keydown(popup, "Escape")
    yield* s.expect(trigger).toHaveAttribute("aria-expanded", "false")
    yield* s.expect(trigger).toHaveText(doc.roles.l1.model)
    yield* s.expect(Locator.attr("data-dirty", "false")).toExist()
  }))
})

test("play: typing into the kit NumberField writes the draft and shows the row error", async () => {
  await run(Effect.gen(function*() {
    const s = yield* contextPlay()
    yield* s.type(HtmlLocator.label("keep tail"), "99999")
    yield* s.expect(HtmlLocator.label("keep tail")).toHaveValue("99999")
    yield* s.expect(Locator.attr("data-field", "context.prune.keepTail")).toHaveText("head + tail exceed trim above")
    yield* s.expect(Locator.attr("data-dirty", "true")).toExist()
  }))
})

test("play: the kit floor slider moves with the arrow key and reports aria-valuenow", async () => {
  await run(Effect.gen(function*() {
    const s = yield* rolesPlay()
    const floor = Locator.attr("data-floor", "l1")
    const start = doc.roles.l1.floorTps
    yield* s.expect(HtmlLocator.role("slider", { name: "floor l1" })).toHaveAttribute("aria-valuenow", String(start))
    yield* s.keydown(floor, "ArrowRight")
    yield* s.expect(HtmlLocator.role("slider", { name: "floor l1" })).toHaveAttribute("aria-valuenow", String(start + 1))
    yield* s.expect(Locator.attr("data-dirty", "true")).toExist()
  }))
})

test("play: a switch the page disables is natively disabled and stays inert", async () => {
  await run(Effect.gen(function*() {
    const s = yield* contextPlay(null)
    yield* s.expect(HtmlLocator.role("switch", { name: "spill to disk" })).toBeDisabled()
    yield* s.expect(HtmlLocator.role("switch", { name: "spill to disk" })).toHaveAttribute("aria-checked", "true")
    yield* s.expect(Locator.attr("data-dirty", "false")).toExist()
  }))
})