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
  // The configured window must equal what the server reports, never a stale literal:
  // the serving build changed 32768 -> 8192 on 2026-11-30 and this test caught it.
  const servedContext = body.data?.find((model) => model.id === "flash-next")?.context_length
  const configuredContext = Number((flash[0].match(/contextWindow:\s*(\d+)/) ?? [])[1])
  assert.equal(configuredContext, servedContext, "contextWindow must equal the server's context_length")
  const computesImage = (body.data?.find((model) => model.id === "flash-next")?.input_types ?? []).includes("image")
  assert.equal(/input:\s*\n(?:\s*-\s*[a-z]+\s*\n)*?\s*-\s*image/.test(flash[0] + "\n"), computesImage, "input modalities must match the endpoint")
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

// Declared input modalities must equal what the endpoint actually accepts. The
// model weights ARE multimodal (config.json carries a vision_config and the
// weight map has vision_tower.* tensors) but the TensorFold build serving them
// answers image parts with HTTP 400 "this server accepts text parts only", and
// `serve --help` has no vision flag (checked 2026-11-30). Advertising image in
// the profile would make DSH send parts the server rejects, so the test ties the
// two together: the day the endpoint advertises image, this fails until the
// profile declares it.
test("declared input modalities match what the endpoint enforces", async (t) => {
  if (!hasProfile) return t.skip("no profile on this machine")
  if (!(await endpointUp())) return t.skip("TensorFold is not reachable on 127.0.0.1:8090")
  const response = await fetch("http://127.0.0.1:8090/v1/models", { headers: { authorization: "Bearer local" }, signal: AbortSignal.timeout(4000) })
  const body = await response.json()
  const served = body.data?.[0] ?? {}
  const inputTypes = Array.isArray(served.input_types) ? served.input_types : []
  const servesImage = inputTypes.includes("image") || served.capabilities?.vision === true
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  const flash = block.match(/- id: flash-next[\s\S]*?(?=\n\s+- id: |\n- id: |$)/)
  assert.ok(flash !== null, "flash-next missing")
  const declaresImage = /input:\s*\n(?:\s*-\s*[a-z]+\s*\n)*?\s*-\s*image/.test(flash[0] + "\n")
  assert.equal(
    declaresImage,
    servesImage,
    declaresImage
      ? "the profile declares image input, but the endpoint serves " + JSON.stringify(inputTypes) + " (vision=" + String(served.capabilities?.vision) + ")"
      : "the endpoint now advertises image input (" + JSON.stringify(inputTypes) + "), so the profile must add - image to flash-next input"
  )
})

// Context compaction reserves completion maxTokens + headroomTokens. The plugin
// default headroom is 65536, which is larger than a 32768-token window, so a
// model switch failed with MODEL_SWITCH_COMPACTION_FAILED before this guard
// existed (2026-11-30). Every model whose window cannot absorb the default
// headroom needs a per-model compaction policy that fits.
const COMPACTION_DEFAULT_HEADROOM = 65536

/** Slice a TOP-LEVEL patch entry ("- id: <id>") out of the profile. */
const entryBlock = (id) => {
  const lines = text.split("\n")
  const start = lines.findIndex((line) => line.trim() === "- id: " + id)
  if (start < 0) return null
  const out = [lines[start]]
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^- id: /.test(lines[i])) break
    out.push(lines[i])
  }
  return out.join("\n")
}
const modelEntries = (block) =>
  [...block.matchAll(/- id: ([a-z0-9.-]+)[\s\S]*?(?=\n\s+- id: |\n- id: |$)/g)].map((match) => ({
    id: match[1],
    text: match[0],
    contextWindow: Number((match[0].match(/contextWindow:\s*(\d+)/) ?? [])[1] ?? NaN),
    maxTokens: Number((match[0].match(/maxTokens:\s*(\d+)/) ?? [])[1] ?? NaN)
  }))

test("every small-context model has a compaction policy that fits its window", { skip: !hasProfile && "no profile on this machine" }, () => {
  const provider = providerBlock("tensorfold")
  assert.ok(provider !== null, "tensorfold provider missing")
  const compaction = entryBlock("compaction-basic")
  const policies = compaction === null
    ? []
    : [...compaction.matchAll(/- provider:\s*(\S+)\s*\n\s+model:\s*(\S+)\s*\n\s+headroomTokens:\s*(\d+)/g)].map((match) => ({
        provider: match[1],
        model: match[2],
        headroomTokens: Number(match[3])
      }))
  for (const model of modelEntries(provider)) {
    if (!Number.isFinite(model.contextWindow) || model.contextWindow > COMPACTION_DEFAULT_HEADROOM) continue
    const policy = policies.find((entry) => entry.provider === "tensorfold" && entry.model === model.id)
    assert.ok(
      policy !== undefined,
      model.id + " has a " + model.contextWindow + "-token window but no compaction modelPolicy; the plugin's default " +
        COMPACTION_DEFAULT_HEADROOM + "-token headroom cannot fit (MODEL_SWITCH_COMPACTION_FAILED)"
    )
    assert.ok(
      model.maxTokens + policy.headroomTokens < model.contextWindow,
      model.id + " reserves " + model.maxTokens + " completion + " + policy.headroomTokens + " headroom of " +
        model.contextWindow + " tokens, leaving no pressure budget"
    )
  }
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
