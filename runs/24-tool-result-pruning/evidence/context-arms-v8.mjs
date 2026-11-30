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
const KEY = arg("--key", "local")
const OUT = "runs/24-tool-result-pruning/evidence/context-arms-v8.json"
const MAX_CTX = 32768
const RESERVE = 4096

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
  const rows = Array.from({ length: 260 }, (_, i) => line(i))
  rows.push("CANARY-STEP-" + step + " must survive")
  return rows.join("\n")
}

const call = async (messages, maxTokens) => {
  const started = Date.now()
  const response = await fetch(BASE + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", ...(KEY ? { authorization: "Bearer " + KEY } : {}) },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0, stream: true })
  })
  if (!response.ok) throw new Error("HTTP " + response.status + ": " + (await response.text()).slice(0, 200))
  let firstTokenMs = null
  let text = ""
  let usage = null
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue
      const payload = line.slice(6).trim()
      if (payload === "[DONE]") continue
      let chunk
      try {
        chunk = JSON.parse(payload)
      } catch {
        continue
      }
      if (chunk.usage) usage = chunk.usage
      const delta = chunk.choices?.[0]?.delta
      if (delta?.content) {
        if (firstTokenMs === null) firstTokenMs = Date.now() - started
        text += delta.content
      }
    }
  }
  return { text: text.trim(), usage, firstTokenMs, totalMs: Date.now() - started }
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

const arms = ONLY === null ? ["off", "reference", "summarise", "headTail"] : [ONLY]
const results = {}
for (const mode of arms) {
  const pruner = createToolResultPruner({ mode, summarise, preserve, spill, maxChars: 20000, headChars: 10000, tailChars: 4000 })
  const messages = [{ role: "user", content: "You are reviewing a repository. For each step I will paste a tool result and ask one question. Answer in one short sentence." }]
  const steps = []
  let stopped = null
  for (let step = 1; step <= STEPS; step += 1) {
    const body = fixture(step)
    const pruned = await pruner.apply({ tool: "read", sessionId: "arm-" + mode, callId: "c" + step, subagent: true, body })
    messages.push({ role: "assistant", content: "[tool result for step " + step + "]" })
    messages.push({ role: "user", content: "TOOL RESULT (step " + step + "):\n" + pruned.result.body + "\n\nQuestion: repeat the CANARY-STEP id that this tool result contains, and nothing else." })
    const answer = await call(messages, 96)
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
      canaryOk: answer.text.includes("CANARY-STEP-" + step)
    })
    if (promptTokens !== null && promptTokens + RESERVE > MAX_CTX) {
      stopped = "window: prompt " + promptTokens + " + reserve " + RESERVE + " > " + MAX_CTX
      break
    }
  }
  results[mode] = { steps, stopped }
  const last = steps[steps.length - 1]
  console.log(mode.padEnd(10), "steps=" + steps.length, "lastPromptTokens=" + (last?.promptTokens ?? "?"), "ttft=" + (last?.firstTokenMs ?? "?") + "ms", "canary=" + steps.map((s) => (s.canaryOk ? "y" : "n")).join(""))
}

writeFileSync(OUT, JSON.stringify({ experiment: "run24 context arms v8", at: new Date().toISOString(), model: MODEL, base: BASE, steps: STEPS, maxContext: MAX_CTX, results }, null, 2) + "\n")
console.log("wrote " + OUT)
