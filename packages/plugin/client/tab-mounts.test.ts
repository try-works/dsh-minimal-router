import assert from "node:assert/strict"
import { test } from "node:test"
import { planDispose, planTabs, signatureForTab, signatureOf } from "./tab-mounts.ts"
import type { TabInputs } from "./tab-mounts.ts"

const inputs = (overrides: Partial<TabInputs> = {}): TabInputs => ({
  revision: 0,
  view: null,
  overview: null,
  models: [],
  policyError: null,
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
test("signature: a fetchedAt-only change does not change the signature", () => {
  const first = signatureForTab("overview", inputs({ overview: { headroom: { used: 1 }, recent: [], staleAt: "2026-11-28T03:00:00Z", fetchedAt: "2026-11-28T03:01:00Z" } }))
  const later = signatureForTab("overview", inputs({ overview: { headroom: { used: 1 }, recent: [], staleAt: "2026-11-28T03:00:00Z", fetchedAt: "2026-11-28T03:02:00Z" } }))
  assert.equal(first, later)
})

test("signature: a headroom change does not change the overview signature", () => {
  const first = signatureForTab("overview", inputs({ overview: { headroom: { used: 1 }, recent: [], staleAt: "2026-11-28T03:00:00Z", fetchedAt: "2026-11-28T03:01:00Z" } }))
  const later = signatureForTab("overview", inputs({ overview: { headroom: { used: 2 }, recent: [], staleAt: "2026-11-28T03:00:00Z", fetchedAt: "2026-11-28T03:01:00Z" } }))
  assert.equal(first, later)
})

test("signature: a mountKey bump changes the overview signature (editor-closed refresh remounts)", () => {
  const first = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } }, mountKey: 0 }))
  const bumped = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } }, mountKey: 1 }))
  assert.equal(first, "overview:ready:0")
  assert.equal(bumped, "overview:ready:1")
  assert.notEqual(first, bumped)
})

test("plan: a real overview payload change activates the mounted tab, never remounts", () => {
  const mounted = signatureForTab("overview", inputs({ overview: { policy: { rev: 1 } } }))
  const changed = signatureForTab("overview", inputs({ overview: { policy: { rev: 2 } } }))
  const plan = planTabs({ overview: { signature: mounted } }, "overview", changed)
  assert.deepEqual(plan.actions, [{ kind: "activate", id: "overview" }])
  assert.equal(plan.actions.some((action) => action.kind === "dispose"), false)
  assert.equal(plan.actions.some((action) => action.kind === "mount"), false)
})
