// Migration (R-35-04 / DEC-35-02): boot with a COPY of Erik's real settings document.
import fs from "node:fs"
import { createHash } from "node:crypto"
import {
  bootHost, settingsRoute, invokeRoute, tempDir, settle, defaultSettings
} from "./boot.mjs"

const REAL = "/Users/erik/.dsh/storages/dsh-local-router/settings-pages.json"
const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex")
const out = { source: { path: REAL, sha256: sha(REAL), mtime: fs.statSync(REAL).mtime.toISOString() } }

const realCopy = (label) => {
  const dir = tempDir(label)
  fs.copyFileSync(REAL, dir + "/settings-pages.json")
  const before = JSON.parse(fs.readFileSync(dir + "/settings-pages.json", "utf8"))
  return { dir, before }
}

const readBack = (dir) => JSON.parse(fs.readFileSync(dir + "/settings-pages.json", "utf8"))

// --- A: the real document, unmodified ---
{
  const { dir, before } = realCopy("migrate-real")
  const rows = []
  const host = bootHost(dir, { config: { toolResultsWriter: (r) => rows.push(r) } })
  await settle()
  const after = readBack(dir)
  const got = await invokeRoute(settingsRoute(host.routes))
  out.realDocument = {
    bootWarnings: host.warnings,
    warningCount: host.warnings.filter((w) => /unknown tool id/.test(w)).length,
    before: { rev: before.rev, subset: before.context.toolSubset },
    after: { rev: after.rev, subset: after.context.toolSubset },
    revUnchanged: before.rev === after.rev,
    pruneUnchanged: JSON.stringify(before.context.prune) === JSON.stringify(after.context.prune),
    lazySummaryUnchanged: JSON.stringify(before.context.lazySummary) === JSON.stringify(after.context.lazySummary),
    rolesUnchanged: JSON.stringify(before.roles) === JSON.stringify(after.roles),
    servedSubset: got.payload.context.toolSubset,
    servedEffectiveSubset: got.payload.effective.subset,
    servedRev: got.payload.rev
  }
  // idempotence: a second boot must not warn or rewrite
  const mtime = fs.statSync(dir + "/settings-pages.json").mtimeMs
  const host2 = bootHost(dir)
  await settle()
  out.realDocument.secondBoot = {
    warnings: host2.warnings,
    mtimeSame: fs.statSync(dir + "/settings-pages.json").mtimeMs === mtime,
    subset: readBack(dir).context.toolSubset
  }
}

// --- B: an all-retired subset disables the block instead of leaving it empty ---
{
  const dir = tempDir("migrate-all-retired")
  const document = defaultSettings()
  document.rev = 4
  document.context.toolSubset = { enabled: true, tools: ["code_run", "list_tools"] }
  fs.writeFileSync(dir + "/settings-pages.json", JSON.stringify(document, null, 2))
  const host = bootHost(dir)
  await settle()
  const after = readBack(dir)
  out.allRetired = {
    bootWarnings: host.warnings.filter((w) => /unknown tool id/.test(w)),
    afterSubset: after.context.toolSubset,
    rev: after.rev
  }
}

// --- C: an absent live view leaves the document alone (no migration without knowledge) ---
{
  const { dir, before } = realCopy("migrate-noview")
  const host = bootHost(dir, { liveNames: [] })
  await settle()
  out.noLiveView = {
    bootWarnings: host.warnings,
    subsetUnchanged: JSON.stringify(readBack(dir).context.toolSubset) === JSON.stringify(before.context.toolSubset)
  }
}

out.sourceAfter = { sha256: sha(REAL), mtime: fs.statSync(REAL).mtime.toISOString() }
console.log(JSON.stringify(out, null, 2))
