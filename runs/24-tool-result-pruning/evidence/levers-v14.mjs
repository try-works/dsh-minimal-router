// v14 - two remaining levers, measured against the live local endpoint:
//   A) the tool catalogue: what does dropping N tools do to a child's first prompt?
//   B) summarise: local (cold and warm) vs remote, same body, same instruction.
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { zstdDecompressSync } from "node:zlib"
import { join } from "node:path"
import { homedir } from "node:os"

const NL = String.fromCharCode(10)
const LOCAL = "http://127.0.0.1:11234/v1/chat/completions"
const LOCAL_MODEL = "Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw"
const REMOTE = "https://api.deepseek.com/chat/completions"
const OUT = "runs/24-tool-result-pruning/evidence/levers-v14.json"

const call = async (url, body, headers) => {
  const started = Date.now()
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
  const raw = await response.text()
  const ms = Date.now() - started
  if (!response.ok) return { ok: false, status: response.status, ms, error: raw.slice(0, 200) }
  const json = JSON.parse(raw)
  const usage = json.usage || {}
  const message = (json.choices && json.choices[0] && json.choices[0].message) || {}
  return { ok: true, ms, promptTokens: usage.prompt_tokens ?? null, completionTokens: usage.completion_tokens ?? null, cached: usage.prompt_tokens_details ? usage.prompt_tokens_details.cached_tokens : null, text: String(message.content || "").trim(), reasoning: String(message.reasoning_content || "").slice(0, 200) }
}

// ---- A) tool catalogue ------------------------------------------------------
const sessionBase = join(homedir(), ".dsh/sessions/--private-tmp-r24-v13-reference-3--")
const sessionDir = join(sessionBase, readdirSync(sessionBase)[0])
const file = readdirSync(sessionDir).find((x) => x.endsWith(".zstd"))
const buf = readFileSync(join(sessionDir, file))
const M = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
const offs = []
let i = buf.indexOf(M, 0)
while (i !== -1) { offs.push(i); i = buf.indexOf(M, i + 4) }
const events = []
for (let k = 0; k < offs.length; k += 1) {
  const a = offs[k], b = k + 1 < offs.length ? offs[k + 1] : buf.length
  try { const t = zstdDecompressSync(buf.subarray(a, b)).toString("utf8"); for (const l of t.split(NL)) if (l.trim()) { try { events.push(JSON.parse(l)) } catch {} } } catch {}
}
const requestHeader = events.find((e) => e.type === "request/header")
const allTools = requestHeader?.data?.header?.tools || []
const systemMsg = events.find((e) => e.type === "system/message")
const systemText = (systemMsg?.data?.message?.content || []).map((c) => c.text || "").join("")
const childBrief = "Read /tmp/r24-v13/reference-3/big.ts, find the specification for encodeRanges, implement it in solution.mjs, then run node --test tests/encode.test.mjs and report the pass/fail counts."
const keep = ["read", "write", "edit", "bash", "grep", "glob", "todo_write", "working_directory"]
const leanTools = allTools.filter((t) => keep.includes(t.name))

const toolRun = async (tools, label) => {
  const result = await call(LOCAL, {
    model: LOCAL_MODEL,
    messages: [{ role: "system", content: systemText }, { role: "user", content: childBrief }],
    tools,
    max_tokens: 4,
    temperature: 0,
    reasoning_effort: "none"
  }, {})
  return { label, toolCount: tools.length, toolChars: JSON.stringify(tools).length, systemChars: systemText.length, ...result }
}

