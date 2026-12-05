import assert from "node:assert/strict"
import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { Select } from "@effect/ui-kit"
import { Overview, OverviewMessage, SaveSettings } from "./Overview.ts"
import { EvidenceStatus } from "./EvidencePages.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"
import type { SettingsDoc } from "./settings-save.ts"

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

// DEC-34-13: the Overview's role sentences read and write the settings
// document, with the four seats the Roles page configures.

const catalogue = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]

const doc = (overrides: Partial<SettingsDoc> = {}): SettingsDoc => ({
  context: defaultContextSettings,
  roles: defaultRoleChain,
  rev: 3,
  catalogue,
  ...overrides
})

const engine = { kind: "omlx", label: "oMLX", endpoint: "http://127.0.0.1:8000" }

const sessions = [
  { id: "ba97e375-3cb6-4d6d-8a76-abd58b08f012", title: "stateful language models", updatedAt: "2026-12-05T11:52:00.000Z", live: true, enabled: false },
  { id: "899bd8e2-8bff-468f-b264-6c136d32686d", title: null, updatedAt: "2026-12-05T11:51:00.000Z", live: false, enabled: true }
]

const props = (settings: SettingsDoc | null = doc()) => ({
  initialPolicy: fixturePolicy,
  overview: { headroom: { used: 0, atFloor: 3, engineMax: 8 }, recent: [], staleAt: null, settings, engine, sessions },
  models: [],
  policyError: null
})

const saved = (roles: typeof defaultRoleChain, rev = 4): SettingsDoc => doc({ rev, roles })

test("scene: the role sentence is the four Roles-page seats, each a kit Select", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props())
    // P3 (DEC-34-04 / DEC-34-07): no freshness badge and no page header.
    s.expect(Locator.text("LIVE")).toBeAbsent()
    s.expect(Locator.tag("ui-select")).toBeAbsent()
    for (const name of ["Local engine", "Controller model", "Workers model", "Assistants", "Assistants model", "Advisor model"]) {
      s.expect(HtmlLocator.role("combobox", { name })).toExist()
    }
    // The design's copy, line by line.
    s.expect(Locator.text("Local models run on ")).toExist()
    s.expect(Locator.text(" at ")).toExist()
    s.expect(Locator.text("127.0.0.1:8000")).toExist()
    s.expect(Locator.text("Controller agent runs on ")).toExist()
    s.expect(Locator.text("Workers use the ")).toExist()
    s.expect(Locator.text(" model.")).toExist()
    s.expect(Locator.text("Assistants are ")).toExist()
    s.expect(Locator.text(" and use ")).toExist()
    s.expect(Locator.text("An advisory agent is available running on ")).toExist()
  })))
})

test("scene: the Assistants chip offers enabled and disabled and writes roles.l3.enabled", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props())
    const chip = HtmlLocator.role("combobox", { name: "Assistants" })
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    s.childEmit(Select, "roles.l3.enabled", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    s.expect(HtmlLocator.role("option", { name: "enabled" })).toExist()
    s.expect(HtmlLocator.role("option", { name: "disabled" })).toExist()
    s.childEmit(Select, "roles.l3.enabled", { _tag: "Picked", value: "disabled", reason: "item-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "false")
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: saved({ ...defaultRoleChain, l3: { ...defaultRoleChain.l3, enabled: false } }),
      issue: null
    }))
    s.expect(Locator.text("disabled")).toExist()
  })))
})

test("scene: the controller chip is the model picker over the served catalogue", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props())
    const chip = HtmlLocator.role("combobox", { name: "Controller model" })
    s.expect(chip).toExist()
    s.expect(chip).toHaveAttribute("aria-haspopup", "listbox")
    s.childEmit(Select, "roles.l1.model", { _tag: "RequestedOpen", reason: "trigger-press" })
    s.expect(chip).toHaveAttribute("aria-expanded", "true")
    s.expect(chip).toHaveAttribute("aria-controls", /.+/)
    s.expect(HtmlLocator.role("listbox")).toExist()
    s.expect(HtmlLocator.role("option", { name: "deepseek-v4-pro" })).toExist()
    s.expect(HtmlLocator.role("option", { name: "flash-next" })).toExist()
    s.childEmit(Select, "roles.l1.model", { _tag: "Picked", value: "deepseek-v4-pro", reason: "item-press" })
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: saved({ ...defaultRoleChain, l1: { ...defaultRoleChain.l1, model: "deepseek-v4-pro" } }),
      issue: null
    }))
    s.expect(Locator.text("deepseek-v4-pro")).toExist()
  })))
})

test("scene: a 409 shows the adopted document and keeps the attempt as a retry", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props())
    s.childEmit(Select, "roles.l2.model", { _tag: "Picked", value: "deepseek-v4-pro", reason: "item-press" })
    const current = saved({ ...defaultRoleChain, l2: { ...defaultRoleChain.l2, model: "flash-next" } }, 9)
    s.resolve(SaveSettings, OverviewMessage.RoleSettingsSaveFailed({
      path: "roles.l2.model",
      value: "deepseek-v4-pro",
      status: 409,
      current,
      field: "rev",
      message: "settings changed elsewhere"
    }))
    s.expect(Locator.text("Settings changed elsewhere — the latest document has been loaded")).toExist()
    const retry = HtmlLocator.role("button", { name: "Use deepseek-v4-pro" })
    s.expect(retry).toExist()
    s.click(retry)
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: saved({ ...current.roles, l2: { ...current.roles.l2, model: "deepseek-v4-pro" } }, 10),
      issue: null
    }))
    s.expect(Locator.text("Settings changed elsewhere — the latest document has been loaded")).toBeAbsent()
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
      headroomRatio: 0.85,
      settings: doc(),
      engine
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
    s.expect(Locator.text("engine status")).toExist()
    s.expect(Locator.text("64.5 tps")).toExist()
    s.expect(Locator.attr("data-meter-indicator", "")).toHaveAttribute("style", /64\.5%/)
    s.expect(Locator.attr("data-floor-tick", "")).toHaveAttribute("style", /30%/)
    s.expect(
      Locator.text("engine 64.5 tps · floor 30 tps · headroom 85% · 0 of 8 local slots used · 3 open at this context")
    ).toExist()
    s.expect(Locator.tag("meter")).toBeAbsent()
  })))
})

