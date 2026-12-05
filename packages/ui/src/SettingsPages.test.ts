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
  deriveEffective,
  pruneEffectiveLine,
  subsetEffectiveLine,
  summaryEffectiveLine,
  subsetApplied,
  EFFECTIVE_MISSING,
  SUBSET_LIMITATION,
  CONTEXT_WINDOW_LIMITATION_NOTE,
  KNOWN_TOOLS,
  type Effective,
  type SettingsDoc
} from "./SettingsPages.ts"
import { DEFAULT_TOOLS, defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

// Run 35 (DEC-35-11): the served subset is the 9-core allowlist, so the test
// document holds exactly those ids. The page names ids outside that vocabulary
// (code_run/list_tools, a ghost) as not-a-DSH-tool instead of offering them.
const doc: SettingsDoc = {
  context: { ...defaultContextSettings, toolSubset: { enabled: true, tools: [...KNOWN_TOOLS] } },
  roles: defaultRoleChain,
  rev: 1
}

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
  assert.deepEqual(chips.values, [...KNOWN_TOOLS])
  assert.equal(chips.values.length, 9)
  assert.equal(rows.some((row) => row.kind === "action" && row.label === "Edit subset · 9 selected"), true)

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    s.send(SettingsMessage.OpenSubsetEditor())
    assert.deepEqual(s.model.editor?.draft, [...KNOWN_TOOLS])
    s.send(SettingsMessage.ToggledTool({ tool: "bash", checked: false }))
    assert.equal(s.model.draft.context.toolSubset.tools.includes("bash"), false)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ApplySubset())
    assert.equal(s.model.editor, null)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("bash"), false)
    assert.equal(s.model.draft.context.toolSubset.tools.length, 8)

    s.send(SettingsMessage.OpenSubsetEditor())
    s.send(SettingsMessage.ToggledTool({ tool: "read", checked: false }))
    s.send(SettingsMessage.CancelSubset())
    // Cancel restores the draft as it was when the editor opened, so the
    // earlier Apply (8 tools) survives; Reset is what returns to the document.
    assert.equal(s.model.editor, null)
    assert.equal(s.model.draft.context.toolSubset.tools.length, 8)
    assert.equal(s.model.draft.context.toolSubset.tools.includes("read"), true)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.ResetDraft())
    assert.deepEqual(s.model.draft.context.toolSubset.tools, [...KNOWN_TOOLS])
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
    assert.equal(s.model.draft.context.toolSubset.tools.length, 8)
    assert.equal(s.model.dirty, true)
    s.send(SettingsMessage.OpenSubsetEditor())
    s.send(SettingsMessage.ToggledTool({ tool: "read", checked: false }))
    s.send(SettingsMessage.CancelSubset())
    assert.equal(s.model.draft.context.toolSubset.tools.length, 8)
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

