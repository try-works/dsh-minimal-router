// v15 - does E4-style pruning win anything over letting DSH compact the child?
// Both arms force DSH compaction to fire early (thresholdRatio 0.05) so the comparison
// is not "compaction never happened". Only the plugin's prune mode differs.
import { spawnSync } from "node:child_process"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

const NL = String.fromCharCode(10)
const DSH = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const NODE = process.execPath
const WORK = "/tmp/r24-v15"
const LOG = "/tmp/llm-proxy.jsonl"
const TEMPLATE = "/tmp/r24-v10/template"
const OUT = "runs/24-tool-result-pruning/evidence/dsh-compaction-vs-e4-v15.json"
const ARMS = ["off", "reference"]
const REPS = 2

rmSync(WORK, { recursive: true, force: true })
mkdirSync(WORK, { recursive: true })

const patchFor = (mode, dir) => {
  const f = join(dir, "prune-" + mode + ".yml")
  writeFileSync(f, [
    "- id: router",
    "  config:",
    "    prune:",
    "      mode: " + mode,
    "      maxChars: 20000",
    "      headChars: 10000",
    "      tailChars: 4000",
    "- id: compaction-basic",
    "  config:",
    "    thresholdRatio: 0.05",
    ""
  ].join(NL))
  return f
}

const judge = (dir) => {
  const r = spawnSync(NODE, ["--test", "tests/encode.test.mjs"], { encoding: "utf8", cwd: dir, timeout: 120000 })
  const out = String(r.stdout || "") + String(r.stderr || "")
  const pass = out.match(/[#\u2139]\s*pass\s+(\d+)/)
  const fail = out.match(/[#\u2139]\s*fail\s+(\d+)/)
  return { pass: pass ? Number(pass[1]) : null, fail: fail ? Number(fail[1]) : null }
}

const runs = []
for (const mode of ARMS) {
  for (let rep = 1; rep <= REPS; rep += 1) {
    const dir = join(WORK, mode + "-" + rep)
    cpSync(TEMPLATE, dir, { recursive: true })
    const dataDir = join(dir, "data")
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(LOG, "")
    const task = "Use the subagent tool exactly once. Give the child exactly this brief: 'In the repository at " + dir + ", read big.ts, find the specification for encodeRanges, implement it in solution.mjs (export function encodeRanges), then run node --test tests/encode.test.mjs and report the pass/fail counts.' After the child finishes, reply with the child's report verbatim."
    const started = Date.now()
    const run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode, dir), "headless", "--approval-policy", "never", task], {
      encoding: "utf8", timeout: 1200000,
      env: Object.assign({}, process.env, { MLX_API_KEY: "local", DSH_ROUTER_DATA_DIR: dataDir }),
      cwd: dir
    })
    const requests = readFileSync(LOG, "utf8").trim().split(NL).filter(Boolean).map((l) => JSON.parse(l))
    // A compaction is a request whose prompt drops to under half of the previous peak.
    let peak = 0
    let compactions = 0
    for (const r of requests) {
      const tokens = r.promptTokens || 0
      if (tokens > peak) peak = tokens
      if (peak > 15000 && tokens < peak * 0.5) { compactions += 1; peak = tokens }
    }
    const prompt = requests.reduce((s, r) => s + (r.promptTokens || 0), 0)
    const cached = requests.reduce((s, r) => s + (r.cachedTokens || 0), 0)
    const verdict = judge(dir)
    const auditPath = join(dataDir, "tool-results.jsonl")
    const audit = existsSync(auditPath) ? readFileSync(auditPath, "utf8").trim().split(NL).filter(Boolean).map((l) => JSON.parse(l)) : []
    runs.push({
      mode, rep, exit: run.status, wallMs: Date.now() - started,
      requests: requests.length, promptTokens: prompt, cachedTokens: cached, uncachedTokens: prompt - cached,
      peakPrompt: Math.max(...requests.map((r) => r.promptTokens || 0)), compactions,
      tests: verdict, prunedRows: audit.filter((a) => a.subagent === true && a.charsAfter < a.charsBefore).length
    })
    console.log(mode + " #" + rep, "exit=" + run.status, "req=" + requests.length, "prompt=" + prompt, "uncached=" + (prompt - cached), "peak=" + runs[runs.length - 1].peakPrompt, "compactions=" + compactions, "wall=" + Math.round((Date.now() - started) / 1000) + "s", "tests=" + verdict.pass + "/" + verdict.fail)
  }
}
writeFileSync(OUT, JSON.stringify({ experiment: "DSH compaction vs plugin pruning (v15)", at: new Date().toISOString(), note: "compaction forced early with thresholdRatio 0.05 in both arms", runs }, null, 2) + NL)
const by = {}
for (const r of runs) { by[r.mode] = by[r.mode] || { n: 0, prompt: 0, uncached: 0, peak: 0, compactions: 0, ok: 0 }
  const b = by[r.mode]; b.n += 1; b.prompt += r.promptTokens; b.uncached += r.uncachedTokens; b.peak = Math.max(b.peak, r.peakPrompt); b.compactions += r.compactions; if (r.tests.fail === 0 && r.tests.pass === 8) b.ok += 1 }
console.log(NL + "mode        avgPrompt  avgUncached  peak  compactions  testsOk")
for (const [m, b] of Object.entries(by)) console.log(m.padEnd(11), String(Math.round(b.prompt / b.n)).padStart(9), String(Math.round(b.uncached / b.n)).padStart(12), String(b.peak).padStart(6), String(b.compactions).padStart(12), String(b.ok + "/" + b.n).padStart(8))
console.log("wrote " + OUT)
