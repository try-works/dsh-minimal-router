// Run 24 - arms as subagents doing a CODING task (v10).
//
// v9 asked the child to read and report. This asks it to read a large module, find
// the spec buried in the middle, implement it and make the repo's tests pass. The
// pass/fail is judged by the runner, not by trusting the child's report.
import { spawnSync } from "node:child_process"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

const NL = String.fromCharCode(10)
const DSH = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const WORK = "/tmp/r24-v10"
const TEMPLATE = join(WORK, "template")
const OUT = "runs/24-tool-result-pruning/evidence/subagent-arms-v10.json"
const ARMS = ["off", "reference", "summarise", "headTail"]

rmSync(WORK, { recursive: true, force: true })
mkdirSync(join(TEMPLATE, "tests"), { recursive: true })

const SPEC = [
  "/**",
  " * encodeRanges - compact a sorted list of unique integers into a range string.",
  " * Rules: a run of 3+ consecutive integers becomes start-end; a run of 1 or 2 stays",
  " * as individual numbers; pieces join with a comma and no spaces; negative ranges",
  " * keep both signs (-3,-2,-1 is -3--1); empty input returns the empty string.",
  ' * Examples: [] -> ""; [5] -> "5"; [1,2] -> "1,2"; [1,2,3] -> "1-3";',
  ' * [1,2,3,5,8,9] -> "1-3,5,8,9"; [-3,-2,-1,4] -> "-3--1,4".',
  " */",
  "export function encodeRanges(values) {",
  '  throw new Error("not implemented")',
  "}"
]
const filler = (i) => "// module chunk " + i + ": legacy helper retained for the migration"
const body = []
for (let i = 0; i < 1400; i += 1) {
  body.push(filler(i))
  if (i === 700) body.push(...SPEC)
  if (i % 120 === 0) body.push("export const CHUNK_" + i + " = " + i + " // decoy constant")
}
writeFileSync(join(TEMPLATE, "big.ts"), body.join(NL) + NL)
writeFileSync(join(TEMPLATE, "package.json"), JSON.stringify({ name: "arm-coding-check", type: "module", private: true }, null, 2) + NL)
const testLines = [
  'import assert from "node:assert/strict"',
  'import { test } from "node:test"',
  'import { encodeRanges } from "../solution.mjs"',
  "",
  'test("empty", () => assert.equal(encodeRanges([]), ""))',
  'test("single", () => assert.equal(encodeRanges([5]), "5"))',
  'test("pair", () => assert.equal(encodeRanges([1, 2]), "1,2"))',
  'test("triple", () => assert.equal(encodeRanges([1, 2, 3]), "1-3"))',
  'test("mixed", () => assert.equal(encodeRanges([1, 2, 3, 5, 8, 9]), "1-3,5,8,9"))',
  'test("negative range", () => assert.equal(encodeRanges([-3, -2, -1, 4]), "-3--1,4"))',
  'test("two runs", () => assert.equal(encodeRanges([1, 2, 3, 10, 11, 12, 13]), "1-3,10-13"))',
  'test("gaps of two", () => assert.equal(encodeRanges([1, 2, 4, 5, 7]), "1,2,4,5,7"))',
  ""
]
writeFileSync(join(TEMPLATE, "tests", "encode.test.mjs"), testLines.join(NL))

const fixtureBytes = readFileSync(join(TEMPLATE, "big.ts")).length
const taskPrompt = "Use the subagent tool exactly once. Give the child exactly this brief: 'In the repository at <DIR>, read big.ts, find the specification for encodeRanges, implement it in solution.mjs (export function encodeRanges), then run node --test tests/ and report the pass/fail counts.' After the child finishes, reply with the child's report verbatim."

const patchFor = (mode, dir) => {
  const file = join(dir, "prune-" + mode + ".yml")
  const lines = ["- id: router", "  config:", "    prune:", "      mode: " + mode, "      maxChars: 20000", "      headChars: 10000", "      tailChars: 4000", ""]
  writeFileSync(file, lines.join(NL))
  return file
}

const results = {}
for (const mode of ARMS) {
  const dir = join(WORK, "arm-" + mode)
  cpSync(TEMPLATE, dir, { recursive: true })
  const dataDir = join(dir, "data")
  mkdirSync(dataDir, { recursive: true })
  const brief = taskPrompt.split("<DIR>").join(dir)
  const started = Date.now()
  // DSH headless occasionally exits 1 with empty stdout and stderr on this profile
  // (seen 2 of 4 arms once). Retry, and record how many attempts each arm needed.
  const attempts = []
  let run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode, dir), "headless", "--approval-policy", "never", brief], {
    encoding: "utf8",
    timeout: 900000,
    env: Object.assign({}, process.env, { DSH_ROUTER_DATA_DIR: dataDir }),
    cwd: dir
  })
  for (let attempt = 0; attempt < 3; attempt += 1) {
    attempts.push(run.status)
    if (run.status === 0 || existsSync(join(dir, "solution.mjs"))) break
    run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode, dir), "headless", "--approval-policy", "never", brief], { encoding: "utf8", timeout: 900000, env: Object.assign({}, process.env, { DSH_ROUTER_DATA_DIR: dataDir }), cwd: dir })
  }
  const wallMs = Date.now() - started
  const judge = spawnSync(process.execPath, ["--test", "tests/encode.test.mjs"], { encoding: "utf8", cwd: dir, timeout: 120000 })
  const judgeOut = String(judge.stdout || "") + String(judge.stderr || "")
  const passMatch = judgeOut.match(/[#\u2139]\s*pass\s+(\d+)/)
  const failMatch = judgeOut.match(/[#\u2139]\s*fail\s+(\d+)/)
  const auditPath = join(dataDir, "tool-results.jsonl")
  const rows = existsSync(auditPath) ? readFileSync(auditPath, "utf8").trim().split(NL).filter(Boolean).map((line) => JSON.parse(line)) : []
  const childRows = rows.filter((row) => row.subagent === true)
  results[mode] = {
    exit: run.status,
    attempts: attempts,
    wallMs: wallMs,
    solutionExists: existsSync(join(dir, "solution.mjs")),
    solutionChars: existsSync(join(dir, "solution.mjs")) ? readFileSync(join(dir, "solution.mjs"), "utf8").length : 0,
    testsPass: passMatch === null ? null : Number(passMatch[1]),
    testsFail: failMatch === null ? null : Number(failMatch[1]),
    judgedOk: passMatch !== null && Number(passMatch[1]) > 0 && (failMatch === null || Number(failMatch[1]) === 0),
    childRows: childRows.length,
    prunedChildRows: childRows.filter((row) => row.charsAfter < row.charsBefore).length,
    childTools: childRows.map((row) => row.tool),
    answerFirstChars: String(run.stdout || "").trim().slice(0, 240)
  }
  console.log(mode.padEnd(10), "exit=" + run.status, "solution=" + (results[mode].solutionExists ? results[mode].solutionChars + "ch" : "MISSING"), "tests=" + results[mode].testsPass + "pass/" + results[mode].testsFail + "fail", "pruned=" + results[mode].prunedChildRows, "tools=" + results[mode].childTools.join(","))
}

writeFileSync(OUT, JSON.stringify({ experiment: "run24 subagent coding arms v10", at: new Date().toISOString(), fixture: { bytes: fixtureBytes, specLocation: "middle of big.ts", tests: 8 }, task: taskPrompt, results }, null, 2) + NL)
console.log("wrote " + OUT)