test("scene: an engine below the floor reads the danger state on the meter", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: { ...fixturePolicy, floorTps: 30 },
      overview: {
        headroom: { used: 2, atFloor: 3, engineMax: 8 },
        recent: [],
        staleAt: null,
        engineTps: 24,
        headroomRatio: 0.5,
        settings: doc(),
        engine
      },
      models: [],
      policyError: null
    })
    s.expect(Locator.attr("role", "meter")).toHaveAttribute("data-below-floor", "")
    s.expect(Locator.attr("data-meter-indicator", "")).toHaveAttribute("style", /danger/)
    s.expect(Locator.text("engine 24 tps · floor 30 tps · headroom 50% · 2 of 8 local slots used · 1 open at this context")).toExist()
  })))
})

test("scene: a host without the settings document says so instead of inventing values", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props(null))
    s.expect(Locator.text("The settings document is unavailable — refresh to reload it")).toExist()
    s.expect(HtmlLocator.role("combobox", { name: "Controller model" })).toBeAbsent()
  })))
})

test("scene: the overview mounts inside the same page frame", async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function*() {
        const root = yield* TestHost.mount(Overview, props())
        yield* TestHost.settle
        assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1)
        // P3: the frame footer is actions-only; a read-only page carries no
        // status footer at all (DEC-34-03).
        assert.equal(root.all(Locator.attr("data-frame-footer", "")).length, 0)
      }).pipe(Effect.provide(TestHost.layer()))
    ) as unknown as Effect.Effect<void, never, never>
  )
})

test("scene: the overview shows loading then an error when the read fails", async () => {
  // P4: the shared state is a slotted child of PageFrame, so the full tree is
  // asserted on TestHost (a parent Scene does not expand a slotted child).
  const tree = (props: any, assertTree: (root: any) => void): Promise<void> =>
    Effect.runPromise(
      Effect.scoped(Effect.gen(function*() {
        const root = yield* TestHost.mount(EvidenceStatus, props)
        yield* TestHost.settle
        assertTree(root)
      }).pipe(Effect.provide(TestHost.layer()))) as unknown as Effect.Effect<void, never, never>
    )
  await tree({ tab: "overview", state: "loading", message: "" }, (root) => {
    assert.match(root.text(), /Reading overview evidence/)
  })
  await tree({
    tab: "overview",
    state: "error",
    message: "Cannot reach the router host.",
    retryable: true
  }, (root) => {
    assert.match(root.text(), /Overview evidence is unavailable/)
    assert.match(root.text(), /Retry/)
  })
})

// F-37-51 (Owner): the session list is a kit-checkbox list - a ticked box is
// routing on for that session - and a row's id is shortened to its tail.
test("scene: the sessions card renders one kit checkbox per session", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, props())
    // Each session is one kit checkbox; the second row's enabled state is the tick.
    assert.equal(s.all(HtmlLocator.role("checkbox")).length, 2, "one checkbox per session")
    assert.equal(s.all(Locator.attr("data-session-row")).length, 2)
    assert.equal(s.all(Locator.attr("data-session-state", "on")).length, 1)
    assert.equal(s.all(Locator.attr("data-session-state", "off")).length, 1)
    assert.equal(s.all(Locator.text("stateful language models")).length, 1, "the title wins when present")
    const idTail = "…" + "899bd8e2-8bff-468f-b264-6c136d32686d".slice(-8)
    assert.equal(s.all(Locator.text(idTail)).length, 1, "a row without a title shows the id tail")
    const firstMeta = "live · 11:52 · " + "…" + "ba97e375-3cb6-4d6d-8a76-abd58b08f012".slice(-8)
    assert.equal(s.all(Locator.text(firstMeta)).length, 1, "meta: liveness, time, id tail when the label is a title")
  })))
})

// Owner review (2026-12-05): the session list and the recent-calls list are two
// tables; each gets its own raised panel and heading so they never merge.
test("scene: sessions and recent calls are two separate labelled panels", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      ...props(),
      overview: {
        ...props().overview,
        recent: [
          { at: "2026-12-05T12:30:00.000Z", requestId: "session-59d9c70d:843", decision: "remote", gate: "fallback", model: "deepseek-flash" }
        ]
      }
    })
    assert.equal(s.all(Locator.attr("data-table", "sessions")).length, 1)
    assert.equal(s.all(Locator.attr("data-table", "recent")).length, 1)
    assert.equal(s.all(Locator.text("Recent calls")).length, 1, "the second table is labelled")
    assert.equal(s.all(Locator.text("Sessions · routing")).length, 1, "the first table keeps its heading")
  })))
})
