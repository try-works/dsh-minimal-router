import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect } from "effect"
import { createSettingsApi, SettingsConflict, SettingsInvalid, type RouterSettings } from "./settings-api.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

const initial: RouterSettings = { context: defaultContextSettings, roles: defaultRoleChain, rev: 1 }
const api = () => Effect.runPromise(createSettingsApi(initial))

test("settings: get returns the document with both fragments and its rev", async () => {
  const a = await api()
  const value = await Effect.runPromise(a.get)
  assert.deepEqual(value, initial)
})

test("settings: a context patch validates, applies and bumps the rev", async () => {
  const a = await api()
  const context = { ...defaultContextSettings, prune: { ...defaultContextSettings.prune, keepTail: 2000 } }
  const next = await Effect.runPromise(a.write({ context }, 1))
  assert.equal(next.rev, 2)
  assert.equal(next.context.prune.keepTail, 2000)
  assert.deepEqual(next.roles, defaultRoleChain)
})

test("settings: a stale rev is a conflict that carries the current document", async () => {
  const a = await api()
  const error = await Effect.runPromise(Effect.flip(a.write({ roles: defaultRoleChain }, 7)))
  assert.ok(error instanceof SettingsConflict)
  assert.equal(error.current.rev, 1)
})

test("settings: invalid context is rejected with the field the page must mark", async () => {
  const a = await api()
  const context = { ...defaultContextSettings, prune: { ...defaultContextSettings.prune, keepHead: 15000, keepTail: 9000 } }
  const error = await Effect.runPromise(Effect.flip(a.write({ context }, 1)))
  assert.ok(error instanceof SettingsInvalid)
  assert.equal(error.field, "context.prune.keepTail")
})

test("settings: invalid roles are rejected with the field", async () => {
  const a = await api()
  const roles = { ...defaultRoleChain, l1: { ...defaultRoleChain.l1, fallbacks: ["deepseek-v4-pro", "deepseek-v4-pro"] } }
  const error = await Effect.runPromise(Effect.flip(a.write({ roles }, 1)))
  assert.ok(error instanceof SettingsInvalid)
  assert.equal(error.field, "roles.l1.fallbacks.1")
})

test("settings: an unknown key is refused rather than stored", async () => {
  const a = await api()
  const error = await Effect.runPromise(Effect.flip(a.write({ nope: true } as never, 1)))
  assert.ok(error instanceof SettingsInvalid)
  assert.equal(error.field, "nope")
})

test("settings: writing the same document returns it without bumping the rev", async () => {
  const a = await api()
  const same = await Effect.runPromise(a.write({}, 1))
  assert.equal(same.rev, 1)
})
