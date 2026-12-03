import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { Story } from "@effect/ui/testing"
import { AnnounceEditorState, Overview, OverviewMessage, SavePolicy, engineStatus, floorSliderValue, patchFor, saveResult, sentence } from "./Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

test("story: the scope write is a Command, not an optimistic mutation", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
    // The model is unchanged until the Command result comes back.
    assert.equal(s.model.policy.rev, 1)
    assert.match(sentence(s.model.policy), /Subagents can use local and remote models\./)
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, subagentScope: "remoteOnly", rev: 2 } })
    )
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    assert.equal(s.model.policy.rev, 2)
    assert.match(sentence(s.model.policy), /Subagents can use remote models only\./)
  })))
})

test("story: a 409 surfaces a typed save error without advancing rev", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaveFailed({ key: "subagentScope", status: 409, policy: null, field: null, message: null })
    )
    assert.equal(s.model.policy.rev, 1)
    assert.equal(s.model.saveError, "Policy changed elsewhere — reopen the editor")
  })))
})

test("story: a failed save keeps the editor and its draft", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.OpenEditor({ key: "floorTps", value: "50" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "42" }))
    s.send(OverviewMessage.SaveEditor())
    // The editor stays open while the Command is in flight.
    assert.deepEqual(s.model.editor, { key: "floorTps", draft: "42" })
    assert.equal(s.model.pending, true)
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaveFailed({ key: "floorTps", status: 400, policy: null, field: "floorTps", message: "invalid policy value" })
    )
    // A rejection leaves the draft to retry and shows the server's reason.
    assert.deepEqual(s.model.editor, { key: "floorTps", draft: "42" })
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "invalid policy value")
  })))
})

test("story: a 400 write against a mismatched host says restart DSH, not the bare message", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null, buildMismatch: true })
    s.send(OverviewMessage.OpenEditor({ key: "floorTps", value: "50" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "42" }))
    s.send(OverviewMessage.SaveEditor())
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaveFailed({ key: "floorTps", status: 400, policy: null, field: "floorTps", message: "invalid policy value" })
    )
    // DEC-30-04: against a mismatched host the bare "invalid policy value" is
    // replaced by the restart remedy; the matching-host case above keeps it.
    assert.equal(s.model.saveError, "Host build differs from client build — restart DSH")
  })))
})

test("story: an invalid draft dispatches no SavePolicy and sets saveError", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.OpenEditor({ key: "floorTps", value: "50" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "abc" }))
    s.send(OverviewMessage.SaveEditor())
    // Nothing is pending, and the story's end check fails on a Command it
    // never acknowledged, so a dispatched SavePolicy would fail here.
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "Floor must be a whole number between 0 and 100")
    assert.deepEqual(s.model.editor, { key: "floorTps", draft: "abc" })
    s.send(OverviewMessage.OpenEditor({ key: "subagentScope", value: "localAndRemote" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "everything" }))
    s.send(OverviewMessage.SaveEditor())
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "Scope must be local and remote, local only, or remote only")
    assert.deepEqual(s.model.editor, { key: "subagentScope", draft: "everything" })
  })))
})

test("story: a picked option is validated before SavePolicy", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    // localOnly is a valid subagent scope but not a valid mainScope.
    s.send(OverviewMessage.PickedOption({ key: "mainScope", value: "localOnly" }))
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "Main scope must be local and remote, or remote only")
    assert.equal(s.model.policy.mainScope, "remoteOnly")
    // A valid pick still dispatches the Command, and its result clears the error.
    s.send(OverviewMessage.PickedOption({ key: "mainScope", value: "localAndRemote" }))
    assert.equal(s.model.pending, true)
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, mainScope: "localAndRemote", rev: 2 } })
    )
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, null)
    assert.equal(s.model.policy.mainScope, "localAndRemote")
  })))
})

test("story: issuing CommittedScope does not call fetch", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = (() => { calls += 1; throw new Error("fetch must not run in update") }) as typeof fetch
    try {
      s.send(OverviewMessage.CommittedScope({ scope: "remoteOnly" }))
      assert.equal(calls, 0)
      s.resolve(SavePolicy, OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, subagentScope: "remoteOnly", rev: 2 } }))
      s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    } finally {
      globalThis.fetch = original
    }
  })))
})