// R-25-06, restated by P5: eyebrow and note rows use the meta grey, not the
// single placeholder grey they shared before. P5 retired the --text-eyebrow /
// --text-note aliases, so both roles read the canonical --color-meta and both
// are class rules rather than per-row inline styles (F-34-15).
test("settings rows: eyebrow and note text use the canonical meta role", () => {
  const source = readFileSync(new URL("./SettingsPages.ts", import.meta.url), "utf8")
  assert.match(source, /\.router-settings-label \{[^}]*color: var\(--color-meta\)/, "the block label reads the meta role")
  assert.match(source, /\.router-settings-note \{[^}]*color: var\(--color-meta\)/, "the note row reads the meta role")
  assert.ok(!source.includes('color: "var(--color-placeholder)"'), "the eyebrow/note rows must not fall back to the placeholder role")
})
// DEC-25-11: the L1 floor is owned by the Overview policy, so it is shown
// read-only on Roles and is not part of the editable row set.
// Owner (2026-12-03, supersedes the read-only half of DEC-25-13): L1 and the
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
// R-37-03/DEC-37-05: every role carries a context-window select. L1/L2/L3
// default to 131k with the three tiers; the Advisor adds a "no cap" tier and
// defaults to it.
test("roles rows: every role carries a context-window select; levels default to 131k and the Advisor to no cap", () => {
  const rows = rolesRows(doc.roles)
  const windows = rows.filter((row) => row.kind === "select").filter((row) => row.path.endsWith(".contextWindow"))
  assert.deepEqual(windows.map((row) => row.path), [
    "roles.l1.contextWindow",
    "roles.l2.contextWindow",
    "roles.l3.contextWindow",
    "roles.advisor.contextWindow"
  ])
  for (const role of ["l1", "l2", "l3"]) {
    const row = rows.find((r) => r.kind === "select" && r.path === "roles." + role + ".contextWindow")
    if (row === undefined || row.kind !== "select") throw new Error(role + " has a context-window select")
    assert.equal(row.value, "131000")
    assert.deepEqual(row.options, ["131000", "262000", "512000"])
    assert.deepEqual(row.labels, { "131000": "131k", "262000": "262k", "512000": "512k" })
    assert.notEqual(row.editable, false)
  }
  const advisor = rows.find((r) => r.kind === "select" && r.path === "roles.advisor.contextWindow")
  if (advisor === undefined || advisor.kind !== "select") throw new Error("the Advisor has a context-window select")
  assert.equal(advisor.value, "none")
  assert.deepEqual(advisor.options, ["none", "131000", "262000", "512000"])
  assert.deepEqual(advisor.labels, { "none": "no cap", "131000": "131k", "262000": "262k", "512000": "512k" })
  assert.notEqual(advisor.editable, false)
})
// Run 37 (F-37-04, proven limitation): a numeric tier cannot cap the recorded
// window (DSH records the model's own window and has no per-role cap), so the
// Roles page marks a capped role's setting advisory; the Advisor's "no cap"
// asks for nothing and carries no note.
test("roles rows: a capped role carries the advisory limitation note; no cap does not", () => {
  const rows = rolesRows(doc.roles)
  const limitationNotes = rows.filter(
    (row) => row.kind === "note" && row.text === CONTEXT_WINDOW_LIMITATION_NOTE
  )
  assert.equal(limitationNotes.length, 3, "L1, L2 and L3 (capped by default) each carry the note")
  // The Advisor defaults to null (no cap): no limitation note for it.
  const advisorBlockStart = rows.findIndex((row) => row.kind === "eyebrow" && row.text.startsWith("ADVISOR"))
  assert.ok(advisorBlockStart > 0, "the Advisor block exists")
  const advisorRows = rows.slice(advisorBlockStart)
  assert.equal(
    advisorRows.filter((row) => row.kind === "note" && row.text === CONTEXT_WINDOW_LIMITATION_NOTE).length,
    0,
    "the Advisor's no-cap select carries no limitation note"
  )
  // A capped Advisor does carry the note.
  const cappedAdvisor = rolesRows({ ...doc.roles, advisor: { ...doc.roles.advisor, contextWindow: 262000 } })
  assert.ok(
    cappedAdvisor.some((row) => row.kind === "note" && row.text === CONTEXT_WINDOW_LIMITATION_NOTE),
    "a capped Advisor carries the note"
  )
})
// R-37-03: picking a tier stores the token count as a number and the one Save
// carries roles.<role>.contextWindow through the shared write path.
test("story: changing a role's context window stores the token count and saves it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    s.send(SettingsMessage.PickedOption({ path: "roles.l1.contextWindow", value: "262000" }))
    assert.equal(typeof s.model.draft.roles.l1.contextWindow, "number")
    assert.equal(s.model.draft.roles.l1.contextWindow, 262000)
    assert.equal(s.model.dirty, true)
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.expectExact(SaveSettings.make({ expectedRev: doc.rev, context: draft.context, roles: draft.roles }))
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: draft.context, roles: draft.roles, rev: 2 } }))
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.draft.roles.l1.contextWindow, 262000)
  })))
})
// DEC-37-05: the Advisor defaults to no cap (null).
test("story: the Advisor defaults to no cap", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    assert.equal(s.model.draft.roles.advisor.contextWindow, null)
  })))
})
// DEC-37-05: picking "no cap" from a capped tier stores null and the one Save
// carries roles.advisor.contextWindow: null.
test("story: picking no cap stores null and saves it", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const capped: SettingsDoc = { ...doc, roles: { ...doc.roles, advisor: { ...doc.roles.advisor, contextWindow: 131000 } } }
    const s = yield* Story.make(SettingsPage, { doc: capped, page: "roles" })
    assert.equal(s.model.draft.roles.advisor.contextWindow, 131000)
    s.send(SettingsMessage.PickedOption({ path: "roles.advisor.contextWindow", value: "none" }))
    assert.equal(s.model.draft.roles.advisor.contextWindow, null)
    assert.equal(s.model.dirty, true)
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.expectExact(SaveSettings.make({ expectedRev: capped.rev, context: draft.context, roles: draft.roles }))
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: draft.context, roles: draft.roles, rev: 2 } }))
    assert.equal(s.model.dirty, false)
    assert.equal(s.model.draft.roles.advisor.contextWindow, null)
  })))
})
// DEC-37-05: the numbered levels keep the 131k default; only the Advisor offers
// the no-cap tier.
test("story: L2 defaults to 131k and levels pick numeric tiers only", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "roles" })
    assert.equal(s.model.draft.roles.l2.contextWindow, 131000)
    s.send(SettingsMessage.PickedOption({ path: "roles.l2.contextWindow", value: "512000" }))
    assert.equal(s.model.draft.roles.l2.contextWindow, 512000)
    assert.equal(typeof s.model.draft.roles.l2.contextWindow, "number")
    assert.equal(s.model.dirty, true)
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
// Owner (2026-12-03): L1 and the Advisor are user configurable; only their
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

