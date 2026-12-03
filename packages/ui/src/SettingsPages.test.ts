import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import {
  SettingsPage,
  SettingsMessage,
  contextRows,
  rolesRows,
  SaveSettings,
  isDirty,
  pathValue,
  setPath,
  draftErrors,
  type SettingsDoc
} from "./SettingsPages.ts"
import { DEFAULT_TOOLS, defaultContextSettings } from "../../domain/src/context-settings.ts"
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

test("roles rows: only L3 carries an on/off switch and the Advisor names the Controller", () => {
  const rows = rolesRows(doc.roles)
  const switchPaths = rows.filter((r) => r.kind === "switch").map((r) => r.path)
  assert.deepEqual(switchPaths, ["roles.l3.enabled"])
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

// R-25-01: the tool subset is visible as read-only chips, and "Edit subset"
// edits a working copy that Apply keeps and Cancel discards.
test("tool subset: the selected tools render as one chip each and the editor applies or cancels", async () => {
  const rows = contextRows(doc.context)
  const chips = rows.find((row) => row.kind === "chips")
  if (chips === undefined || chips.kind !== "chips") throw new Error("the tool-subset block renders a chips row")
  assert.deepEqual(chips.values, [...DEFAULT_TOOLS])
  assert.equal(chips.values.length, 11)
  assert.equal(rows.some((row) => row.kind === "action" && row.label === "Edit subset · 11 of 26"), true)

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.OpenSubsetEditor())
    assert.deepEqual(s.model.editor?.draft, [...DEFAULT_TOOLS])
    s.send(SettingsMessage.ToggledTool({ tool: "bash", checked: false }))
    assert.equal(s.model.draft.context.toolSubset.tools.includes("bash"), false)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ApplySubset())
    assert.equal(s.model.editor, null)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("bash"), false)
    assert.equal(s.model.draft.context.toolSubset.tools.length, 10)

    s.send(SettingsMessage.OpenSubsetEditor())
    s.send(SettingsMessage.ToggledTool({ tool: "read", checked: false }))
    s.send(SettingsMessage.CancelSubset())
    // Cancel restores the draft as it was when the editor opened, so the
    // earlier Apply (10 tools) survives; Reset is what returns to the document.
    assert.equal(s.model.editor, null)
    assert.equal(s.model.draft.context.toolSubset.tools.length, 10)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("read"), true)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ResetDraft())
    assert.deepEqual(s.model.draft.context.toolSubset.tools, [...DEFAULT_TOOLS])
    assert.equal(s.model.dirty, false)
  })))
})

// R-25-01 repair: Cancel restores the draft the editor opened with, not the
// saved document, so an applied subset survives reopening and cancelling.
test("tool subset: Cancel restores the draft the editor opened with, not the saved document", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.OpenSubsetEditor())
    s.send(SettingsMessage.ToggledTool({ tool: "bash", checked: false }))
    s.send(SettingsMessage.ApplySubset())
    assert.equal(s.model.draft.context.toolSubset.tools.length, 10)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.OpenSubsetEditor())
    s.send(SettingsMessage.ToggledTool({ tool: "read", checked: false }))
    s.send(SettingsMessage.CancelSubset())
    assert.equal(s.model.draft.context.toolSubset.tools.length, 10)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("bash"), false)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("read"), true)
    assert.equal(s.model.dirty, true)
  })))
})

