import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { Overview, OverviewMessage, OverviewSessionLabel, OverviewSessionStateText, SaveSettings, engineStatus, engineHost, roleSentence } from "./Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"
import type { SettingsDoc } from "./settings-save.ts"

// DEC-34-13 (Owner, 2026-12-03): the Overview's role sentences and the Roles
// page's four blocks read and write ONE settings document. The Overview writes
// roles.l1.model, .l2.model, .l3.enabled, .l3.model and .advisor.model with the
// same If-Match/PUT and 409-adopt discipline the Roles page uses; the host
// mirrors roles.l1.model to the policy, so the page never writes the policy.

const catalogue = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]

const doc = (overrides: Partial<SettingsDoc> = {}): SettingsDoc => ({
  context: defaultContextSettings,
  roles: defaultRoleChain,
  rev: 3,
  catalogue,
  ...overrides
})

const engine = { kind: "omlx", label: "oMLX", endpoint: "http://127.0.0.1:8000" }

const view = (settings: SettingsDoc | null = doc(), overrides: Record<string, unknown> = {}) => ({
  headroom: { used: 0, atFloor: 3, engineMax: 8 },
  recent: [],
  staleAt: null,
  settings,
  engine,
  ...overrides
})

const props = (settings: SettingsDoc | null = doc(), overrides: Record<string, unknown> = {}) => ({
  initialPolicy: fixturePolicy,
  overview: view(settings),
  models: [],
  policyError: null,
  ...overrides
})

test("story: the role sentence reads the settings document, not the policy", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    // The policy still names an older main model; the document is the source.
    const settings = doc({ roles: { ...defaultRoleChain, l1: { ...defaultRoleChain.l1, model: "deepseek-v4-pro" } } })
    const s = yield* Story.make(Overview, props(settings))
    assert.equal(s.model.settings?.roles.l1.model, "deepseek-v4-pro")
    const lines = roleSentence({ settings, engine })
    const controller = lines.find((line) => line.key === "l1")
    assert.ok(controller !== undefined)
    const chip = controller.parts.find((part) => part.kind === "chip")
    assert.ok(chip !== undefined && chip.kind === "chip")
    if (chip === undefined || chip.kind !== "chip") return
    assert.equal(chip.chip.path, "roles.l1.model")
    assert.equal(chip.chip.value, "deepseek-v4-pro")
    assert.notEqual(chip.chip.value, fixturePolicy.mainModel?.model)
    assert.deepEqual(controller.parts.filter((part) => part.kind === "text").map((part) => part.text), [
      "Controller agent runs on ",
      "."
    ])
  })))
})

test("story: the four role lines are the Roles page's four seats, in its copy", () => {
  const lines = roleSentence({ settings: doc(), engine })
  const text = (key: string) => (lines.find((line) => line.key === key)?.parts ?? [])
    .filter((part) => part.kind === "text").map((part) => part.text).join("")
  assert.equal(text("engine"), "Local models run on  at 127.0.0.1:8000.")
  const engineChip = lines.find((line) => line.key === "engine")?.parts.find((part) => part.kind === "chip")
  assert.ok(engineChip !== undefined && engineChip.kind === "chip")
  if (engineChip === undefined || engineChip.kind !== "chip") return
  assert.equal(engineChip.chip.value, "omlx", "the stored value is the adapter kind")
  assert.equal(engineChip.chip.label, "oMLX", "the trigger prints the adapter's name")
  assert.deepEqual(engineChip.chip.items.slice(1).map((item) => item.disabled), [true, true], "the later adapters are disabled, not dead picks")
  assert.equal(text("l1"), "Controller agent runs on .")
  assert.equal(text("l2"), "Workers use the  model.")
  assert.equal(text("l3"), "Assistants are  and use .")
  assert.equal(text("advisor"), "An advisory agent is available running on .")
  // The Assistants line is the chip PAIR: the enabled state and the model.
  const l3 = lines.find((line) => line.key === "l3")
  const chips = (l3?.parts ?? []).filter((part) => part.kind === "chip")
  assert.deepEqual(chips.map((part) => part.kind === "chip" ? part.chip.path : ""), ["roles.l3.enabled", "roles.l3.model"])
  const enabled = chips[0]
  assert.ok(enabled !== undefined && enabled.kind === "chip")
  if (enabled === undefined || enabled.kind !== "chip") return
  assert.equal(enabled.chip.value, "enabled")
  assert.deepEqual(enabled.chip.items.map((item) => item.value), ["enabled", "disabled"])
})

