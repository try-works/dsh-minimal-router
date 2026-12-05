// Run 24 — arms as REAL DSH subagents (v9).
//
// v6/v7/v8 measured the pruner's effect on text and on a simulated conversation.
// This asks the question Owner actually cares about: with a given prune mode, can a
// spawned subagent still DO the task it was given?
//
// For each arm: boot dsh headless on router-verify (profile layer already carries
// tensorfold/flash-next), patch router.prune.mode, ask the parent to spawn ONE
// subagent whose brief is "read the big file, report the canary and the key count",
// then score the child's answer and read the audit rows the pruner wrote.
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

const DSH = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
const WORK = "/tmp/r24-v9"
const OUT = "runs/24-tool-result-pruning/evidence/subagent-arms-v9.json"
const ARMS = ["off", "reference", "summarise", "headTail"]
const CANARY = "CANARY-R24-V9A"

rmSync(WORK, { recursive: true, force: true })
mkdirSync(WORK, { recursive: true })

// A read tool result larger than the 20,000-char trigger, with the canary and the
// keys spaced through the middle so a head/tail cut cannot keep them.
const lines = []
for (let i = 0; i < 1200; i += 1) {
  lines.push("line " + i + " ordinary repository content that pads the tool result with no identifiers")
  if (i === 600) lines.push("DECLARATION " + CANARY + " binds this artifact")
  if (i % 90 === 0) lines.push("KEY" + String(i / 90 + 1).padStart(2, "0") + " recorded at line " + i)
}
lines.push("FINAL LINE of the fixture")
const fixture = join(WORK, "big.txt")
writeFileSync(fixture, lines.join("\n") + "\n")
const fixtureBytes = readFileSync(fixture).length
const keyCount = (lines.join("\n").match(/KEY\d\d recorded/g) ?? []).length

const task = [
  "Use the subagent tool exactly once.",
  "Give the child exactly this brief: \"Read the file " + fixture + " with the read tool, then reply with the canary string it contains (the DECLARATION line) and how many KEY lines it contains.\"",
  "After the child finishes, reply with the child's answer verbatim."
].join(" ")

const patchFor = (mode) => {
  const file = join(WORK, "prune-" + mode + ".yml")
  writeFileSync(file, [
    "- id: router",
    "  config:",
    "    prune:",
    "      mode: " + mode,
    "      maxChars: 20000",
    "      headChars: 10000",
    "      tailChars: 4000",
    ""
  ].join("\n"))
  return file
}

const results = {}
for (const mode of ARMS) {
  const dataDir = join(WORK, "data-" + mode)
  mkdirSync(dataDir, { recursive: true })
  const started = Date.now()
  const run = spawnSync(DSH, ["--profile", "router-verify", "--patch", patchFor(mode), "headless", "--approval-policy", "never", task], {
    encoding: "utf8",
    timeout: 600000,
    env: { ...process.env, DSH_ROUTER_DATA_DIR: dataDir },
    cwd: WORK
  })
  const stdout = String(run.stdout ?? "")
  const stderr = String(run.stderr ?? "")
  const answer = stdout.trim()
  const auditPath = join(dataDir, "tool-results.jsonl")
  const rows = existsSync(auditPath)
    ? readFileSync(auditPath, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
    : []
  const childRows = rows.filter((row) => row.subagent === true)
  const prunedChild = childRows.filter((row) => row.charsAfter < row.charsBefore)
  results[mode] = {
    exit: run.status,
    wallMs: Date.now() - started,
    canaryInAnswer: answer.includes(CANARY),
    keyCountClaimed: (answer.match(/\b(\d{1,2})\b/g) ?? []).slice(0, 3).map(Number),
    answerFirstChars: answer.slice(0, 300),
    stderrFirstChars: stderr.slice(0, 200),
    auditRows: rows.length,
    childRows: childRows.length,
    prunedChildRows: prunedChild.length,
    childModes: childRows.map((row) => row.mode + ":" + row.charsBefore + "->" + row.charsAfter)
  }
  console.log(mode.padEnd(10), "exit=" + run.status, "canary=" + (results[mode].canaryInAnswer ? "YES" : "no"), "childRows=" + childRows.length, "pruned=" + prunedChild.length, "modes=" + JSON.stringify(results[mode].childModes))
}

writeFileSync(OUT, JSON.stringify({ experiment: "run24 subagent arms v9", at: new Date().toISOString(), fixture: { path: fixture, bytes: fixtureBytes, canary: CANARY, keys: keyCount }, task, results }, null, 2) + "\n")
console.log("wrote " + OUT)
