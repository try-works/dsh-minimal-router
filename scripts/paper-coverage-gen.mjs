#!/usr/bin/env node
// Turn a Paper board inventory into the two artefacts the content gate needs.
//
//   node scripts/paper-coverage-gen.mjs <inventory.json>
//
// inventory.json = { run: "<slug>", board: "<boardId>",
//   nodes: [ { node: "ABC-0", text: "...", stage?: "S1", composed?: ["requirements.0.text", ...] } ] }
//
// It writes runs/<slug>/paper-coverage.json (every board text node with its text) and
// merges the composed mappings into runs/<slug>/paper-map.json. A node with keys but no
// "composed" list is treated as a static label only when its text is in LABELS; otherwise
// it is left unmapped so the gate complains about it.
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const inventoryPath = process.argv[2]
if (inventoryPath === undefined) {
  console.error("usage: paper-coverage-gen.mjs <inventory.json>")
  process.exit(2)
}
const inventory = JSON.parse(readFileSync(inventoryPath, "utf8"))
const dir = join("runs", inventory.run)
const LABELS = new Set([
  "Problem", "Outcome", "Non-goals", "Links", "Current state", "Affected files and systems", "A/D rows",
  "Approach", "Alternatives considered", "Test plan set", "Shared risks named", "Changes", "Files or artifacts",
  "Commands", "Diff", "Tests or checks added", "Errors or open points", "Decisions declared", "Test/command",
  "UI IDs", "Sync rows", "Captures", "Summary", "Decisions", "Deviations", "Follow-ups", "Typecheck/test",
  "Automated tests", "Story/Scene/human tests", "Manual checks", "Evidence recorded", "Archive warnings checked",
  "Empty state/error checked", "Reviewer(s)", "Verdict", "Brief/reply", "Repair rounds", "Run", "Task", "Owner",
  "Reviewer", "Template", "Status", "Acceptance", "Next action", "Requirement & acceptance",
  "S2A Analysis & impact", "S3 Implementation", "S4 Evidence & sync", "S5 Summary & decisions", "S6 Verification",
  "S7 Review & closeout", "R1 · Identity & acceptance", "R1 · Summary & next action", "R1 · Evidence rule"
])
const nodes = []
const waived = []
const composed = []
for (const entry of inventory.nodes ?? []) {
  nodes.push({ node: entry.node, text: entry.text ?? "" })
  if (Array.isArray(entry.composed) && entry.composed.length > 0) {
    composed.push({ node: entry.node, kind: "composed", from: entry.composed, ...(typeof entry.sep === "string" ? { sep: entry.sep } : {}) })
  } else if (LABELS.has(String(entry.text ?? "").trim())) {
    waived.push({ node: entry.node, reason: "static field label on the run template, never carries a value" })
  }
}
writeFileSync(join(dir, "paper-coverage.json"), JSON.stringify({ run: inventory.run, board: inventory.board, nodes, waived }, null, 2) + "\n")
const mapPath = join(dir, "paper-map.json")
const map = JSON.parse(readFileSync(mapPath, "utf8"))
const byNode = new Map(map.nodes.map((entry) => [entry.node, entry]))
for (const entry of composed) byNode.set(entry.node, entry)
map.nodes = [...byNode.values()]
writeFileSync(mapPath, JSON.stringify(map, null, 2) + "\n")
console.log("coverage nodes: " + nodes.length + " · waived labels: " + waived.length + " · composed mappings: " + composed.length)
