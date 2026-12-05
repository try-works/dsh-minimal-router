#!/usr/bin/env node
// Run 37 live acceptance: what a spawned worker/assistant ACTUALLY gets.
// Prints, for the newest child sessions: delegation depth, the agent preset the
// session runs on, the context window DSH recorded for it, and the last routing
// decision per role. Usage: node scripts/verify-run37-live.mjs
import fs from "node:fs"
import zlib from "node:zlib"
import os from "node:os"
import path from "node:path"

const home = os.homedir()
const sessionsRoot = path.join(home, ".dsh", "sessions", "--Users-erik-DEV-dsh-local-router--")
const projRoot = path.join(home, ".dsh", "storages", "session_projcache", "sessions")
const ledgerFile = path.join(home, ".dsh", "storages", "dsh-local-router", "ledger", "ledger.jsonl")

const readHeader = (dir) => {
  const file = path.join(sessionsRoot, dir, "session.v4.jsonl.zstd")
  try {
    const text = zlib.zstdDecompressSync(fs.readFileSync(file)).toString("utf8")
    const first = JSON.parse(text.split("\n")[0])
    return first.type === "session" ? first : null
  } catch {
    return null
  }
}

const readWindow = (sessionId) => {
  for (const name of [sessionId + ".json", "session-" + sessionId + ".json"]) {
    const file = path.join(projRoot, name)
    if (!fs.existsSync(file)) continue
    try {
      const json = JSON.parse(fs.readFileSync(file, "utf8"))
      const value = json?.record?.rows?.contextPressure?.val?.contextWindow
      if (Number.isFinite(value)) return value
    } catch {}
  }
  return null
}

const dirs = fs.existsSync(sessionsRoot) ? fs.readdirSync(sessionsRoot) : []
const rows = []
for (const dir of dirs) {
  const header = readHeader(dir)
  if (header === null) continue
  if (header.origin !== "subagent") continue
  const stat = fs.statSync(path.join(sessionsRoot, dir, "session.v4.jsonl.zstd"))
  rows.push({ id: dir, depth: header.delegationDepth, preset: header.agentPreset, at: stat.mtimeMs })
}
rows.sort((a, b) => b.at - a.at)

console.log("== newest spawned children (origin subagent)")
let anyPresetLean = false
let anyWindowRole = false
for (const row of rows.slice(0, 6)) {
  const window = readWindow(row.id)
  const lean = typeof row.preset === "string" && row.preset.startsWith("lean-")
  if (lean) anyPresetLean = true
  if (window !== null && window !== 1048576) anyWindowRole = true
  console.log(
    "  " + row.id.slice(0, 8) +
    " | depth " + row.depth +
    " | preset " + row.preset +
    " | contextWindow " + (window === null ? "unknown" : window)
  )
}

console.log("== last routing decisions")
if (fs.existsSync(ledgerFile)) {
  const lines = fs.readFileSync(ledgerFile, "utf8").trim().split("\n")
  for (const line of lines.slice(-3)) {
    try {
      const row = JSON.parse(line)
      console.log("  " + String(row.at).slice(11, 19) + " | " + row.role + " | " + row.model + " | " + String(row.reason).slice(0, 92))
    } catch {}
  }
}

console.log("== verdict")
console.log("  child preset is lean-*: " + (anyPresetLean ? "YES" : "NO"))
console.log("  child window is the role value (not 1048576): " + (anyWindowRole ? "YES" : "NO"))
