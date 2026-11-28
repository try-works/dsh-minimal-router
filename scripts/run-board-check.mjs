#!/usr/bin/env node
/**
 * Pre-scaffold guard: every board in run.json.paper.boards must resolve on the
 * run page before any text is written. Usage:
 *   node scripts/run-board-check.mjs runs/<run>/run.json <paper-tree.json>
 * The tree file is the JSON returned by mcp__paper__get_tree_summary (page root).
 */
import fs from "node:fs"

export const boardEntries = (boards) =>
  boards !== null && typeof boards === "object"
    ? Object.entries(boards).filter(
        ([key, id]) => key.startsWith("RT") && typeof id === "string" && id.length > 0
      )
    : []

/** Collect node ids from a get_tree_summary result (summary string or nodes array). */
export const collectIds = (tree) => {
  const ids = new Set()
  const visit = (node) => {
    if (node === null || typeof node !== "object") return
    if (typeof node.id === "string") ids.add(node.id)
    if (typeof node.nodeId === "string") ids.add(node.nodeId)
    if (Array.isArray(node.children)) for (const child of node.children) visit(child)
  }
  if (Array.isArray(tree?.nodes)) for (const node of tree.nodes) visit(node)
  if (typeof tree?.summary === "string") {
    for (const match of tree.summary.matchAll(/\(([A-Za-z0-9_-]+)\)/g)) ids.add(match[1])
  }
  return ids
}

/** Returns { missing, duplicates, checked } for the run's board map. */
export const checkBoards = (run, tree) => {
  const entries = boardEntries(run?.paper?.boards)
  const known = collectIds(tree)
  const missing = []
  const seen = new Map()
  for (const [key, id] of entries) {
    if (!known.has(id)) missing.push({ key, id })
    if (seen.has(id)) seen.set(id, seen.get(id) + 1)
    else seen.set(id, 1)
  }
  const duplicates = [...seen.entries()].filter(([, count]) => count > 1).map(([id]) => id)
  return { missing, duplicates, checked: entries.length }
}

const main = () => {
  const [runPath, treePath] = process.argv.slice(2)
  if (runPath === undefined || treePath === undefined) {
    console.error("usage: node scripts/run-board-check.mjs <run.json> <paper-tree.json>")
    process.exit(2)
  }
  const run = JSON.parse(fs.readFileSync(runPath, "utf8"))
  const tree = JSON.parse(fs.readFileSync(treePath, "utf8"))
  const result = checkBoards(run, tree)
  for (const item of result.missing) console.error("MISSING board " + item.key + " -> " + item.id)
  for (const id of result.duplicates) console.error("DUPLICATE board id " + id)
  if (result.missing.length > 0 || result.duplicates.length > 0) {
    console.error("FAIL: fix run.json.paper.boards before scaffolding")
    process.exit(1)
  }
  console.log("PASS: " + result.checked + " boards resolve on the run page")
}

if (import.meta.url === `file://${process.argv[1]}`) main()
