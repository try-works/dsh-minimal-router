// v13 - the decisive DSH-level test: does a context strategy change what a real
// session costs? Same coding task, same model, three prune modes, every request
// recorded by the proxy (prompt tokens + cached tokens). Judged by re-running tests.
import { spawnSync } from "node:child_process"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

const NL = String.fromCharCode(10)
const DSH = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const NODE = process.execPath
const WORK = "/tmp/r24-v13"
const LOG = "/tmp/llm-proxy.jsonl"
const TEMPLATE = "/tmp/r24-v10/template"
const OUT = "runs/24-tool-result-pruning/evidence/dsh-session-cost-v13.json"
const ARMS = (process.argv[2] || "off,reference,headTail").split(",")
const REPEATS = Number(process.argv[3] || 2)

rmSync(WORK, { recursive: true, force: true })
mkdirSync(WORK, { recursive: true })

const patchFor = (mode, dir) => {
  const f = join(dir, "prune-" + mode + ".yml")
  writeFileSync(f, ["- id: router", "  config:", "    prune:", "      mode: " + mode, "      maxChars: 20000", "      headChars: 10000", "      tailChars: 4000", ""].join(NL))
  return f
}

const judge = (dir) => {
  const r = spawnSync(NODE, ["--test", "tests/encode.test.mjs"], { encoding: "utf8", cwd: dir, timeout: 120000 })
  const out = String(r.stdout || "") + String(r.stderr || "")
  const pass = out.match(/[#\u2139]\s*pass\s+(\d+)/)
  const fail = out.match(/[#\u2139]\s*fail\s+(\d+)/)
  return { exit: r.status, pass: pass ? Number(pass[1]) : null, fail: fail ? Number(fail[1]) : null }
}

const runs = []
for (const mode of ARMS) {
  for (let rep = 1; rep <= REPEATS; rep += 1) {
    const dir = join(WORK, mode + "-" + rep)
    cpSync(TEMPLATE, dir, { recursive: true })
    const dataDir = join(dir, "data")
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(LOG, "")
    const started = Date.now()
    const task = "Use the subagent tool exactly once. Give the child exactly this brief: 'In the repository at " + dir + ", read big.ts, find the specification for encodeRanges, implement it in solution.mjs (export function encodeRanges), then run node --test tests/encode.test.mjs and report the pass/fail counts.' After the child finishes, reply with the child's report verbatim."
    let run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode, dir), "headless", "--approval-policy", "never", task], {
      encoding: "utf8", timeout: 1200000,
      env: Object.assign({}, process.env, { MLX_API_KEY: "local", DSH_ROUTER_DATA_DIR: dataDir }),
      cwd: dir
    })
    let attempts = 1
    while (run.status !== 0 && attempts < 3 && !existsSync(join(dir, "solution.mjs"))) {
      run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode, dir), "headless", "--approval-policy", "never", task], {
        encoding: "utf8", timeout: 1200000,
        env: Object.assign({}, process.env, { MLX_API_KEY: "local", DSH_ROUTER_DATA_DIR: dataDir }),
        cwd: dir
      })
      attempts += 1
    }
    const wallMs = Date.now() - started
    const requests = readFileSync(LOG, "utf8").trim().split(NL).filter(Boolean).map((l) => JSON.parse(l))
    const prompt = requests.reduce((sum, r) => sum + (r.promptTokens || 0), 0)
    const cached = requests.reduce((sum, r) => sum + (r.cachedTokens || 0), 0)
    const peak = requests.reduce((max, r) => Math.max(max, r.promptTokens || 0), 0)
    const verdict = judge(dir)
    const auditPath = join(dataDir, "tool-results.jsonl")
    const audit = existsSync(auditPath) ? readFileSync(auditPath, "utf8").trim().split(NL).filter(Boolean).map((l) => JSON.parse(l)) : []
    const childAudit = audit.filter((a) => a.subagent === true)
    runs.push({
      mode, rep, attempts, exit: run.status, wallMs,
      requests: requests.length, promptTokens: prompt, cachedTokens: cached, uncachedTokens: prompt - cached, peakPrompt: peak,
      tests: verdict,
      auditRows: audit.length,
      prunedRows: childAudit.filter((a) => a.charsAfter < a.charsBefore).length,
      prunedChars: childAudit.reduce((sum, a) => sum + (a.charsBefore - a.charsAfter), 0)
    })
    console.log(mode + " #" + rep, "exit=" + run.status, "attempts=" + attempts, "requests=" + requests.length, "prompt=" + prompt, "cached=" + cached, "uncached=" + (prompt - cached), "peak=" + peak, "wall=" + Math.round(wallMs / 1000) + "s", "tests=" + verdict.pass + "/" + verdict.fail, "prunedRows=" + runs[runs.length - 1].prunedRows)
  }
}
writeFileSync(OUT, JSON.stringify({ experiment: "dsh session cost per prune mode (v13)", at: new Date().toISOString(), note: "promptTokens and cachedTokens come from the model's own SSE usage, captured by the proxy on :11235", runs }, null, 2) + NL)
const byMode = {}
for (const r of runs) {
  byMode[r.mode] = byMode[r.mode] || { prompt: 0, cached: 0, wall: 0, n: 0, testsOk: 0, requests: 0 }
  const b = byMode[r.mode]
  b.prompt += r.promptTokens; b.cached += r.cachedTokens; b.wall += r.wallMs; b.n += 1; b.requests += r.requests
  if (r.tests.fail === 0 && r.tests.pass === 8) b.testsOk += 1
}
console.log(NL + "mode        runs  avgPrompt  avgUncached  avgWall  testsPassed  avgRequests")
for (const [mode, b] of Object.entries(byMode)) console.log(mode.padEnd(11), String(b.n).padStart(4), String(Math.round(b.prompt / b.n)).padStart(10), String(Math.round((b.prompt - b.cached) / b.n)).padStart(12), String(Math.round(b.wall / b.n / 1000) + "s").padStart(8), String(b.testsOk + "/" + b.n).padStart(12), String(Math.round(b.requests / b.n)).padStart(11))
console.log("wrote " + OUT)
