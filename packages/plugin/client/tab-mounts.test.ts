import assert from "node:assert/strict"
import { test } from "node:test"
import { planDispose, planOverviewRefresh, planTabs, signatureForTab, signatureOf } from "./tab-mounts.ts"
import type { TabInputs } from "./tab-mounts.ts"

const inputs = (overrides: Partial<TabInputs> = {}): TabInputs => ({
  revision: 0,
  view: null,
  overview: null,
  models: [],
  policyError: null,
  overviewError: null,
  mountKey: 0,
  ...overrides
})

test("signature: the overview ignores revision, the evidence view and payload data", () => {
  const first = signatureForTab("overview", inputs({ revision: 0, overview: { policy: { rev: 1 } } }))
  const later = signatureForTab(
    "overview",
    inputs({ revision: 9, view: { status: "loading" }, overview: { policy: { rev: 1 } } })
  )
  assert.equal(first, later)
  assert.equal(first, signatureForTab("overview", inputs({ overview: { policy: { rev: 2 } } })))
  assert.equal(first, signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } }, models: [{ provider: "p", model: "m", label: "m" }] })))
})

test("signature: the overview distinguishes loading from ready only", () => {
  const loading = signatureForTab("overview", inputs({ overview: null }))
  const ready = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } } }))
  assert.equal(loading, "overview:loading")
  assert.equal(ready, "overview:ready:0")
  assert.notEqual(loading, ready)
})

test("signature: an overview read error is its own state and remounts on change", () => {
  const loading = signatureForTab("overview", inputs({ overview: null, overviewError: null }))
  const error = signatureForTab("overview", inputs({ overview: null, overviewError: "Cannot reach the router host." }))
  const otherError = signatureForTab("overview", inputs({ overview: null, overviewError: "Unauthorized — reload." }))
  assert.equal(loading, "overview:loading")
  assert.equal(error, "overview:error:Cannot reach the router host.")
  assert.notEqual(loading, error)
  assert.notEqual(error, otherError)
})

test("signature: an evidence tab follows its own view and the revision", () => {
  const first = signatureForTab("models", inputs({ revision: 1, view: { status: "ready", kind: "models" } }))
  const same = signatureForTab("models", inputs({ revision: 1, view: { status: "ready", kind: "models" } }))
  assert.equal(first, same)
  assert.notEqual(first, signatureForTab("models", inputs({ revision: 2, view: { status: "ready", kind: "models" } })))
  assert.notEqual(first, signatureForTab("models", inputs({ revision: 1, view: { status: "loading" } })))
})

test("signature: unserializable and undefined values do not throw", () => {
  const cycle: Record<string, unknown> = {}
  cycle.self = cycle
  assert.equal(typeof signatureOf(cycle), "string")
  assert.equal(typeof signatureOf(undefined), "string")
  assert.equal(signatureOf({ a: 1 }), signatureOf({ a: 1 }))
})

test("plan: the first activation mounts one tab", () => {
  const plan = planTabs({}, "overview", "sig-a")
  assert.deepEqual(plan.actions, [{ kind: "mount", id: "overview", signature: "sig-a" }])
  assert.deepEqual(plan.registry, { overview: { signature: "sig-a" } })
})

test("plan: a switch hides the old tab without mounting or disposing it", () => {
  const plan = planTabs({ overview: { signature: "sig-a" } }, "models", "sig-b")
  assert.deepEqual(plan.actions, [
    { kind: "hide", id: "overview" },
    { kind: "mount", id: "models", signature: "sig-b" }
  ])
  assert.equal(plan.actions.some((action) => action.kind === "dispose"), false)
  assert.deepEqual(plan.registry, {
    overview: { signature: "sig-a" },
    models: { signature: "sig-b" }
  })
})

test("plan: returning with an unchanged signature activates without remounting", () => {
  const plan = planTabs(
    { overview: { signature: "sig-a" }, models: { signature: "sig-b" } },
    "overview",
    "sig-a"
  )
  assert.deepEqual(plan.actions, [
    { kind: "hide", id: "models" },
    { kind: "activate", id: "overview" }
  ])
  assert.deepEqual(plan.registry, {
    overview: { signature: "sig-a" },
    models: { signature: "sig-b" }
  })
})