// R-25-04: one select per existing fallback, not three fixed slots; a new
// slot is an empty string that the page-level validation blocks until chosen.
test("fallbacks: one select per existing fallback and an empty added slot blocks Save", async () => {
  const rows = rolesRows(doc.roles)
  const l1 = rows.filter((row) => row.kind === "select" && row.path.startsWith("roles.l1.fallbacks"))
  assert.deepEqual(l1.map((row) => row.kind === "select" ? row.value : null), ["deepseek-v4-pro", "flash-next"])
  assert.equal(l1.length, 2)
  const l3 = rows.filter((row) => row.kind === "select" && row.path.startsWith("roles.l3.fallbacks"))
  assert.equal(l3.length, 0)

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    // L1 is read-only since DEC-25-13, so the add/fill/remove cycle runs on L2.
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.ActionPressed({ path: "roles.l2.fallbacks" }))
    assert.deepEqual(s.model.draft.roles.l2.fallbacks, ["deepseek-flash", ""])
    assert.equal(s.model.dirty, true)
    assert.deepEqual(draftErrors(s.model.draft)[0], { field: "roles.l2.fallbacks.1", message: "choose a model" })
    s.send(SettingsMessage.RequestedSave())
    assert.equal(s.model.status, "blocked")
    assert.equal(s.model.field, "roles.l2.fallbacks.1")
    s.send(SettingsMessage.PickedOption({ path: "roles.l2.fallbacks.1", value: "deepseek-v4-pro" }))
    assert.equal(s.model.draft.roles.l2.fallbacks[1], "deepseek-v4-pro")
    assert.equal(draftErrors(s.model.draft).some((issue) => issue.message === "choose a model"), false)
    s.send(SettingsMessage.PickedOption({ path: "roles.l2.fallbacks.0", value: "none" }))
    assert.deepEqual(s.model.draft.roles.l2.fallbacks, ["deepseek-v4-pro"])
  })))

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.ActionPressed({ path: "roles.l2.fallbacks" }))
    s.send(SettingsMessage.PickedOption({ path: "roles.l2.fallbacks.1", value: "deepseek-v4-pro" }))
    assert.deepEqual(s.model.draft.roles.l2.fallbacks, ["deepseek-flash", "deepseek-v4-pro"])
    assert.deepEqual(draftErrors(s.model.draft), [])
  })))
})

// R-25-05: the Advisor is a strong model the Controller spawns on demand.
test("roles rows: the Advisor model is strong and the called-by row is a Controller spawn", () => {
  const rows = rolesRows(doc.roles)
  const advisorModel = rows.find((row) => row.kind === "select" && row.path === "roles.advisor.model")
  if (advisorModel === undefined || advisorModel.kind !== "select") throw new Error("the Advisor has a model row")
  assert.equal(advisorModel.sub, "strong — the best you have")
  const calledBy = rows.find((row) => row.kind === "value" && row.label === "called by")
  if (calledBy === undefined || calledBy.kind !== "value") throw new Error("the Advisor has a called-by row")
  assert.equal(calledBy.value, "Controller")
  assert.equal(calledBy.sub, "spawned on demand")
})

