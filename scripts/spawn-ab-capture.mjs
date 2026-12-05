#!/usr/bin/env node
// Run 37 A/B spawn verification: capture what a freshly spawned child actually got,
// so the same measurement can be taken with and without the router's role/context
// settings and compared in a side-by-side report.
//
// usage: node scripts/spawn-ab-capture.mjs <arm-label> <session-id>
// writes runs/37-lean-subagent/verification/arm-<label>.json
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const home = os.homedir()
const [label, sessionId] = process.argv.slice(2)
if (!label || !sessionId) {
  console.error("usage: node scripts/spawn-ab-capture.mjs <arm-label> <session-id>")
  process.exit(2)
}

const projFile = path.join(home, ".dsh", "storages", "session_projcache", "sessions", sessionId + ".json")
const pruneFile = path.join(home, ".dsh", "storages", "dsh-local-router", "tool-results.jsonl")
const settingsFile = path.join(home, ".dsh", "storages", "dsh-local-router", "settings-pages.json")

const rows = fs.existsSync(projFile) ? (JSON.parse(fs.readFileSync(projFile, "utf8"))?.record?.rows ?? {}) : {}
const pick = (key) => {
  const row = rows[key]
  return row && row.val !== undefined ? row.val : (row ?? null)
}
const prune = fs.existsSync(pruneFile)
  ? fs.readFileSync(pruneFile, "utf8").trim().split("\n").slice(-400).map((line) => {
      try { return JSON.parse(line) } catch { return null }
    }).filter((row) => row !== null && row.sessionId === sessionId)
  : []
const settings = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, "utf8")) : null

const arm = {
  label,
  sessionId,
  capturedAt: new Date().toISOString(),
  settings: settings === null ? null : {
    toolSubset: settings.context?.toolSubset ?? null,
    prune: settings.context?.prune ?? null,
    l2Window: settings.roles?.l2?.contextWindow ?? null,
    l3Window: settings.roles?.l3?.contextWindow ?? null
  },
  agentPreset: pick("agentPreset"),
  contextWindow: pick("contextPressure")?.contextWindow ?? null,
  surfaceTokens: pick("contextPressure")?.surfaceTokens ?? null,
  pressureTokens: pick("contextPressure")?.pressureTokens ?? null,
  breakdown: pick("contextBreakdown")?.breakdown ?? null,
  prunedResults: prune.map((row) => ({
    tool: row.tool,
    charsBefore: row.charsBefore,
    charsAfter: row.charsAfter,
    mode: row.mode,
    trigger: row.trigger,
    modeSource: row.modeSource
  }))
}

const dir = path.join(process.cwd(), "runs", "37-lean-subagent", "verification")
fs.mkdirSync(dir, { recursive: true })
const out = path.join(dir, "arm-" + label + ".json")
fs.writeFileSync(out, JSON.stringify(arm, null, 2) + "\n")
console.log(out)
console.log(JSON.stringify({ preset: arm.agentPreset, window: arm.contextWindow, surfaceTokens: arm.surfaceTokens, tools: arm.breakdown?.toolsTokens ?? null, pruned: arm.prunedResults.length }))