test("plan: a changed signature disposes the old content and mounts again", () => {
  const plan = planTabs(
    { overview: { signature: "sig-a" }, models: { signature: "sig-b" } },
    "overview",
    "sig-c"
  )
  assert.deepEqual(plan.actions, [
    { kind: "hide", id: "models" },
    { kind: "dispose", id: "overview" },
    { kind: "mount", id: "overview", signature: "sig-c" }
  ])
  assert.deepEqual(plan.registry, {
    overview: { signature: "sig-c" },
    models: { signature: "sig-b" }
  })
})

test("plan: unmounting the page disposes everything", () => {
  const disposal = planDispose({ overview: { signature: "sig-a" }, models: { signature: "sig-b" } })
  assert.deepEqual(disposal.actions, [
    { kind: "dispose", id: "overview" },
    { kind: "dispose", id: "models" }
  ])
  assert.deepEqual(disposal.registry, {})
})

test("plan: a disposed registry is disposed exactly once", () => {
  const disposal = planDispose({})
  assert.deepEqual(disposal.actions, [])
  assert.deepEqual(disposal.registry, {})
})
test("signature: the pure tab signature is payload-independent (only loading and the mount key matter)", () => {
  const base = { headroom: { used: 1 }, recent: [], staleAt: "2026-11-28T03:00:00Z", fetchedAt: "2026-11-28T03:01:00Z" }
  const first = signatureForTab("overview", inputs({ overview: base }))
  assert.equal(first, signatureForTab("overview", inputs({ overview: { ...base, fetchedAt: "2026-11-28T03:02:00Z" } })))
  assert.equal(first, signatureForTab("overview", inputs({ overview: { ...base, headroom: { used: 2 } } })))
})

test("signature: a mountKey bump changes the overview signature (editor-closed refresh remounts)", () => {
  const first = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } }, mountKey: 0 }))
  const bumped = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } }, mountKey: 1 }))
  assert.equal(first, "overview:ready:0")
  assert.equal(bumped, "overview:ready:1")
  assert.notEqual(first, bumped)
})

test("plan: an unchanged mount key activates the mounted tab (editor-open refresh, no remount)", () => {
  const mounted = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } } }))
  const changed = signatureForTab("overview", inputs({ overview: { policy: { rev: 2 } } }))
  const plan = planTabs({ overview: { signature: mounted } }, "overview", changed)
  assert.deepEqual(plan.actions, [{ kind: "activate", id: "overview" }])
  assert.equal(plan.actions.some((action) => action.kind === "dispose"), false)
  assert.equal(plan.actions.some((action) => action.kind === "mount"), false)
})

test("refresh: a models-only payload change bumps the key with no editor and delivers with one", () => {
  const keyOf = (models: readonly { provider: string; model: string; label: string }[]) =>
    signatureOf({ overview: { policy: { rev: 1 } }, models, policyError: null })
  const before = keyOf([])
  const after = keyOf([{ provider: "p", model: "m", label: "m" }])
  assert.notEqual(before, after, "the payload key includes models")
  // editor closed -> remount
  assert.deepEqual(planOverviewRefresh(before, after, false), { bumpKey: true, deliverEvent: false })
  // editor open -> in-place event (keep the draft)
  assert.deepEqual(planOverviewRefresh(before, after, true), { bumpKey: false, deliverEvent: true })
})

test("refresh: an unchanged payload key does nothing", () => {
  const key = "k"
  assert.deepEqual(planOverviewRefresh(key, key, false), { bumpKey: false, deliverEvent: false })
  assert.deepEqual(planOverviewRefresh(key, key, true), { bumpKey: false, deliverEvent: false })
})

test("refresh: a fetchedAt-only change still counts as a payload change (the shell remounts on it)", () => {
  const before = signatureOf({ overview: { headroom: { used: 1 }, fetchedAt: "a" }, models: [], policyError: null })
  const after = signatureOf({ overview: { headroom: { used: 1 }, fetchedAt: "b" }, models: [], policyError: null })
  assert.notEqual(before, after)
  assert.deepEqual(planOverviewRefresh(before, after, false), { bumpKey: true, deliverEvent: false })
})