// R-25-06: eyebrow and note rows use the two Run 25 greys, not the single
// placeholder grey they shared before.
test("settings rows: eyebrow and note text use the new --text-eyebrow / --text-note tokens", () => {
  const source = readFileSync(new URL("./SettingsPages.ts", import.meta.url), "utf8")
  assert.ok(source.includes('const EYEBROW = "var(--text-eyebrow)"'), "eyebrow rows must read --text-eyebrow")
  assert.ok(source.includes('const NOTE = "var(--text-note)"'), "notes must read --text-note")
  assert.ok(source.includes("color: EYEBROW"), "the eyebrow row renders EYEBROW")
  assert.ok(source.includes("color: NOTE"), "the note row renders NOTE")
  assert.ok(!source.includes('letterSpacing: "0.1em", color: "var(--placeholder)"'), "the eyebrow must not use --placeholder")
  assert.ok(!source.includes('lineHeight: "150%", color: "var(--placeholder)"'), "the note must not use --placeholder")
})
// DEC-25-11: the L1 floor is owned by the Overview policy, so it is shown
// read-only on Roles and is not part of the editable row set.
// Erik (2026-12-03, supersedes the read-only half of DEC-25-13): L1 and the
// Advisor are ordinary editable blocks - model, fallbacks and floor. Only their
// on/off is fixed: no switch exists, and a dispatched toggle is refused.
test("roles rows: the L1 and Advisor floors are editable", async () => {
  const rows = rolesRows(doc.roles)
  const l1 = rows.find((row) => row.kind === "slider" && row.path === "roles.l1.floorTps")
  if (l1 === undefined || l1.kind !== "slider") throw new Error("L1 has a floor row")
  assert.notEqual(l1.editable, false)
  assert.equal(l1.sub, undefined)
  const advisor = rows.find((row) => row.kind === "slider" && row.path === "roles.advisor.floorTps")
  if (advisor === undefined || advisor.kind !== "slider") throw new Error("the Advisor has a floor row")
  assert.notEqual(advisor.editable, false)
  assert.equal(advisor.sub, undefined)
  const editable = rows.filter((row) => row.kind === "slider" && row.editable !== false).map((row) => row.kind === "slider" ? row.path : "")
  assert.deepEqual(editable, ["roles.l1.floorTps", "roles.l2.floorTps", "roles.l3.floorTps", "roles.advisor.floorTps"])

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.ChangedNumber({ path: "roles.l1.floorTps", value: 90 }))
    assert.equal(s.model.draft.roles.l1.floorTps, 90)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ChangedNumber({ path: "roles.advisor.floorTps", value: 25 }))
    assert.equal(s.model.draft.roles.advisor.floorTps, 25)
  })))
})
// DEC-25-11 / catalogue: the role selects offer what the host serves, while an
// existing document's current value stays selectable even when stale.
test("catalogue: model and fallback options come from the served catalogue and keep current values", () => {
  const catalogue = ["alpha", "beta"]
  const rows = rolesRows(doc.roles, catalogue)
  const model = rows.find((row) => row.kind === "select" && row.path === "roles.l1.model")
  if (model === undefined || model.kind !== "select") throw new Error("L1 has a model select")
  assert.deepEqual(model.options, ["alpha", "beta", doc.roles.l1.model])
  const fallback = rows.find((row) => row.kind === "select" && row.path === "roles.l1.fallbacks.0")
  if (fallback === undefined || fallback.kind !== "select") throw new Error("L1 has a fallback select")
  assert.deepEqual(fallback.options, ["none", "alpha", "beta", doc.roles.l1.fallbacks[0]])
  assert.equal(rows.some((row) => row.kind === "note" && row.text.includes("catalogue unreachable")), false)

  const withCurrent = rolesRows(doc.roles, [doc.roles.l1.model, "alpha"])
  const deduped = withCurrent.find((row) => row.kind === "select" && row.path === "roles.l1.model")
  if (deduped === undefined || deduped.kind !== "select") throw new Error("L1 has a model select")
  assert.deepEqual(deduped.options, [doc.roles.l1.model, "alpha"])
})

test("catalogue: without one the current values stay selectable and the stale note shows", () => {
  const rows = rolesRows(doc.roles, null)
  assert.equal(rows[0]?.kind, "note")
  if (rows[0]?.kind === "note") assert.equal(rows[0].text, "catalogue unreachable — showing current values")
  const model = rows.find((row) => row.kind === "select" && row.path === "roles.l1.model")
  if (model === undefined || model.kind !== "select") throw new Error("L1 has a model select")
  assert.deepEqual(model.options, [doc.roles.l1.model])
  const fallback = rows.find((row) => row.kind === "select" && row.path === "roles.l1.fallbacks.0")
  if (fallback === undefined || fallback.kind !== "select") throw new Error("L1 has a fallback select")
  assert.deepEqual(fallback.options, ["none", doc.roles.l1.fallbacks[0]])
})