test("story: the controller pick dispatches the settings save with the changed role and the loaded rev", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const settings = doc()
    const s = yield* Story.make(Overview, props(settings))
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.l1.model", value: "deepseek-v4-pro" }))
    // The model is unchanged until the Command result comes back (no optimistic
    // write), and the Command carries the document it loaded.
    assert.equal(s.model.settings?.roles.l1.model, "deepseek-flash")
    assert.equal(s.model.pending, true)
    s.expectExact(SaveSettings.make({
      settings,
      roles: { ...settings.roles, l1: { ...settings.roles.l1, model: "deepseek-v4-pro" } },
      path: "roles.l1.model"
    }))
    const saved = doc({ rev: 4, roles: { ...settings.roles, l1: { ...settings.roles.l1, model: "deepseek-v4-pro" } } })
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({ settings: saved, issue: null }))
    assert.equal(s.model.settings?.roles.l1.model, "deepseek-v4-pro")
    assert.equal(s.model.settings?.rev, 4)
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, null)
  })))
})

test("story: the Assistants chip writes roles.l3.enabled", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const settings = doc()
    const s = yield* Story.make(Overview, props(settings))
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.l3.enabled", value: "disabled" }))
    assert.equal(s.model.pending, true)
    s.expectExact(SaveSettings.make({
      settings,
      roles: { ...settings.roles, l3: { ...settings.roles.l3, enabled: false } },
      path: "roles.l3.enabled"
    }))
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: doc({ rev: 5, roles: { ...settings.roles, l3: { ...settings.roles.l3, enabled: false } } }),
      issue: null
    }))
    assert.equal(s.model.settings?.roles.l3.enabled, false)
  })))
})

test("story: a saved document keeps the catalogue, so the next pick can use it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const settings = doc()
    const s = yield* Story.make(Overview, props(settings))
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.l3.enabled", value: "disabled" }))
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: doc({ rev: 4, roles: { ...settings.roles, l3: { ...settings.roles.l3, enabled: false } } }),
      issue: null
    }))
    assert.deepEqual(s.model.settings?.catalogue, catalogue)
    // The next pick finds its model in the catalogue the save returned.
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.l3.model", value: "deepseek-v4-pro" }))
    assert.equal(s.model.pending, true)
    assert.equal(s.model.saveError, null)
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: doc({ rev: 5, roles: { ...settings.roles, l3: { ...settings.roles.l3, enabled: false, model: "deepseek-v4-pro" } } }),
      issue: null
    }))
    assert.equal(s.model.settings?.roles.l3.model, "deepseek-v4-pro")
  })))
})

test("story: a 409 makes the Overview adopt the returned current document and keep the attempt", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const settings = doc()
    const s = yield* Story.make(Overview, props(settings))
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.l2.model", value: "deepseek-v4-pro" }))
    const current = doc({ rev: 9, roles: { ...settings.roles, l2: { ...settings.roles.l2, model: "flash-next" } } })
    s.resolve(SaveSettings, OverviewMessage.RoleSettingsSaveFailed({
      path: "roles.l2.model",
      value: "deepseek-v4-pro",
      status: 409,
      current,
      field: "rev",
      message: "settings changed elsewhere"
    }))
    // The page adopts the served document, exactly like the Roles page does.
    assert.equal(s.model.settings?.rev, 9)
    assert.equal(s.model.settings?.roles.l2.model, "flash-next")
    assert.equal(s.model.pending, false)
    // The user's choice is not lost silently: it is offered as a retry against
    // the adopted rev, and the retry dispatches with rev 9.
    assert.deepEqual(s.model.conflict, { path: "roles.l2.model", value: "deepseek-v4-pro", rev: 9 })
    s.send(OverviewMessage.RetryRoleSave())
    assert.equal(s.model.pending, true)
    s.expectExact(SaveSettings.make({
      settings: current,
      roles: { ...current.roles, l2: { ...current.roles.l2, model: "deepseek-v4-pro" } },
      path: "roles.l2.model"
    }))
    s.resolve(SaveSettings, OverviewMessage.SavedRoleSettings({
      settings: doc({ rev: 10, roles: { ...current.roles, l2: { ...current.roles.l2, model: "deepseek-v4-pro" } } }),
      issue: null
    }))
    assert.equal(s.model.conflict, null)
  })))
})

