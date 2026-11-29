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

// --- composed renderer: node text that is exactly a list of run.json values ---
// map entry: { node: "X", kind: "composed", from: ["requirements.0.text", ...], sep?: "\n" }
// This exists because the stage-card blocks on a run page are aggregates of run.json
// fields; without it they cannot be mapped, which is how a page can sit at Review with
// template placeholders while paper-sync reports "matches".
RENDER.composed = (doc, entry) => {
  const sep = typeof entry.sep === "string" ? entry.sep : "\n"
  return [].concat(entry.from ?? []).map((path) => String(at(doc, path) ?? "")).filter((text) => text.length > 0).join(sep)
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

// --- coverage: the map is the contract, and filled values must be records ---
// Every stage in run.json.stages must have at least one mapped Paper node (the stage
// checklist row), and no mapped node may still hold template boilerplate unless its map
// entry carries a waiver reason. check fails otherwise, so an incomplete mirror or an
// unfilled page is a gate failure rather than a silent pass.
const PLACEHOLDER_PATTERNS = [
  /^(?:—|–|-|n\/a|none|tbd|todo|\?+|)$/i,
  /^NN — NN-slug$/,
  /^T-###$/,
  /^(?:run NN-slug|task T-###|owner|reviewer|template feature\/bug\/spike\/setup|started|updated) —$/,
  /^Backlog \/ In progress \/ Review \/ Done$/,
  /^Copy this page for every run/
]

export const isPlaceholder = (value) =>
  value === null || value === undefined || PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(String(value).trim()))

/** Coverage problems: the map does not account for every stage, or a page is unfilled. */
export const coverageProblems = (doc, map, snapshot) => {
  const problems = []
  const stages = Object.keys(doc.stages ?? {})
  const covered = new Set(map.nodes.filter((entry) => entry.kind === "stage").map((entry) => entry.stage))
  const waivedStages = map.waivedStages ?? {}
  for (const stage of stages) {
    if (covered.has(stage)) continue
    const reason = waivedStages[stage]
    if (typeof reason === "string" && reason.trim().length >= 8) continue
    if (reason !== undefined) {
      problems.push({ node: stage, kind: "waiver-without-reason", expected: "a reason of at least 8 characters", actual: reason })
      continue
    }
    problems.push({ node: stage, kind: "stage-unmapped", expected: "a mapped stage row for " + stage + ", or waivedStages." + stage, actual: null })
  }
  for (const entry of map.nodes) {
    if (entry.waived !== undefined) {
      if (typeof entry.waived !== "string" || entry.waived.trim().length < 8) {
        problems.push({ node: entry.node, kind: "waiver-without-reason", expected: "a reason of at least 8 characters", actual: entry.waived })
      }
      continue
    }
    const value = snapshot[entry.node]
    if (value === undefined) continue
    if (isPlaceholder(value)) {
      problems.push({ node: entry.node, kind: "placeholder", expected: "a filled value, or a waiver reason on the map entry", actual: value })
    }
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
    const snapshot = readJson(snapshotPath)
            const coveragePath = join(dir, "paper-coverage.json")
    const coverage = existsSync(coveragePath) ? readJson(coveragePath) : null
    const problems = compare(doc, map, snapshot).concat(coverageProblems(map, coverage)).concat(coverageProblems(doc, map, snapshot))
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
