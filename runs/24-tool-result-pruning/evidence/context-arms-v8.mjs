// Run 24 — context/prefill arm experiment (v8).
//
// The earlier arms (v6, v7) measured one tool result in isolation. This one walks a
// SESSION: each step appends a tool result to the growing conversation, asks a
// question, and records what the model actually charged us — prompt tokens, time to
// first token, and whether the prefix was cached. The pruning policy is applied at
// append time by the SHIPPED module, so the numbers are the pruned session's numbers.
//
//   node --experimental-strip-types runs/24-tool-result-pruning/evidence/context-arms-v8.mjs [--steps 4] [--arm off]
//
// Arms: off | reference | summarise | headTail. Writes context-arms-v8.json.
import { writeFileSync, mkdirSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { createToolResultPruner } from "../../../packages/plugin/lib/tool-result-pruner.js"

const arg = (name, fallback) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : fallback
}
const STEPS = Number(arg("--steps", "4"))
const ONLY = arg("--arm", null)
const BASE = String(arg("--base", "http://127.0.0.1:8090/v1")).replace(/\/$/, "")
const MODEL = arg("--model", "flash-next")
// Production threshold is 20000 chars, but a 20000-char result alone nearly fills
// an 8192-token window. The arm run lowers it so several pruned steps fit while
// every step is still above the threshold; the value is recorded in the evidence.
const MAX_CHARS = Number(arg("--maxChars", "20000"))
// head/tail are configurable for the same reason: the default 10000-char head is
// larger than a fixture that fits an 8192-token window, which would make headTail
// a no-op (keep the whole body + marker).
const HEAD_CHARS = Number(arg("--headChars", "10000"))
const TAIL_CHARS = Number(arg("--tailChars", "4000"))
const FIXTURE_CHARS = Number(arg("--fixtureChars", "2400"))
const KEY = arg("--key", "local")
const OUT = "runs/24-tool-result-pruning/evidence/context-arms-v8.json"
let MAX_CTX = 0
const RESERVE = 512

const connection = (() => {
  try {
    return JSON.parse(require("node:fs").readFileSync(join(homedir(), ".dsh/storages/dsh-local-router/connection.json"), "utf8"))
  } catch {
    return null
  }
})()

// A tool result big enough to matter (about 6k tokens) with a canary per step, so a
// dropped body is detectable in the answer as well as in the token count.
const fixture = (step) => {
  const line = (i) => "line " + i + " of a large tool result: ordinary content, pads the prompt, no identifiers"
  const perLine = line(0).length + 1
  const rows = Array.from({ length: Math.max(1, Math.round(FIXTURE_CHARS / perLine)) }, (_, i) => line(i))
  rows.push("CANARY-STEP-" + step + " must survive")
  return rows.join("\n")
}

// The TensorFold server is restarted by something external while it serves
// (F-33-02), so a 503 "server restarting" or a refused connection is a transient
// condition, not an experiment result. Retry with backoff and count the retries.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let servedContext = null
let servedInputTypes = null
const preflight = async () => {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(BASE + "/models", { headers: KEY ? { authorization: "Bearer " + KEY } : {}, signal: AbortSignal.timeout(3000) })
      if (response.ok) {
        const body = await response.json()
        const model = (body.data ?? []).find((entry) => entry.id === MODEL) ?? body.data?.[0] ?? {}
        servedContext = model.context_length ?? model.max_model_len ?? null
        servedInputTypes = model.input_types ?? null
        MAX_CTX = servedContext ?? 8192
        return true
      }
    } catch {}
    await sleep(3000)
  }
  return false
}

const callOnce = async (messages, maxTokens) => {
  const started = Date.now()
  // Non-streaming: this server's streaming path omits the usage chunk
  // intermittently, and a null usage would be an unmeasured step. A plain call
  // always carries usage. Prefill time is read separately from the server log.
  const response = await fetch(BASE + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", ...(KEY ? { authorization: "Bearer " + KEY } : {}) },
    body: JSON.stringify({
      model: MODEL,
      messages,
      max_tokens: maxTokens,
      temperature: 0,
      reasoning_effort: "none"
    })
  })
  const raw = await response.text()
  if (!response.ok) throw new Error("HTTP " + response.status + ": " + raw.slice(0, 200))
  const json = JSON.parse(raw)
  const message = json.choices?.[0]?.message ?? {}
  const text = String(message.content ?? "").trim() || String(message.reasoning_content ?? "").trim()
  if (json.usage === undefined || json.usage === null) throw new Error("response without usage")
  return { text, usage: json.usage, firstTokenMs: null, totalMs: Date.now() - started, tensorfold: json.tensorfold ?? null, finish: json.choices?.[0]?.finish_reason ?? null }
}