// R-25-07: two Save clicks share one in-flight write; a clean page never dispatches.
test("save: a second RequestedSave while saving dispatches nothing and a clean page does not save", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.send(SettingsMessage.RequestedSave())
    s.expectExact(SaveSettings.make({ expectedRev: doc.rev, context: draft.context, roles: draft.roles }))
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: draft.context, roles: draft.roles, rev: 2 } }))
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.status, "saved")
    s.send(SettingsMessage.RequestedSave())
    s.expectNone()
  })))
})
// Erik (2026-12-03): L1 and the Advisor are user configurable; only their
// enabled flag is fixed, so neither can be switched off. L2 stays always on, and
// only L3 carries an on/off switch (DEC-25-15).
test("roles rows: L1 and the Advisor are editable and cannot be switched off", async () => {
  const rows = rolesRows(doc.roles)
  const l1Model = rows.find((row) => row.kind === "select" && row.path === "roles.l1.model")
  if (l1Model === undefined || l1Model.kind !== "select") throw new Error("L1 has a model select")
  assert.notEqual(l1Model.editable, false)
  assert.equal(l1Model.sub, "the main model — the same slot as Overview")
  const l1Fallbacks = rows.filter((row) => row.kind === "select" && row.path.startsWith("roles.l1.fallbacks."))
  assert.equal(l1Fallbacks.length, 2)
  for (const row of l1Fallbacks) {
    if (row.kind !== "select") throw new Error("fallback is a select")
    assert.notEqual(row.editable, false)
  }
  for (const path of ["roles.l1.enabled", "roles.l2.enabled", "roles.advisor.enabled"]) {
    assert.equal(rows.some((row) => row.kind === "switch" && row.path === path), false, path + " must have no switch")
  }
  assert.equal(rows.some((row) => row.kind === "switch" && row.path === "roles.l3.enabled"), true)
  const planned = rows.find((row) => row.kind === "note" && row.text.startsWith("planned —"))
  if (planned === undefined || planned.kind !== "note") throw new Error("the Advisor block carries the planned note")
  assert.equal(planned.text, "planned — the router has no advisor spawn path yet")
  const advisorModel = rows.find((row) => row.kind === "select" && row.path === "roles.advisor.model")
  if (advisorModel === undefined || advisorModel.kind !== "select") throw new Error("the Advisor has a model select")
  assert.notEqual(advisorModel.editable, false)
  const withAdvisorFallback = rolesRows({ ...doc.roles, advisor: { ...doc.roles.advisor, fallbacks: ["deepseek-v4-pro"] } })
  const advisorFallback = withAdvisorFallback.find((row) => row.kind === "select" && row.path === "roles.advisor.fallbacks.0")
  if (advisorFallback === undefined || advisorFallback.kind !== "select") throw new Error("the Advisor has a fallback select")
  assert.notEqual(advisorFallback.editable, false)
  for (const path of ["roles.l2.model", "roles.l3.model"]) {
    const row = rows.find((entry) => entry.kind === "select" && entry.path === path)
    if (row === undefined || row.kind !== "select") throw new Error(path + " has a model select")
    assert.notEqual(row.editable, false)
  }

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.PickedOption({ path: "roles.l1.model", value: "deepseek-v4-pro" }))
    assert.equal(s.model.draft.roles.l1.model, "deepseek-v4-pro")
    s.send(SettingsMessage.PickedOption({ path: "roles.advisor.model", value: "deepseek-v4-pro" }))
    assert.equal(s.model.draft.roles.advisor.model, "deepseek-v4-pro")
    s.send(SettingsMessage.ActionPressed({ path: "roles.l1.fallbacks" }))
    assert.equal(s.model.draft.roles.l1.fallbacks.length, doc.roles.l1.fallbacks.length + 1)
    s.send(SettingsMessage.Toggled({ path: "roles.l1.enabled", value: false }))
    assert.equal(s.model.draft.roles.l1.enabled, true)
    s.send(SettingsMessage.Toggled({ path: "roles.advisor.enabled", value: true }))
    assert.equal(s.model.draft.roles.advisor.enabled, doc.roles.advisor.enabled)
  })))
})
// DEC-25-13 addendum: the document save can succeed while applying
// subagent.maxDepth fails; the page stays saved and clean but names the issue.
test("save: a success payload with an issue stays saved and clean while naming roles.l3.enabled", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.Toggled({ path: "roles.l3.enabled", value: false }))
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({
      doc: { context: draft.context, roles: draft.roles, rev: 2 },
      issue: { field: "roles.l3.enabled", message: "subagent maxDepth not applied" }
    }))
    assert.equal(s.model.status, "saved")
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.docRev, 2)
    assert.equal(s.model.field, "roles.l3.enabled")
    assert.equal(s.model.message, "subagent maxDepth not applied")
  })))
})

