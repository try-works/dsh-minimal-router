// The architecture model is a gate, not a diagram: the suite fails when the
// wiremap model drifts from the code (a snippet gone, an edge without evidence,
// a rule broken) - see docs/WIREMAP.md and run 38.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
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

// Run 38 · R-38-04: the model stays in step with Paper. Every wiremap node names the
// p-3-0 architecture board that documents it, and the board set is checked against a
// committed snapshot of the real page (wiremap/paper-snapshot.json, read via the Paper
// MCP). A renamed or deleted board fails here instead of drifting silently.
const paperMap = JSON.parse(readFileSync(new URL("../wiremap/paper-map.json", import.meta.url), "utf8"))
const paperSnapshot = JSON.parse(readFileSync(new URL("../wiremap/paper-snapshot.json", import.meta.url), "utf8"))

test("R-38-04 · every wiremap node maps to an architecture board on p-3-0", () => {
  const modelNodes = readFileSync(new URL("../wiremap/model.txt", import.meta.url), "utf8")
    .split("\n")
    .filter((line) => /^(service|store) /.test(line))
    .map((line) => line.split(" ")[1])
  assert.ok(modelNodes.length > 0, "the model has nodes")
  const mapped = Object.keys(paperMap.nodes)
  for (const node of modelNodes) {
    assert.ok(mapped.includes(node), "wiremap node '" + node + "' has no Paper mapping in wiremap/paper-map.json")
  }
  for (const node of mapped) {
    assert.ok(modelNodes.includes(node), "wiremap/paper-map.json maps '" + node + "', which is not a model node")
  }
})

test("R-38-04 · the mapping points at boards that exist on the architecture page", () => {
  assert.equal(paperMap.paper.pageId, paperSnapshot.pageId, "the map and the snapshot describe the same page")
  const snapshotIds = new Set(paperSnapshot.boards.map((board) => board.id))
  for (const [node, boardIds] of Object.entries(paperMap.nodes)) {
    assert.ok(boardIds.length > 0, node + " maps to at least one board")
    for (const boardId of boardIds) {
      assert.ok(Object.prototype.hasOwnProperty.call(paperMap.boards, boardId), node + " points at undeclared board " + boardId)
      assert.ok(snapshotIds.has(boardId), "board " + boardId + " is not on p-3-0 any more; refresh wiremap/paper-snapshot.json with the Paper MCP")
    }
  }
})
