import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"
import {
  roleSettingValue,
  roleSettingsSaveRequest,
  setPath,
  settingsSaveOutcome,
  settingsSaveRequest,
  withRoleSetting,
  type SettingsDoc
} from "./settings-save.ts"

// DEC-34-13 (Owner, 2026-12-03): "roles page and overview page needs to be
// changing the same settings". The Roles page and the Overview build ONE
// settings write: same URL, same If-Match rev, same body bytes.

const doc: SettingsDoc = {
  context: defaultContextSettings,
  roles: defaultRoleChain,
  rev: 4,
  catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
}

test("convergence: the Roles page and the Overview build one byte-identical settings save", () => {
  const path = "roles.l1.model"
  const value = "deepseek-v4-pro"
  // What the Roles page's RequestedSave sends: its draft, changed by the same
  // setPath edit the row uses, with the rev it loaded.
  const draft = setPath(doc, path, value)
  const rolesPage = settingsSaveRequest(draft.rev, draft.context, draft.roles)
  // What the Overview's role chip sends.
  const overview = roleSettingsSaveRequest(doc, path, value)
  assert.equal(overview.url, rolesPage.url, "one endpoint")
  assert.equal(overview.init.method, rolesPage.init.method)
  assert.deepEqual(overview.init.headers, rolesPage.init.headers, "one If-Match discipline")
  assert.equal(overview.init.body, rolesPage.init.body, "the payload bytes are identical")
  assert.equal(
    overview.init.body,
    JSON.stringify({
      expectedRev: 4,
      context: defaultContextSettings,
      roles: { ...defaultRoleChain, l1: { ...defaultRoleChain.l1, model: "deepseek-v4-pro" } }
    })
  )
  const headers = overview.init.headers as Record<string, string>
  assert.equal(headers["if-match"], "4", "the rev the page loaded guards the write")
})

test("convergence: the Assistants chip and the Roles switch send the same roles fragment", () => {
  const path = "roles.l3.enabled"
  const disabled = withRoleSetting(doc, path, "disabled")
  assert.equal(disabled.roles.l3.enabled, false, "the chip's two values map to the switch's boolean")
  assert.equal(roleSettingValue(path, "disabled"), false)
  assert.equal(roleSettingValue(path, "enabled"), true)
  assert.equal(roleSettingValue("roles.advisor.model", "flash-next"), "flash-next", "a model chip writes the id verbatim")
  const overview = roleSettingsSaveRequest(doc, path, "disabled")
  const rolesPage = settingsSaveRequest(doc.rev, disabled.context, disabled.roles)
  assert.equal(overview.init.body, rolesPage.init.body)
})

test("save outcome: a 200 adopts the saved document and carries a follow-up issue", () => {
  const saved = settingsSaveOutcome(200, true, {
    rev: 5,
    context: defaultContextSettings,
    roles: { ...defaultRoleChain, l3: { ...defaultRoleChain.l3, enabled: false } }
  }, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(saved.kind, "saved")
  if (saved.kind !== "saved") return
  assert.equal(saved.doc.rev, 5)
  assert.equal(saved.doc.roles.l3.enabled, false)
  assert.equal(saved.issue, null)

  const withIssue = settingsSaveOutcome(200, true, {
    rev: 6,
    context: defaultContextSettings,
    roles: defaultRoleChain,
    issue: { field: "roles.l3.enabled", message: "subagent maxDepth not applied" }
  }, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(withIssue.kind, "saved")
  if (withIssue.kind !== "saved") return
  assert.deepEqual(withIssue.issue, { field: "roles.l3.enabled", message: "subagent maxDepth not applied" })
})

test("save outcome: a saved document keeps the host-derived catalogue", () => {
  const saved = settingsSaveOutcome(200, true, {
    rev: 5,
    context: defaultContextSettings,
    roles: defaultRoleChain,
    catalogue: ["deepseek-flash", "deepseek-v4-pro"],
    windowTokens: 262144
  }, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(saved.kind, "saved")
  if (saved.kind !== "saved") return
  assert.deepEqual(saved.doc.catalogue, ["deepseek-flash", "deepseek-v4-pro"], "the next pick still sees the served ids")
  assert.equal((saved.doc as unknown as Record<string, unknown>).windowTokens, undefined, "host-only fields are not carried into the page document")
})

test("save outcome: a 409 adopts the returned current document", () => {
  const current = { ...doc, rev: 9, roles: { ...doc.roles, l1: { ...doc.roles.l1, model: "server-model" } } }
  const outcome = settingsSaveOutcome(409, false, {
    ok: false,
    conflict: true,
    current,
    error: { field: "rev", message: "settings changed elsewhere" }
  }, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(outcome.kind, "conflict")
  if (outcome.kind !== "conflict") return
  assert.equal(outcome.status, 409)
  assert.equal(outcome.current.rev, 9, "the page adopts the served document")
  assert.equal(outcome.current.roles.l1.model, "server-model")
  assert.equal(outcome.field, "rev")
  assert.match(outcome.message, /changed elsewhere/)
})

test("save outcome: a rejection names its field, and a transport failure names the network", () => {
  const refused = settingsSaveOutcome(400, false, {
    ok: false,
    error: { field: "roles.l1.model", message: "not in the catalogue" }
  }, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(refused.kind, "failed")
  if (refused.kind !== "failed") return
  assert.equal(refused.field, "roles.l1.model")
  assert.equal(refused.message, "not in the catalogue")
  assert.equal(refused.current.rev, doc.rev, "the page keeps a usable rev")

  const offline = settingsSaveOutcome(0, false, null, { context: doc.context, roles: doc.roles, rev: doc.rev })
  assert.equal(offline.kind, "failed")
  if (offline.kind !== "failed") return
  assert.equal(offline.field, "network")
  assert.equal(offline.message, "Could not reach the host")
})

test("source guard: both pages import the one settings write (no second path)", () => {
  const overview = readFileSync(new URL("./Overview.ts", import.meta.url), "utf8")
  const settings = readFileSync(new URL("./SettingsPages.ts", import.meta.url), "utf8")
  assert.match(overview, /from "\.\/settings-save\.ts"/, "the Overview uses the shared write")
  assert.match(settings, /from "\.\/settings-save\.ts"/, "the Roles page uses the shared write")
  // DEC-34-13: the Overview no longer writes the policy. Its only write is the
  // settings document, whose L1 row the host mirrors to policy.mainModel.
  assert.doesNotMatch(overview, /"\/api\/router\/policy"/)
})