let retries = 0
const call = async (messages, maxTokens) => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await callOnce(messages, maxTokens)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const transient = /HTTP 50[34]|ECONNREFUSED|fetch failed|server restarting|without usage/i.test(message)
      if (!transient || attempt === 5) throw error
      retries += 1
      console.log("  retry " + (attempt + 1) + " after transient: " + message.slice(0, 80))
      await sleep(4000 * (attempt + 1))
    }
  }
  throw new Error("unreachable")
}

const summarise = async (body) => {
  const instruction = "Condense this tool result. Keep every identifier, path, number and error string verbatim. Output only the summary."
  const { text } = await call([{ role: "user", content: instruction + "\n\n" + body }], 512)
  return text.trim().length > 0 ? text.trim() : null
}
const preserve = (body) => [...new Set(String(body).match(/\b[A-Z][A-Z0-9]{0,6}-\d{2,}\b/g) ?? [])].slice(0, 50)
const spill = async (body) => {
  const dir = join(tmpdir(), "run24-v8-spill")
  mkdirSync(dir, { recursive: true })
  const file = join(dir, "tool-" + createHash("sha256").update(body).digest("hex").slice(0, 12) + ".txt")
  writeFileSync(file, body)
  return file
}

if (!(await preflight())) {
  console.error("endpoint " + BASE + " never answered /models")
  process.exit(2)
}
const arms = ONLY === null ? ["off", "reference", "summarise", "headTail"] : [ONLY]
const results = {}
for (const mode of arms) {
  const pruner = createToolResultPruner({ mode, summarise, preserve, spill, maxChars: MAX_CHARS, headChars: HEAD_CHARS, tailChars: TAIL_CHARS })
  const messages = [{ role: "user", content: "You are reviewing a repository. For each step I will paste a tool result and ask one question. Answer in one short sentence." }]
  const steps = []
  let stopped = null
  for (let step = 1; step <= STEPS; step += 1) {
    const body = fixture(step)
    const pruned = await pruner.apply({ tool: "read", sessionId: "arm-" + mode, callId: "c" + step, subagent: true, body })
    messages.push({ role: "assistant", content: "[tool result for step " + step + "]" })
    messages.push({ role: "user", content: "TOOL RESULT (step " + step + "):\n" + pruned.result.body + "\n\nQuestion: the tool result for step " + step + " contains exactly one CANARY-STEP id. Reply with the CANARY-STEP id for step " + step + " only." })
    const answer = await call(messages, 128)
    messages.push({ role: "assistant", content: answer.text })
    const promptTokens = answer.usage?.prompt_tokens ?? null
    steps.push({
      step,
      mode: pruned.audit.mode,
      bodyChars: pruned.audit.charsBefore,
      appendedChars: pruned.audit.charsAfter,
      promptTokens,
      cachedTokens: answer.usage?.prompt_tokens_details?.cached_tokens ?? null,
      firstTokenMs: answer.firstTokenMs,
      totalMs: answer.totalMs,
      thinking: answer.tensorfold?.enable_thinking ?? null,
      canaryOk: answer.text.includes("CANARY-STEP-" + step)
    })
    if (promptTokens !== null && promptTokens + RESERVE > MAX_CTX) {
      stopped = "window: prompt " + promptTokens + " + reserve " + RESERVE + " > " + MAX_CTX
      break
    }
  }
  results[mode] = { steps, stopped }
  const last = steps[steps.length - 1]
  console.log(mode.padEnd(10), "steps=" + steps.length, "promptTokens=" + steps.map((s) => s.promptTokens ?? "?").join(">"), "lastTotalMs=" + (last?.totalMs ?? "?"), "canary=" + steps.map((s) => (s.canaryOk ? "y" : "n")).join(""))
}

writeFileSync(OUT, JSON.stringify({ experiment: "run24 context arms v8", at: new Date().toISOString(), model: MODEL, base: BASE, steps: STEPS, maxChars: MAX_CHARS, fixtureChars: FIXTURE_CHARS, headChars: HEAD_CHARS, tailChars: TAIL_CHARS, maxContext: MAX_CTX, servedContext, servedInputTypes, transientRetries: retries, results }, null, 2) + "\n")
console.log("wrote " + OUT)
