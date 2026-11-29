// Keep the reviewable Paper surface exactly equal to the local source of truth.
//
// runs/<slug>/run.json is authoritative. runs/<slug>/paper-map.json names the
// Paper text nodes that mirror it and how each value is rendered.
// runs/<slug>/paper-snapshot.json holds the node texts as read back from Paper.
//
//   node scripts/paper-sync.mjs print <run.json>   # nodeId<TAB>expected text
//   node scripts/paper-sync.mjs check <run.json>   # compare with the snapshot
//
// A mismatch means Paper and the source of truth disagree: never "fix" the
// snapshot by hand, rewrite the node or the json.
import { readFileSync, existsSync } from "node:fs"
import { dirname, join } from "node:path"

const at = (value, path) =>
  path.split(".").reduce((node, key) => (node === undefined || node === null ? undefined : node[key]), value)

const capitalise = (value) => (typeof value === "string" && value.length > 0 ? value[0].toUpperCase() + value.slice(1) : String(value))

/** Renderers: how a run.json value becomes Paper text. */
export const RENDER = {
  run: (d) => d.run + " — " + d.title,
  text: (d, e) => String(at(d, e.from) ?? ""),
  lines: (d, e) => [].concat(at(d, e.from) ?? []).map(String).join("\n"),
  status: (d) => capitalise(String(d.status).replace(/_/g, " ")),
  reviewer: (d) => (d.reviewer === null || d.reviewer === undefined ? "pending — must differ from the author" : String(d.reviewer)),
  stage: (d, e) => (at(d, "stages." + e.stage + ".status") === "done" ? "✓ " : "☐ ") + e.label,
  checkpoint: (d, e) => ((at(d, "checkpoints." + e.key) === true ? "✓ " : "☐ ") + e.label),
  flag: (d, e) => ((at(d, e.from) === true ? "✓ " : "☐ ") + e.label),
  reqText: (d, e) => {
    const requirement = (d.requirements ?? []).find((r) => r.id === e.id)
    return requirement === undefined ? "" : requirement.id + " · " + requirement.text
  },
  reqAcceptance: (d, e) => {
    const requirement = (d.requirements ?? []).find((r) => r.id === e.id)
    return requirement === undefined ? "" : [].concat(requirement.acceptance ?? []).join("\n")
  }
}

/** Expected Paper texts for a run document, keyed by node id. */
export const expected = (doc, map) => {
  const out = {}
  for (const entry of map.nodes) {
    const render = RENDER[entry.kind]
    if (render === undefined) throw new Error("unknown renderer: " + entry.kind + " for " + entry.node)
    out[entry.node] = render(doc, entry)
  }
  return out
}

/** Differences between the snapshot (Paper) and the expectation (run.json). */
export const compare = (doc, map, snapshot) => {
  const want = expected(doc, map)
  const problems = []
  for (const [node, text] of Object.entries(want)) {
    const got = snapshot[node]
    if (got === undefined) problems.push({ node, kind: "missing", expected: text, actual: null })
    else if (String(got) !== text) problems.push({ node, kind: "differs", expected: text, actual: String(got) })
  }
  for (const node of Object.keys(snapshot)) {
    if (!(node in want)) problems.push({ node, kind: "unmapped", expected: null, actual: String(snapshot[node]) })
  }
  return problems
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"))

const main = () => {
  const [mode, runPath] = process.argv.slice(2)
  if (mode === undefined || runPath === undefined) {
    console.error("usage: paper-sync.mjs print|check <runs/<slug>/run.json>")
    process.exit(2)
  }
  const dir = dirname(runPath)
  const map = readJson(join(dir, "paper-map.json"))
  const doc = readJson(runPath)
  if (mode === "print") {
    for (const [node, text] of Object.entries(expected(doc, map))) console.log(node + "\t" + JSON.stringify(text))
    return
  }
  if (mode === "check") {
    const snapshotPath = join(dir, "paper-snapshot.json")
    if (!existsSync(snapshotPath)) {
      console.error("missing " + snapshotPath + " — read the mapped nodes from Paper and save them first")
      process.exit(2)
    }
    const problems = compare(doc, map, readJson(snapshotPath))
    if (problems.length === 0) {
      console.log("paper matches run.json (" + map.nodes.length + " nodes)")
      return
    }
    for (const problem of problems) {
      console.error(problem.node + " [" + problem.kind + "]")
      if (problem.expected !== null) console.error("  run.json: " + JSON.stringify(problem.expected))
      if (problem.actual !== null) console.error("  paper:    " + JSON.stringify(problem.actual))
    }
    process.exit(1)
  }
  console.error("unknown mode: " + mode)
  process.exit(2)
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("paper-sync.mjs")) main()
