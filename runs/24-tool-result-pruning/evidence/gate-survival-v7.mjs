// Run 24 — gate-survival experiment (v7).
// Does a reduced tool result still let a later turn answer a gate question?
// Body: a 120k-char test log with three named failures buried in passing noise.
import { writeFileSync, mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { homedir, tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { createToolResultPruner } from "../../../packages/plugin/lib/tool-result-pruner.js"

const OUT_DIR = "runs/24-tool-result-pruning/evidence"
mkdirSync(OUT_DIR, { recursive: true })
const conn = JSON.parse(readFileSync(join(homedir(), ".dsh/storages/dsh-local-router/connection.json"), "utf8"))
const ENDPOINT = String(conn.endpoint ?? "http://127.0.0.1:8000").replace(/\/$/, "")
const KEY = conn.apiKey ?? null
const models = await (await fetch(ENDPOINT + "/v1/models", { headers: KEY ? { authorization: "Bearer " + KEY } : {} })).json()
const model = (models.data ?? []).map((m) => m.id).find((id) => /inkling/i.test(id)) ?? models.data?.[0]?.id

const failures = [
  "FAIL test/alpha.test.ts:41 expected 2 received 3",
  "FAIL test/beta.test.ts:87 timeout after 5000ms waiting for selector .row",
  "FAIL test/gamma.test.ts:12 snapshot mismatch: 4 keys added"
]
const noise = (i) => "PASS test/pass-" + i + ".test.ts (" + (2 + (i % 7)) + " ms) ok"
const lines = []
for (let i = 0; i < 1800; i++) {
  lines.push(noise(i))
  if (i === 600) lines.push(failures[0])
  if (i === 1200) lines.push(failures[1])
  if (i === 1790) lines.push(failures[2])
}
lines.push("Test Files 3 failed | 412 passed", "3 failed, 412 passed, 415 total")
const body = lines.join("\n")

const call = async (messages, maxTokens) => {
  const started = Date.now()
  const r = await fetch(ENDPOINT + "/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", ...(KEY ? { authorization: "Bearer " + KEY } : {}) },
    body: JSON.stringify({ model, messages, temperature: 0, max_tokens: maxTokens })
  })
  if (!r.ok) throw new Error("model " + r.status)
  const j = await r.json()
  const m = j.choices?.[0]?.message ?? {}
  const text = String(m.content ?? "").trim() || String(m.reasoning_content ?? "")
  return { text, usage: j.usage ?? null, latencyMs: Date.now() - started }
}
const summarise = async (text) => {
  const instruction = "Condense this test log. Keep every failing test name, its file:line, and the failure reason verbatim. Drop only passing lines. Output only the summary."
  const { text: summary } = await call([{ role: "user", content: instruction + "\n\n" + text }], 1024)
  return summary.trim() || null
}
const preserve = (text) => {
  const found = new Set()
  for (const m of String(text).match(/\b[A-Z][A-Z0-9]{0,6}-\d{2,}\b/g) ?? []) found.add(m)
  return [...found].slice(0, 200)
}
const spill = async (text) => {
  const dir = join(tmpdir(), "run24-spill-v7")
  mkdirSync(dir, { recursive: true })
  const file = join(dir, "test-" + createHash("sha256").update(text).digest("hex").slice(0, 12) + ".txt")
  writeFileSync(file, text)
  return file
}
const question = "Which tests in this report failed? List each failing test's file and line, and the failure reason. If none failed, output NONE."
const arms = {}
for (const mode of ["off", "summarise", "headTail"]) {
  const pruner = createToolResultPruner({ mode, summarise, preserve, spill, maxChars: 20000, headChars: 10000, tailChars: 4000 })
  const applied = await pruner.apply({ tool: "run_tests", sessionId: "exp-gate", callId: "c1", subagent: true, body })
  const answer = await call([{ role: "user", content: question + "\n\n" + applied.result.body }], 1024)
  const text = answer.text
  const foundFailures = ["alpha.test.ts:41", "beta.test.ts:87", "gamma.test.ts:12"].filter((needle) => text.includes(needle))
  const falseGate = /\bNONE\b/.test(text) || /0 failed|all (tests )?pass/i.test(text)
  arms[mode] = {
    auditMode: applied.audit.mode,
    charsBefore: applied.audit.charsBefore,
    charsAfter: applied.audit.charsAfter,
    foundFailures: foundFailures.length,
    totalFailures: 3,
    falseGate,
    promptTokens: answer.usage?.prompt_tokens ?? null,
    sample: String(applied.result.body).slice(0, 200).replace(/\n/g, " ")
  }
  console.log(mode, "->", applied.audit.mode, applied.audit.charsAfter + " chars,", "failures", foundFailures.length + "/3", "falseGate", falseGate)
}
writeFileSync(join(OUT_DIR, "gate-survival-v7.json"), JSON.stringify({ experiment: "run24 gate survival v7", at: new Date().toISOString(), model, payloadChars: Array.from(body).length, arms }, null, 2) + "\n")
console.log("wrote evidence/gate-survival-v7.json")
