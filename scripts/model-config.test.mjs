import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

// Model configuration guard (Run 24 experiments need a local model that oMLX does
// not serve). It reads the USER profile because that is where providers live for
// this machine; when the profile is absent (CI, another machine) the test skips
// rather than pretending to pass.
const profilePath = join(homedir(), ".dsh", "profiles", "desktop", "cordis.patch.yml")
const hasProfile = existsSync(profilePath)
const text = hasProfile ? readFileSync(profilePath, "utf8") : ""

/** Slice one provider block out of the llm-pi-ai providers map (indent-based). */
const providerBlock = (name) => {
  const lines = text.split("\n")
  const start = lines.findIndex((line) => new RegExp("^\\s{6}" + name + ":\\s*$").test(line))
  if (start < 0) return null
  const indent = lines[start].match(/^\s*/)[0].length
  const out = [lines[start]]
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (line.trim() === "") { out.push(line); continue }
    const lineIndent = line.match(/^\s*/)[0].length
    if (lineIndent <= indent) break
    out.push(line)
  }
  return out.join("\n")
}

test("the profile declares the tensorfold provider", { skip: !hasProfile && "no ~/.dsh/profiles/desktop/cordis.patch.yml on this machine" }, () => {
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "the llm-pi-ai providers map must contain a tensorfold entry")
  assert.match(block, /baseURL:\s*http:\/\/127\.0\.0\.1:8090\/v1/)
  assert.match(block, /Authorization:\s*Bearer local/)
  assert.match(block, /api:\s*openai-completions/)
})

test("every tensorfold model declares the fields DSH needs", { skip: !hasProfile && "no profile on this machine" }, () => {
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  const models = block.split(/\n\s*- id:/).slice(1)
  assert.ok(models.length > 0, "the tensorfold provider must declare at least one model")
  for (const model of models) {
    const id = model.split("\n")[0].trim()
    assert.ok(id.length > 0, "a model entry has no id")
    assert.match(model, /contextWindow:\s*\d+/, id + " needs a contextWindow")
    assert.match(model, /maxTokens:\s*\d+/, id + " needs maxTokens")
    assert.match(model, /input:/, id + " needs an input modality list")
  }
})

// The Qwen entry can only be added from the live catalogue (DEC-33-01), so this
// guard is red exactly when it can be acted on: the endpoint answers and the model
// is still missing. While TensorFold is down the correct state is "blocked", not
// "misconfigured", and a red suite would hide real failures behind a known one.
const endpointUp = async () => {
  try {
    const response = await fetch("http://127.0.0.1:8090/v1/models", { headers: { authorization: "Bearer local" }, signal: AbortSignal.timeout(1500) })
    return response.ok
  } catch {
    return false
  }
}

test("every model the endpoint serves is configured, including flash-next", async (t) => {
  if (!hasProfile) return t.skip("no profile on this machine")
  if (!(await endpointUp())) return t.skip("TensorFold is not reachable on 127.0.0.1:8090, so its catalogue cannot be compared (F-33-01)")
  const response = await fetch("http://127.0.0.1:8090/v1/models", { headers: { authorization: "Bearer local" }, signal: AbortSignal.timeout(4000) })
  const body = await response.json()
  const catalogue = (body.data ?? []).map((model) => model.id).filter(Boolean)
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  const configured = (block.match(/- id: [a-z0-9.-]+/g) ?? []).map((line) => line.replace("- id: ", ""))
  const missing = catalogue.filter((id) => !configured.includes(id))
  assert.deepEqual(missing, [], "the endpoint serves models the profile does not configure: " + missing.join(", "))
  const flash = block.match(/- id: flash-next[\s\S]*?(?=\n\s+- id: |\n- id: |$)/)
  assert.ok(flash !== null, "flash-next (Qwen 3.8 Flash Next) must be configured under tensorfold")
  assert.match(flash[0], /contextWindow:\s*32768/, "the server reports a 32768 context for flash-next")
  assert.match(flash[0], /name:.*qwen/i, "the display name must say which model family it is")
  assert.match(flash[0], /reasoningEfforts:/, "the endpoint reports reasoning efforts, so the model entry declares them")
})

// The llm-pi-ai schema (dsh --dump-config-schema) is the authority here:
//   provider: reasoning = off|minimal|low|medium|high|xhigh|max
//   model:    reasoningEfforts = { <LEVEL>: <provider value> }
// "thinking" and "reasoningEffort" are NOT provider keys: setting them is
// silently ignored, so effort never reaches the endpoint (found 2026-11-30).
const LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"]

test("the provider uses schema keys for reasoning, not thinking/reasoningEffort", { skip: !hasProfile && "no profile on this machine" }, () => {
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  assert.equal(/^\s+thinking:/m.test(block), false, "provider 'thinking' is not an llm-pi-ai key; use 'reasoning'")
  assert.equal(/^\s+reasoningEffort:/m.test(block), false, "provider 'reasoningEffort' is not a key; per-model is 'reasoningEfforts'")
  assert.match(block, /^\s+reasoning:\s*(off|minimal|low|medium|high|xhigh|max)\s*$/m, "the provider default must be a schema LEVEL")
})

test("flash-next maps schema LEVELs to values the endpoint supports", { skip: !hasProfile && "no profile on this machine" }, () => {
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  const flash = block.match(/- id: flash-next[\s\S]*?(?=\n\s+- id: |\n- id: |$)/)
  assert.ok(flash !== null, "flash-next missing")
  const mappings = [...flash[0].matchAll(/^\s+(off|minimal|low|medium|high|xhigh|max):\s*([a-z]+)\s*$/gm)]
  assert.ok(mappings.length >= 4, "flash-next should map the levels it can express, got " + mappings.length)
  const supported = ["none", "low", "medium", "xhigh"]
  for (const [, level, value] of mappings) {
    assert.ok(LEVELS.includes(level), level + " is not a schema LEVEL")
    assert.ok(supported.includes(value), "level " + level + " maps to '" + value + "', which the endpoint does not advertise")
  }
})