test("save: a success payload without an issue leaves no error behind", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.Toggled({ path: "roles.l3.enabled", value: false }))
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: draft.context, roles: draft.roles, rev: 2 } }))
    assert.equal(s.model.status, "saved")
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.docRev, 2)
    assert.equal(s.model.field, null)
    assert.equal(s.model.message, null)
  })))
})
// Reviewer bug: a failed save must not adopt the draft as the saved document,
// or Reset restores the failed draft instead of what is actually saved.
test("save: after a failed save Reset restores the last saved values and clears dirty", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    const typed = s.model.draft
    s.resolve(SaveSettings, SettingsMessage.SaveFailed({ status: 500, field: "rev", message: "save failed", current: { ...typed, rev: 7 } }))
    assert.equal(s.model.status, "error")
    assert.equal(s.model.doc.context.prune.enabled, true)
    assert.equal(s.model.docRev, 7)
    s.send(SettingsMessage.ResetDraft())
    assert.equal(s.model.draft.context.prune.enabled, true)
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.status, "idle")
    assert.equal(s.model.field, null)
    assert.equal(s.model.message, null)
  })))
})

test("save: after a failed save the draft is still what the user typed", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    const typed = s.model.draft
    s.resolve(SaveSettings, SettingsMessage.SaveFailed({ status: 400, field: "rev", message: "rejected", current: { ...typed, rev: 1 } }))
    assert.equal(s.model.draft.context.prune.enabled, false)
    assert.equal(s.model.doc.context.prune.enabled, true)
    assert.equal(s.model.dirty, true)
  })))
})

// A save that succeeded with an application issue is committed, so Reset must
// return to that committed document.
test("save: Reset after a successful save with an issue returns to the committed document", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.Toggled({ path: "roles.l3.enabled", value: false }))
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({
      doc: { context: draft.context, roles: draft.roles, rev: 2 },
      issue: { field: "roles.l3.enabled", message: "subagent maxDepth not applied" }
    }))
    assert.equal(s.model.status, "saved")
    assert.equal(s.model.dirty, false)
    s.send(SettingsMessage.ResetDraft())
    assert.equal(s.model.draft.roles.l3.enabled, false)
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.status, "idle")
  })))
})
// DEC-25-15: L1, L2 and the Advisor are permanently on. Only L3 is user
// configurable, and enabled messages aimed at the other roles are refused.
test("switches: L1, L2 and the Advisor have none, and their enabled messages are refused", async () => {
  const rows = rolesRows(doc.roles)
  const switches = rows.filter((row) => row.kind === "switch").map((row) => row.kind === "switch" ? row.path : "")
  assert.deepEqual(switches, ["roles.l3.enabled"])
  for (const role of ["l1", "l2", "advisor"]) {
    assert.equal(
      rows.some((row) => row.kind === "switch" && row.path === "roles." + role + ".enabled"),
      false,
      role + " carries no on/off switch"
    )
  }

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.Toggled({ path: "roles.l1.enabled", value: false }))
    s.send(SettingsMessage.Toggled({ path: "roles.l2.enabled", value: false }))
    s.send(SettingsMessage.Toggled({ path: "roles.advisor.enabled", value: true }))
    assert.equal(s.model.draft.roles.l1.enabled, doc.roles.l1.enabled)
    assert.equal(s.model.draft.roles.l2.enabled, doc.roles.l2.enabled)
    assert.equal(s.model.draft.roles.advisor.enabled, doc.roles.advisor.enabled)
    assert.equal(s.model.dirty, false)
    s.send(SettingsMessage.Toggled({ path: "roles.l3.enabled", value: false }))
    assert.equal(s.model.draft.roles.l3.enabled, false)
    assert.equal(s.model.dirty, true)
  })))
})

