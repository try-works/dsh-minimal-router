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
  assert.match(block, /baseURL:\s*http:\/\/127\.0\.0\.1:8080\/v1/)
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
    const response = await fetch("http://127.0.0.1:8080/v1/models", { headers: { authorization: "Bearer local" }, signal: AbortSignal.timeout(1500) })
    return response.ok
  } catch {
    return false
  }
}

test("tensorfold serves a Qwen 3.8 Flash model for the pruning experiments", async (t) => {
  if (!hasProfile) return t.skip("no profile on this machine")
  if (!(await endpointUp())) return t.skip("TensorFold is not reachable on 127.0.0.1:8080, so its catalogue cannot name the model (F-33-01)")
  const block = providerBlock("tensorfold")
  assert.ok(block !== null, "tensorfold provider missing")
  assert.match(
    block,
    /(id|name):\s*.*qwen/i,
    "the endpoint is up, so the Qwen 3.8 Flash id is readable from GET /v1/models: add it under providers.tensorfold.models"
  )
})