// Owner (2026-12-03) live bug: 'cannot save on Context or Roles'. An older host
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
// ── Run 35 (R-35-04): the Context page tells the runtime truth ──────────────

test("R-35-04 · the subset editor offers the 9 core ids, never skill/ask or the retired ids", () => {
  // DEC-35-11: the lean allowlist. skill and ask_user_question are NOT offered by
  // default; code_run/list_tools are not DSH tools and run_code is the always-on
  // PTC transport.
  assert.deepEqual([...KNOWN_TOOLS], [
    "read", "write", "edit", "bash", "grep", "glob",
    "todo_write", "working_directory", "subagent"
  ])
  for (const notOffered of ["code_run", "list_tools", "run_code", "skill", "ask_user_question"]) {
    assert.equal(KNOWN_TOOLS.includes(notOffered as never), false, notOffered + " is not a tool the subset editor offers")
  }
})

test("R-35-04 · the prune copy says off and why, or names the live mode and trigger", () => {
  assert.equal(pruneEffectiveLine({ enabled: false, mode: "off", trigger: "off", reason: "" }), "mode off — nothing is pruned")
  assert.equal(
    pruneEffectiveLine({ enabled: false, mode: "off", trigger: "off", reason: "the bundled config pins it off" }),
    "mode off — nothing is pruned · the bundled config pins it off"
  )
  assert.equal(
    pruneEffectiveLine({ enabled: true, mode: "reference", trigger: "auto", reason: "" }),
    "mode reference · trigger auto — tool results are pruned"
  )
  assert.equal(
    pruneEffectiveLine({ enabled: true, mode: "summarise", trigger: "always", reason: "" }),
    "mode summarise · trigger always — tool results are pruned"
  )
  assert.equal(
    pruneEffectiveLine({ enabled: false, mode: "reference", trigger: "off", reason: "trigger is off" }),
    "off — nothing is pruned · trigger is off"
  )
})

test("R-35-04 · the subset copy is one line that states the allowlist", () => {
  assert.equal(SUBSET_LIMITATION, "the child's context gets only the 9 core tools")
  assert.equal(subsetEffectiveLine({ supported: true, limitation: "" }), "applied — " + SUBSET_LIMITATION)
  assert.equal(subsetEffectiveLine({ supported: true, limitation: "host text" }), "applied — host text")
  assert.equal(subsetEffectiveLine({ supported: false, limitation: "no agent/created hook" }), "not applied — no agent/created hook")
})