test("story: a rejected save keeps the adopted document and names the row", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const settings = doc()
    const s = yield* Story.make(Overview, props(settings))
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.advisor.model", value: "no-such-model" }))
    assert.equal(s.model.pending, false, "a model no catalogue knows never dispatches")
    assert.equal(s.model.saveError, "Unknown model")
    const known = ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
    s.send(OverviewMessage.PickedRoleSetting({ path: "roles.advisor.model", value: "deepseek-flash" }))
    s.resolve(SaveSettings, OverviewMessage.RoleSettingsSaveFailed({
      path: "roles.advisor.model",
      value: "deepseek-flash",
      status: 400,
      current: settings,
      field: "roles.advisor.model",
      message: "not in the catalogue"
    }))
    assert.equal(s.model.settings?.rev, settings.rev)
    assert.equal(s.model.saveError, "not in the catalogue")
    assert.ok(known.length > 0)
  })))
})

test("status: the meter reads observed throughput against the policy floor", () => {
  const status = engineStatus({
    policy: { ...fixturePolicy, floorTps: 30 },
    overview: {
      headroom: { used: 0, atFloor: 3, engineMax: 8 },
      recent: [],
      staleAt: null,
      engineTps: 64.5,
      engineTpsSource: "live",
      headroomRatio: 0.85
    }
  })
  assert.equal(status.readout, "64.5 tps")
  assert.equal(
    status.statusLine,
    "engine 64.5 tps · floor 30 tps · headroom 85% · 0 of 8 local slots used · 3 open at this context"
  )
  assert.equal(status.valuePercent, 64.5)
  assert.equal(status.floorPercent, 30)
  assert.equal(status.belowFloor, false)
})

test("status: a throughput below the floor turns the meter danger", () => {
  const status = engineStatus({
    policy: { ...fixturePolicy, floorTps: 30 },
    overview: {
      headroom: { used: 2, atFloor: 3, engineMax: 8 },
      recent: [],
      staleAt: null,
      engineTps: 24,
      headroomRatio: 0.5
    }
  })
  assert.equal(status.readout, "24 tps")
  assert.equal(status.belowFloor, true)
  assert.equal(
    status.statusLine,
    "engine 24 tps · floor 30 tps · headroom 50% · 2 of 8 local slots used · 1 open at this context"
  )
})

test("status: without a telemetry snapshot the meter reads unavailable, never a fabricated number", () => {
  const status = engineStatus({ policy: fixturePolicy, overview: null })
  assert.equal(status.readout, "— tps")
  assert.equal(status.belowFloor, false)
  assert.equal(status.statusLine, "engine — tps · floor 50 tps · headroom unavailable")
  assert.equal(status.valuePercent, 0)
})

test("engine line: the endpoint reads host and port, and no value is invented", () => {
  assert.equal(engineHost("http://127.0.0.1:8000"), "127.0.0.1:8000")
  assert.equal(engineHost("https://engine.local:9000/admin/api"), "engine.local:9000")
  assert.equal(engineHost(null), "the configured engine")
  assert.equal(engineHost(""), "the configured engine")
})

test("source: the Overview writes the settings document and never the policy", () => {
  const source = readFileSync(new URL("./Overview.ts", import.meta.url), "utf8")
  assert.match(source, /SaveSettings = Command\.make\(/)
  assert.match(source, /putSettings\(/)
  assert.doesNotMatch(source, /"\/api\/router\/policy"/, "DEC-34-13: no second write path")
  assert.doesNotMatch(source, /CommittedScope/, "the policy sentence editors are gone with the policy statements")
})

// F-37-51: routing is per session, so the Overview lists recent sessions and their
// own state; the toggle writes the same store the model picker writes.
test("overview: the sessions card lists each session's routing state", () => {
  const sessions = [
    { id: "s-1", title: "stateful language models", updatedAt: "2026-12-05T16:00:00.000Z", live: true, enabled: false },
    { id: "s-2", title: null, updatedAt: null, live: false, enabled: true }
  ]
  assert.equal(OverviewSessionLabel(sessions[0]), "stateful language models", "the title wins when present")
  assert.equal(OverviewSessionLabel(sessions[1]), "s-2", "the id is the fallback, never an empty row")
  assert.equal(OverviewSessionStateText(sessions[0]), "Routing off")
  assert.equal(OverviewSessionStateText(sessions[1]), "Routing on")
})