test("command mapping: patchFor and saveResult cover success, conflict and invalid", () => {
  assert.deepEqual(patchFor("floorTps", "42"), { floorTps: 42 })
  assert.deepEqual(patchFor("mainModel", "m", [{ provider: "p", model: "m", label: "m" }]), { mainModel: { provider: "p", model: "m", label: "m" } })
  assert.deepEqual(patchFor("mainModel", "missing", []), { mainModel: null })
  assert.deepEqual(patchFor("advisoryModel", "x"), {})
  const ok = saveResult("floorTps", 200, true, { ok: true, policy: { ...fixturePolicy, floorTps: 42, rev: 2 } })
  assert.equal(ok._tag, "PolicySaved")
  if (ok._tag === "PolicySaved") assert.equal(ok.policy.rev, 2)
  const conflictPolicy = { ...fixturePolicy, rev: 7 }
  const conflict = saveResult("floorTps", 409, false, { ok: false, conflict: true, policy: conflictPolicy })
  assert.equal(conflict._tag, "PolicySaveFailed")
  if (conflict._tag === "PolicySaveFailed") {
    assert.equal(conflict.status, 409)
    assert.equal(conflict.policy?.rev, 7)
  }
  const invalid = saveResult("floorTps", 200, true, { ok: true, policy: { nope: true } })
  assert.equal(invalid._tag, "PolicySaveFailed")
})

test("command mapping: a rejected value carries the server field and message", () => {
  const rejected = saveResult("floorTps", 400, false, {
    ok: false,
    error: { field: "floorTps", message: "invalid policy value" }
  })
  assert.equal(rejected._tag, "PolicySaveFailed")
  if (rejected._tag === "PolicySaveFailed") {
    assert.equal(rejected.status, 400)
    assert.equal(rejected.field, "floorTps")
    assert.equal(rejected.message, "invalid policy value")
  }
  // A transport failure has no body, so both fields default to null.
  const unreachable = saveResult("floorTps", 0, false, null)
  assert.equal(unreachable._tag, "PolicySaveFailed")
  if (unreachable._tag === "PolicySaveFailed") {
    assert.equal(unreachable.field, null)
    assert.equal(unreachable.message, null)
  }
})



test("story: a 409 keeps the editor and shows the in-editor conflict notice", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.OpenEditor({ key: "floorTps", value: "50" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "42" }))
    s.send(OverviewMessage.SaveEditor())
    s.resolve(
      SavePolicy,
      OverviewMessage.PolicySaveFailed({ key: "floorTps", status: 409, policy: { ...fixturePolicy, floorTps: 70, rev: 9 }, field: null, message: null })
    )
    assert.deepEqual(s.model.editor, { key: "floorTps", draft: "42" })
    assert.equal(s.model.policy.rev, 9)
    assert.equal(s.model.conflict?.rev, 9)
    assert.equal(s.model.conflict?.value, "70")
    s.send(OverviewMessage.UseReloadedValue())
    assert.equal(s.model.editor?.draft, "70")
    assert.equal(s.model.conflict, null)
  })))
})

test("story: SetDraft normalises the floor draft and keeps non-numeric text verbatim", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null })
    s.send(OverviewMessage.OpenEditor({ key: "floorTps", value: "50" }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    s.send(OverviewMessage.SetDraft({ value: "999" }))
    assert.equal(s.model.editor?.draft, "100")
    s.send(OverviewMessage.SetDraft({ value: "abc" }))
    assert.equal(s.model.editor?.draft, "abc")
    s.send(OverviewMessage.SetDraft({ value: "42.6" }))
    assert.equal(s.model.editor?.draft, "43")
    s.send(OverviewMessage.SetDraft({ value: "0" }))
    assert.equal(s.model.editor?.draft, "0")
    // The control and the label agree on the same stored draft for a numeric
    // value: floorSliderValue returns "0", matching the verbatim label.
    assert.equal(floorSliderValue("0", 50), "0")
    assert.equal(floorSliderValue("999", 50), "100")
    assert.equal(floorSliderValue("abc", 42), "42")
    assert.equal(floorSliderValue("", 42), "42")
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

test("story: an unknown mainModel dispatches no command and sets saveError", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [{ provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }], policyError: null })
    s.send(OverviewMessage.PickedOption({ key: "mainModel", value: "Not A Real Model" }))
    assert.equal(s.model.pending, false)
    assert.equal(s.model.saveError, "Unknown model")
    assert.equal(s.model.policy.mainModel?.label, "DeepSeek 4.1 Flash")
  })))
})

test("story: picking a discovered model writes the provider/model/label reference", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const ref = { provider: "deepseek-official", model: "deepseek-flash", label: "DeepSeek 4.1 Flash" }
    const s = yield* Story.make(Overview, { initialPolicy: fixturePolicy, overview: null, models: [ref], policyError: null })
    s.send(OverviewMessage.PickedOption({ key: "mainModel", value: "deepseek-flash" }))
    assert.equal(s.model.pending, true)
    s.resolve(SavePolicy, OverviewMessage.PolicySaved({ policy: { ...fixturePolicy, mainModel: ref, rev: 2 } }))
    s.resolve(AnnounceEditorState, OverviewMessage.EditorStateAnnounced())
    assert.deepEqual(s.model.policy.mainModel, ref)
    assert.equal(s.model.pending, false)
  })))
})