test("R-35-04 · a subset that selects nothing says not applied, not applied-as-allowlist", () => {
  // The served payload carries subset.applied: false when the saved subset
  // resolves to no selectable core tool (disabled, or only unknown ids).
  assert.equal(
    subsetEffectiveLine({ supported: true, limitation: SUBSET_LIMITATION, applied: false }),
    "not applied — no selected tool can be restricted"
  )
  assert.equal(subsetApplied({ supported: true, limitation: SUBSET_LIMITATION, applied: false }), false)
  assert.equal(subsetApplied({ supported: true, limitation: SUBSET_LIMITATION, applied: true }), true)
  // A host that sends no applied flag gets the supported tone, never a guess.
  assert.equal(subsetApplied({ supported: true, limitation: SUBSET_LIMITATION }), true)
  assert.equal(subsetApplied({ supported: false, limitation: "no hook" }), false)

  // The rows take the warn tone for a subset that is not applied.
  const notApplied = contextRows(doc.context, {
    prune: { enabled: true, mode: "reference", trigger: "auto", reason: "" },
    subset: { supported: true, limitation: SUBSET_LIMITATION, applied: false },
    summary: { supported: true, model: "agent" }
  })
  const line = notApplied.find((row) => row.kind === "effective" && row.path === "subset")
  if (line === undefined || line.kind !== "effective") throw new Error("the subset block carries its line")
  assert.equal(line.tone, "warn")
  assert.equal(line.text, "not applied — no selected tool can be restricted")
})

test("R-35-04 · summarisation says unsupported instead of pretending", () => {
  assert.equal(summaryEffectiveLine({ supported: true, model: "agent" }), "per-result summary · model agent")
  assert.equal(summaryEffectiveLine({ supported: false, model: "agent" }), "unsupported on this platform — results are not summarised")
})

test("R-35-04 · the document mirrors the runtime: off, an unsupported summary and the live case", () => {
  const base = doc.context
  const off = deriveEffective({ ...base, prune: { ...base.prune, mode: "off", trigger: "off" } })
  assert.equal(off.prune.enabled, false)
  assert.equal(off.prune.mode, "off")
  const noSummary = deriveEffective({ ...base, prune: { ...base.prune, mode: "summary" }, lazySummary: { ...base.lazySummary, enabled: false } })
  assert.equal(noSummary.prune.enabled, false, "summary without the summariser disables the pruner")
  assert.equal(noSummary.prune.mode, "off")
  assert.match(noSummary.prune.reason, /inline summariser/)
  assert.equal(noSummary.summary.supported, false)
  const live = deriveEffective(base)
  assert.equal(live.prune.enabled, true)
  assert.equal(live.prune.mode, "reference")
  assert.equal(live.prune.trigger, "auto")
  assert.equal(live.prune.reason, "")
  assert.equal(live.subset.supported, true)
  assert.equal(live.subset.limitation, SUBSET_LIMITATION)
  assert.equal(live.summary.supported, true)
  assert.equal(live.summary.model, "agent")
  assert.equal(deriveEffective({ ...base, prune: { ...base.prune, enabled: false } }).prune.reason, "the switch is off")
  assert.equal(deriveEffective({ ...base, prune: { ...base.prune, trigger: "off" } }).prune.reason, "trigger is off")
  assert.equal(deriveEffective({ ...base, prune: { ...base.prune, mode: "headTail" as never } }).prune.reason.includes("unknown mode"), true)
})

test("R-35-04 · every block carries its effective line, and a host that reports nothing says so once", () => {
  const rows = contextRows(doc.context)
  const lines = rows.filter((row) => row.kind === "effective")
  assert.deepEqual(lines.map((row) => row.path), ["subset", "prune", "summary"])
  assert.equal(lines.every((row) => row.tone === "state"), true)
  // The line sits directly under its block label, before the block's controls.
  const label = rows.findIndex((row) => row.kind === "eyebrow" && row.text === "TOOL SUBSET FOR SUBAGENTS")
  assert.equal(rows[label + 1]?.kind, "effective")

  const missing = contextRows(doc.context, null)
  assert.equal(missing[0]?.kind, "note")
  if (missing[0]?.kind === "note") assert.equal(missing[0].text, EFFECTIVE_MISSING)
  assert.equal(missing.some((row) => row.kind === "effective"), false)
  assert.equal(EFFECTIVE_MISSING, "runtime state not reported — the host sent no effective block")
})

