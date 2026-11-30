// Run 24 — plugin arm experiment (v6).
// Runs the SHIPPED pruner module over one large synthetic tool result, once per
// mode, and measures what a model can still recover from what the model would
// actually receive. Arms: off | reference | summarise | headTail.
//
// Output: runs/24-tool-result-pruning/evidence/plugin-arms-v6.json
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { createToolResultPruner } from "../../../packages/plugin/lib/tool-result-pruner.js"

const OUT_DIR = "runs/24-tool-result-pruning/evidence"
const OUT = join(OUT_DIR, "plugin-arms-v6.json")
mkdirSync(OUT_DIR, { recursive: true })

const conn = JSON.parse(readFileSync(join(homedir(), ".dsh/storages/dsh-local-router/connection.json"), "utf8"))
const ENDPOINT = String(conn.endpoint ?? "http://127.0.0.1:8000").replace(/\/$/, "")
const KEY = conn.apiKey ?? null

const ids = Array.from({ length: 12 }, (_, i) => "ID-" + String(1000 + i * 137).padStart(4, "0"))
const filler = (n) => Array.from({ length: n }, (_, i) => "line " + i + " of a long tool result with ordinary content and no identifiers").join("\n")
const chunk = filler(200)
const parts = []
for (let i = 0; i < ids.length; i++) {
  parts.push(chunk)
  parts.push("DECLARATION " + ids[i] + " binds requirement R-24-" + String(i + 1).padStart(2, "0") + " to this artifact")
}
parts.push(chunk)
parts.push("TAIL-RECORD: the final section names ID-9999 and nothing else")
const body = parts.join("\n")
const tailId = "ID-9999"
const measures = { chars: Array.from(body).length }

const call = async (messages, options = {}) => {
  const startedAt = Date.now()
  const response = await fetch(ENDPOINT + "/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", ...(KEY ? { authorization: "Bearer " + KEY } : {}) },
    body: JSON.stringify({ model: options.model, messages, temperature: 0, ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}) })
  })
  const latencyMs = Date.now() - startedAt
  if (!response.ok) throw new Error("model " + response.status + ": " + (await response.text()).slice(0, 200))
  const json = await response.json()
  const message = json.choices?.[0]?.message ?? {}
  // A reasoning model can return its answer in reasoning_content with an empty
  // content field; measuring only content would report a false zero.
  const text = String(message.content ?? "").trim()
  const reasoning = String(message.reasoning_content ?? "")
  return { text: text.length > 0 ? text : reasoning, latencyMs, usage: json.usage ?? null }
}

const models = await (await fetch(ENDPOINT + "/v1/models", { headers: KEY ? { authorization: "Bearer " + KEY } : {} })).json()
const model = (models.data ?? models.models ?? []).map((m) => m.id).find((id) => /inkling/i.test(id)) ?? (models.data ?? [])[0]?.id
if (!model) throw new Error("no model available")

const extractPrompt = "The text below is a tool result. List every identifier that matches the pattern ID-#### that appears in it, one per line, and nothing else. If none appear, output NONE."
const recover = async (text) => {
  let attempt = await call([{ role: "user", content: extractPrompt + "\n\n" + text }], { model, maxTokens: 1024 })
  if (String(attempt.text).trim().length === 0) {
    attempt = await call([{ role: "user", content: extractPrompt + "\n\n" + text }], { model, maxTokens: 2048 })
  }
  const { text: answer, latencyMs, usage } = attempt
  const found = new Set((String(answer).match(/ID-\d{4}/g) ?? []))
  const recovered = ids.filter((id) => found.has(id)).length
  return { recovered, total: ids.length, tailRecovered: found.has(tailId), answer: answer.slice(0, 400), promptTokens: usage?.prompt_tokens ?? null, latencyMs }
}

const spillDir = join(tmpdir(), "run24-spill")
mkdirSync(spillDir, { recursive: true })
const spill = async (text) => {
  const file = join(spillDir, "read_file-" + createHash("sha256").update(text).digest("hex").slice(0, 16) + ".txt")
  writeFileSync(file, text)
  return file
}
const summarise = async (text) => {
  const instruction = [
    "Condense the following tool result into a terse summary.",
    "Preserve verbatim every identifier, file path, command, error string, numeric value, and function signature.",
    "Do not invent facts. Output only the summary text."
  ].join(" ")
  const { text: summary } = await call([{ role: "user", content: instruction + "\n\n" + text }], { model })
  return summary.trim().length > 0 ? summary.trim() : null
}

const arms = {}
for (const mode of ["off", "reference", "summarise", "headTail"]) {
  const rows = []
  // Mirrors the host's preserveForPruner (packages/plugin/lib/index.js): the
  // deterministic identifier index appended to a model summary.
  const preserve = (text) => {
    const found = new Set()
    for (const match of String(text).match(/\b[A-Z][A-Z0-9]{0,6}-\d{2,}\b/g) ?? []) found.add(match)
    return [...found].slice(0, 200)
  }
  const pruner = createToolResultPruner({
    mode,
    summarise,
    preserve,
    spill,
    now: () => new Date().toISOString(),
    ...(mode === "headTail" ? { maxChars: 20000, headChars: 10000, tailChars: 4000 } : {})
  })
  const applied = await pruner.apply({ tool: "read_file", sessionId: "exp-child-1", callId: "call-1", subagent: true, body })
  const prunedBody = applied.result.body
  const charsAfter = Array.from(prunedBody).length
  const spillPath = applied.audit.spillPath ?? null
  let spillCorrect = null
  if (spillPath !== null) {
    spillCorrect = existsSync(spillPath) && readFileSync(spillPath, "utf8") === body && statSync(spillPath).size > 0
  }
  const recovery = await recover(prunedBody)
  rows.push({
    mode,
    auditMode: applied.audit.mode,
    charsBefore: applied.audit.charsBefore,
    charsAfter,
    reduction: Number((1 - charsAfter / applied.audit.charsBefore).toFixed(4)),
    spillPath,
    spillContainsFullBody: spillCorrect,
    bodyLeakedIntoPointer: mode === "reference" ? prunedBody.includes(ids[0]) : null,
    sample: prunedBody.slice(0, 240).replace(/\n/g, " "),
    ...recovery
  })
  arms[mode] = rows[0]
  console.log(mode, "->", applied.audit.mode, charsAfter + " chars,", "recovered", recovery.recovered + "/12", "tail", recovery.tailRecovered)
}

writeFileSync(OUT, JSON.stringify({
  experiment: "run24 plugin arms v6",
  at: new Date().toISOString(),
  model,
  endpoint: ENDPOINT,
  payloadChars: measures.chars,
  identifiers: ids,
  tailId,
  arms
}, null, 2) + "\n")
console.log("wrote " + OUT)
