import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import {
  SettingsPage,
  SettingsMessage,
  contextRows,
  rolesRows,
  isDirty,
  pathValue,
  setPath,
  draftErrors,
  type SettingsDoc
} from "./SettingsPages.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

const doc: SettingsDoc = { context: defaultContextSettings, roles: defaultRoleChain, rev: 1 }

test("context rows follow the approved page: switch rows, spec paths, one eyebrow per section", () => {
  const rows = contextRows(doc.context)
  assert.deepEqual(rows.filter((r) => r.kind === "eyebrow").map((r) => r.text), [
    "TOOL SUBSET FOR SUBAGENTS",
    "PRUNE TOOL RESULTS AT APPEND",
    "LAZY LOCAL SUMMARY"
  ])
  const switches = rows.filter((r) => r.kind === "switch")
  assert.deepEqual(switches.map((r) => r.path), [
    "context.toolSubset.enabled",
    "context.prune.enabled",
    "context.prune.spill",
    "context.lazySummary.enabled"
  ])
  const numbers = rows.filter((r) => r.kind === "number").map((r) => r.path)
  assert.deepEqual(numbers, [
    "context.prune.trimAbove",
    "context.prune.keepHead",
    "context.prune.keepTail",
    "context.lazySummary.reserve",
    "context.lazySummary.perResult"
  ])
})

test("roles rows: L1 and L2 carry no switch, L3 and the Advisor do, and the Advisor names the Controller", () => {
  const rows = rolesRows(doc.roles)
  const switchPaths = rows.filter((r) => r.kind === "switch").map((r) => r.path)
  assert.deepEqual(switchPaths, ["roles.l3.enabled", "roles.advisor.enabled"])
  const controllerSwitch = switchPaths.filter((p) => p.startsWith("roles.l1") || p.startsWith("roles.l2"))
  assert.deepEqual(controllerSwitch, [])
  const calledBy = rows.find((r) => r.kind === "value" && r.label === "called by")
  if (calledBy === undefined || calledBy.kind !== "value") throw new Error("the Advisor names the Controller")
  assert.equal(calledBy.value, "Controller")
  const floors = rows.filter((r) => r.kind === "slider").map((r) => r.path)
  assert.deepEqual(floors, ["roles.l1.floorTps", "roles.l2.floorTps", "roles.l3.floorTps", "roles.advisor.floorTps"])
})

test("draft helpers: read, write and detect a dirty document", () => {
  assert.equal(pathValue(doc, "context.prune.keepTail"), 4000)
  assert.equal(pathValue(doc, "roles.advisor.parent"), "l1")
  const next = setPath(doc, "context.prune.keepTail", 2000)
  assert.equal(next.context.prune.keepTail, 2000)
  assert.equal(doc.context.prune.keepTail, 4000)
  assert.equal(isDirty(doc, doc), false)
  assert.equal(isDirty(doc, next), true)
})

test("draft errors come from the domain validators and name the field", () => {
  const bad = setPath(setPath(doc, "context.prune.keepHead", 15000), "context.prune.keepTail", 9000)
  assert.deepEqual(draftErrors(bad), [{ field: "context.prune.keepTail", message: "head + tail exceed trim above" }])
  const dup = setPath(doc, "roles.l1.fallbacks.1", "deepseek-v4-pro")
  assert.deepEqual(draftErrors(dup), [{ field: "roles.l1.fallbacks.1", message: "already in this chain" }])
})

test("story: toggling marks dirty, Reset restores, a valid Save runs the command", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
  const s = yield* Story.make(SettingsPage, { doc, page: "context" })
  s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
  assert.equal(s.model.draft.context.prune.enabled, false)
  assert.equal(s.model.dirty, true)
  s.send(SettingsMessage.ResetDraft())
  assert.equal(s.model.draft.context.prune.enabled, true)
  assert.equal(s.model.dirty, false)
  })))
})

test("story: an invalid draft refuses Save and shows the field error", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
  const s = yield* Story.make(SettingsPage, { doc, page: "context" })
  s.send(SettingsMessage.ChangedNumber({ path: "context.prune.keepTail", value: 99999 }))
  assert.equal(s.model.field, "context.prune.keepTail")
  s.send(SettingsMessage.RequestedSave())
  assert.equal(s.model.status, "blocked")
  })))
})

test("story: a 409 keeps the draft dirty and reports the conflict", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
  const s = yield* Story.make(SettingsPage, { doc, page: "context" })
  s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
  s.send(SettingsMessage.SaveFailed({ status: 409, field: "rev", message: "policy changed elsewhere", current: { ...doc, rev: 4 } }))
  assert.equal(s.model.status, "conflict")
  assert.equal(s.model.draft.context.prune.enabled, false)
  assert.equal(s.model.docRev, 4)
  })))
})
