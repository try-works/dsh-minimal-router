// The architecture model is a gate, not a diagram: the suite fails when the
// wiremap model drifts from the code (a snippet gone, an edge without evidence,
// a rule broken) - see docs/WIREMAP.md and run 38.
import { test } from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const candidates = [join(homedir(), ".local", "bin", "wiremap"), "/opt/homebrew/bin/wiremap", "/usr/local/bin/wiremap"]
const binary = candidates.find((p) => existsSync(p))

test("R-38-01/02/03 · the wiremap model matches the code", { skip: binary === undefined ? "wiremap is not installed on this machine" : false }, () => {
  const out = execFileSync(binary, ["check"], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  assert.equal(out.trim(), "", "wiremap check reported problems:\n" + out)
})

test("R-38-01 · the model and its evidence are committed", () => {
  assert.ok(existsSync("wiremap/model.txt"), "wiremap/model.txt exists")
  assert.ok(existsSync("wiremap/evidence.txt"), "wiremap/evidence.txt exists")
})