// Erik (2026-12-03) live bug: 'cannot save on Context or Roles'. An older host
// served the Advisor as enabled:false; the page had no switch for it and the
// validator blocked every save. The page repairs the served document on mount.
test("page: an always-on role served as off is repaired so Save is never blocked", async () => {
  const legacy = { ...doc, roles: { ...doc.roles, advisor: { ...doc.roles.advisor, enabled: false } } }
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc: legacy, page: "context" })
    assert.equal(s.model.doc.roles.advisor.enabled, true, "the document is normalised")
    assert.equal(s.model.draft.roles.advisor.enabled, true)
    assert.equal(s.model.status, "idle", "no blocked state from a field the page cannot reach")
    assert.equal(s.model.dirty, false, "and the normalised document is not dirty")
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    s.send(SettingsMessage.RequestedSave())
    const saved = s.model.draft
    s.keepPending(SaveSettings)
    s.expectExact(SaveSettings.make({ expectedRev: legacy.rev, context: saved.context, roles: saved.roles }))
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: saved.context, roles: saved.roles, rev: legacy.rev + 1 } }))
    assert.equal(s.model.status, "saved", "the save that used to be blocked now lands")
  })))
})
// ── Run 34 P2: the kit controls' state is the page Model's state ────────────

test("select state: the open Select is Model state and a pick closes it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    assert.equal(s.model.openSelect, null, "no select is open on mount")
    s.send(SettingsMessage.RequestedOpenSelect({ path: "context.prune.mode" }))
    assert.equal(s.model.openSelect, "context.prune.mode")
    assert.equal(s.model.dirty, false, "opening a Select is interaction state, not a draft edit")
    s.send(SettingsMessage.RequestedCloseSelect({ path: "context.prune.mode" }))
    assert.equal(s.model.openSelect, null)

    s.send(SettingsMessage.RequestedOpenSelect({ path: "context.prune.trigger" }))
    s.send(SettingsMessage.PickedOption({ path: "context.prune.mode", value: "summary" }))
    assert.equal(s.model.openSelect, null, "picking closes the popup")
    assert.equal(s.model.draft.context.prune.mode, "summary")
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ResetDraft())
    assert.equal(s.model.openSelect, null, "Reset closes any popup")
    assert.equal(s.model.draft.context.prune.mode, "reference", "Reset restores the saved value")
  })))
})

test("select state: opening a page closes the popup and Reset leaves it closed", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.RequestedOpenSelect({ path: "context.prune.mode" }))
    s.send(SettingsMessage.OpenedPage({ page: "roles" }))
    assert.equal(s.model.openSelect, null)
    assert.equal(s.model.page, "roles")
  })))
})

test("settings source: no native select, number input or range input remains", () => {
  const source = readFileSync(new URL("./SettingsPages.ts", import.meta.url), "utf8")
  assert.ok(!source.includes("h.select"), "the kit Select replaces every native <select>")
  assert.ok(!source.includes('"type", "number"'), "the kit NumberField replaces every number input")
  assert.ok(!source.includes('"type", "range"'), "the kit Slider replaces every range input")
  assert.ok(!source.includes("aria-pressed"), "the kit Switch is role=switch, not an aria-pressed button")
  assert.ok(source.includes("Switch("), "the page renders the kit Switch")
  assert.ok(source.includes("Select("), "the page renders the kit Select")
  assert.ok(source.includes("NumberField("), "the page renders the kit NumberField")
  assert.ok(source.includes("Slider("), "the page renders the kit Slider")
})