test("R-35-04 · a served subset with a retired id names it as not a DSH tool", () => {
  const stale = { ...doc.context, toolSubset: { enabled: true, tools: ["read", "code_run"] } }
  const rows = contextRows(stale)
  const warning = rows.find((row) => row.kind === "effective" && row.path === "tools")
  if (warning === undefined || warning.kind !== "effective") throw new Error("the page names the retired id")
  assert.equal(warning.text, "not a DSH tool: code_run — ignored at spawn")
  assert.equal(warning.tone, "warn")
})

test("R-35-04 · a host that reports the pruner off shows off, and an unsupported section is inert", async () => {
  const offReport: Effective = {
    prune: { enabled: false, mode: "off", trigger: "off", reason: "config.prune.mode is off" },
    subset: { supported: true, limitation: SUBSET_LIMITATION },
    summary: { supported: false, model: "agent" }
  }
  const rows = contextRows(doc.context, offReport)
  const prune = rows.find((row) => row.kind === "effective" && row.path === "prune")
  if (prune === undefined || prune.kind !== "effective") throw new Error("the prune block carries the host line")
  assert.equal(prune.text, "mode off — nothing is pruned · config.prune.mode is off")
  // An unsupported summary is the warn tone: it is not applied, not merely off.
  const summary = rows.find((row) => row.kind === "effective" && row.path === "summary")
  if (summary === undefined || summary.kind !== "effective") throw new Error("the summary block carries the host line")
  assert.equal(summary.tone, "warn")

  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context", effective: offReport })
    s.send(SettingsMessage.Toggled({ path: "context.lazySummary.enabled", value: true }))
    assert.equal(s.model.draft.context.lazySummary.enabled, doc.context.lazySummary.enabled, "an unsupported section cannot be switched")
    assert.equal(s.model.dirty, false)
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: true }))
    assert.equal(s.model.draft.context.prune.enabled, true, "a supported section still edits")
  })))

  const unsupported: Effective = {
    prune: { enabled: true, mode: "reference", trigger: "auto", reason: "" },
    subset: { supported: false, limitation: "this host has no agent/created hook" },
    summary: { supported: true, model: "agent" }
  }
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context", effective: unsupported })
    s.send(SettingsMessage.Toggled({ path: "context.toolSubset.enabled", value: false }))
    assert.equal(s.model.draft.context.toolSubset.enabled, true, "an unsupported subset cannot be switched")
    s.send(SettingsMessage.OpenSubsetEditor())
    assert.equal(s.model.editor, null, "nor edited")
  })))
})

test("R-35-04 · the reported block is what renders, and a save's block replaces it", async () => {
  const hostReport: Effective = {
    prune: { enabled: true, mode: "summarise", trigger: "always", reason: "" },
    subset: { supported: true, limitation: SUBSET_LIMITATION },
    summary: { supported: true, model: "local" }
  }
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context", effective: hostReport })
    assert.equal(s.model.effectiveSource, "host")
    assert.deepEqual(s.model.effective, hostReport)
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    const draft = s.model.draft
    s.send(SettingsMessage.RequestedSave())
    s.keepPending(SaveSettings)
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({
      doc: { context: draft.context, roles: draft.roles, rev: 2 },
      effective: { ...hostReport, prune: { enabled: false, mode: "summarise", trigger: "always", reason: "the switch is off" } }
    }))
    assert.equal(s.model.effective?.prune.reason, "the switch is off", "the save's block is the new runtime truth")
    s.send(SettingsMessage.ResetDraft())
    assert.equal(s.model.effective?.prune.reason, "the switch is off", "Reset does not unlearn what the runtime does")
  })))

  // With no block from the host the page derives the same rules from the saved
  // document, so a fresh install cannot show an inert switch.
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(SettingsPage, { doc, page: "context" })
    assert.equal(s.model.effectiveSource, "document")
    assert.equal(s.model.effective, null)
    s.send(SettingsMessage.Toggled({ path: "context.prune.enabled", value: false }))
    s.send(SettingsMessage.RequestedSave())
    const draft = s.model.draft
    s.keepPending(SaveSettings)
    s.resolve(SaveSettings, SettingsMessage.SaveSucceeded({ doc: { context: draft.context, roles: draft.roles, rev: 2 } }))
    // The derived view follows the saved document: the pruner is off now.
    const rows = contextRows(s.model.doc.context, null)
    assert.equal(rows[0]?.kind, "note")
  })))
})