// ---- B) summarise -----------------------------------------------------------
const identifiers = Array.from({ length: 12 }, (_, k) => "ID_" + String(k + 1).padStart(2, "0") + "_" + (1000 + k * 7))
const rows = []
for (let k = 0; k < 1400; k += 1) rows.push("log line " + k + " ordinary content for a large tool result")
rows.splice(400, 0, "FAILURE at step 7: " + identifiers[0] + " " + identifiers[1])
rows.splice(800, 0, "the build failed because " + identifiers[5] + " was missing")
rows.splice(1200, 0, "related: " + identifiers.slice(0, 12).join(" "))
const body = rows.join(NL)
const instruction = "Summarise this tool result in at most 4 lines. Keep every identifier (tokens like ID_NN_NNNN) verbatim. Report what failed and what it references."
const score = (text) => ({ kept: identifiers.filter((id) => text.includes(id)).length, of: identifiers.length, chars: text.length })

const summariseLocalCold = await call(LOCAL, {
  model: LOCAL_MODEL,
  messages: [{ role: "user", content: instruction + NL + NL + body }],
  max_tokens: 300, temperature: 0, reasoning_effort: "none"
}, {})
// Warm = the same prefix as the cold call plus one turn, i.e. the body is already
// in the conversation when the summary is asked for (the lazy E4 path).
const summariseLocalWarm = await call(LOCAL, {
  model: LOCAL_MODEL,
  messages: [
    { role: "user", content: instruction + NL + NL + body },
    { role: "assistant", content: (summariseLocalCold.text || "summary") },
    { role: "user", content: "Repeat that summary in one line, identifiers unchanged." }
  ],
  max_tokens: 200, temperature: 0, reasoning_effort: "none"
}, {})

const remoteKey = process.env.DEEPSEEK_API_KEY
const summariseRemote = remoteKey
  ? await call(REMOTE, { model: "deepseek-chat", messages: [{ role: "user", content: instruction + NL + NL + body }], max_tokens: 300, temperature: 0 }, { authorization: "Bearer " + remoteKey })
  : { ok: false, skipped: true, error: "DEEPSEEK_API_KEY is not set in this environment" }

const result = {
  experiment: "levers v14",
  at: new Date().toISOString(),
  toolCatalogue: {
    total: { count: allTools.length, chars: JSON.stringify(allTools).length },
    lean: { count: leanTools.length, chars: JSON.stringify(leanTools).length, names: keep },
    measured: {
      all: await toolRun(allTools, "all " + allTools.length + " tools"),
      lean: await toolRun(leanTools, "lean " + leanTools.length + " tools")
    }
  },
  summarise: {
    bodyChars: body.length,
    identifiers: identifiers.length,
    localCold: { ...summariseLocalCold, score: summariseLocalCold.ok ? score(summariseLocalCold.text) : null },
    localWarm: { ...summariseLocalWarm, score: summariseLocalWarm.ok ? score(summariseLocalWarm.text) : null },
    remote: { ...summariseRemote, score: summariseRemote.ok ? score(summariseRemote.text) : null }
  }
}
writeFileSync(OUT, JSON.stringify(result, null, 2) + NL)
const t = result.toolCatalogue.measured
console.log("TOOLS  all:", t.all.toolCount, "tools", t.all.toolChars, "chars ->", t.all.promptTokens, "tokens,", t.all.ms + "ms | lean:", t.lean.toolCount, "tools", t.lean.toolChars, "chars ->", t.lean.promptTokens, "tokens,", t.lean.ms + "ms")
const s = result.summarise
console.log("SUMMARISE local cold:", s.localCold.ok ? s.localCold.ms + "ms " + s.localCold.promptTokens + "tok kept " + s.localCold.score.kept + "/12" : s.localCold.error)
console.log("SUMMARISE local warm:", s.localWarm.ok ? s.localWarm.ms + "ms " + s.localWarm.promptTokens + "tok cached " + s.localWarm.cached + " kept " + s.localWarm.score.kept + "/12" : s.localWarm.error)
console.log("SUMMARISE remote    :", s.remote.ok ? s.remote.ms + "ms " + s.remote.promptTokens + "tok kept " + s.remote.score.kept + "/12" : (s.remote.skipped ? "SKIPPED - " + s.remote.error : s.remote.error))
console.log("wrote " + OUT)
