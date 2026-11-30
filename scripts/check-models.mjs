#!/usr/bin/env node
// Live model probe. Answers "is this provider actually serving the models the
// profile claims?" without trusting config alone.
//
//   node scripts/check-models.mjs [--base http://127.0.0.1:8080/v1] [--key local] [--expect id1,id2]
//
// It reads GET /v1/models, prints the catalogue, checks every --expect id is
// present, and (unless --no-completion) sends one tiny chat completion to the
// first expected id to prove the path end to end. Exit 0 only when all pass.
const argOf = (name, fallback) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : fallback
}
const base = String(argOf("--base", "http://127.0.0.1:8090/v1")).replace(/\/$/, "")
const key = argOf("--key", "local")
const expect = String(argOf("--expect", "")).split(",").map((x) => x.trim()).filter(Boolean)
const skipCompletion = process.argv.includes("--no-completion")
const headers = { "content-type": "application/json", ...(key ? { authorization: "Bearer " + key } : {}) }

const failures = []
let catalogue = []
try {
  const response = await fetch(base + "/models", { headers, signal: AbortSignal.timeout(8000) })
  if (!response.ok) failures.push("GET /models -> " + response.status)
  else {
    const json = await response.json()
    catalogue = (json.data ?? json.models ?? []).map((model) => model.id).filter(Boolean)
    console.log("catalogue (" + catalogue.length + "): " + (catalogue.join(", ") || "(empty)"))
  }
} catch (error) {
  failures.push("GET /models failed: " + (error instanceof Error ? error.message : String(error)))
}

for (const id of expect) {
  if (!catalogue.includes(id)) failures.push("expected model not served: " + id)
}

const target = expect[0] ?? catalogue[0]
if (!skipCompletion && target !== undefined && failures.length === 0) {
  try {
    const started = Date.now()
    const response = await fetch(base + "/chat/completions", {
      method: "POST",
      headers,
      body: JSON.stringify({ model: target, messages: [{ role: "user", content: "Reply with the single word: ok" }], max_tokens: 16, temperature: 0 }),
      signal: AbortSignal.timeout(60000)
    })
    const json = await response.json()
    const message = json.choices?.[0]?.message ?? {}
    const text = String(message.content ?? "").trim() || String(message.reasoning_content ?? "").trim()
    if (!response.ok) failures.push("POST /chat/completions -> " + response.status)
    else if (text.length === 0) failures.push("completion returned no text for " + target)
    else console.log("completion " + target + ": " + JSON.stringify(text.slice(0, 40)) + " in " + (Date.now() - started) + " ms · usage " + JSON.stringify(json.usage ?? null))
  } catch (error) {
    failures.push("POST /chat/completions failed: " + (error instanceof Error ? error.message : String(error)))
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error("FAIL " + failure)
  process.exit(1)
}
console.log("PASS " + base + " serves " + (expect.length > 0 ? expect.join(", ") : catalogue.length + " models"))
