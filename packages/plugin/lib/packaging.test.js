import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = join(here, "..")
const pkg = JSON.parse(readFileSync(join(pluginRoot, "package.json"), "utf8"))

test("packaging: the plugin is a versioned, packable package", () => {
  assert.equal(pkg.name, "@try-works/dsh-minimal-router")
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
  assert.notEqual(pkg.version, "0.0.0")
  assert.notEqual(pkg.private, true, "private:true blocks a package artifact")
  assert.equal(pkg.main, "./lib/index.js")
  assert.equal(pkg.exports["."], "./lib/index.js")
})

test("packaging: the files allowlist ships the runtime surface only", () => {
  const files = pkg.files ?? []
  for (const entry of ["lib", "client/index.js", "cordis.patch.yml", "README.md", "LICENSE"]) {
    assert.ok(files.includes(entry), "files allowlist must include " + entry)
  }
  assert.ok(files.includes("!**/*.test.js"), "tests must be excluded")
  assert.ok(files.includes("!**/*.test.ts"), "tests must be excluded")
})

test("packaging: every artifact the package references exists", () => {
  assert.ok(existsSync(join(pluginRoot, "lib", "index.js")), "lib/index.js")
  assert.ok(existsSync(join(pluginRoot, "lib", "engine-adapter.js")), "engine adapter")
  assert.ok(existsSync(join(pluginRoot, "client", "index.js")), "built client bundle")
  assert.ok(existsSync(join(pluginRoot, "cordis.patch.yml")), "cordis patch")
  assert.ok(existsSync(join(pluginRoot, "README.md")), "README")
  const patch = readFileSync(join(pluginRoot, "cordis.patch.yml"), "utf8")
  assert.match(patch, /@dsh-local-router\/plugin/, "patch names the plugin")
})

test("packaging: DSH discovers the bundle and client entry", () => {
  assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml")
  assert.equal(pkg.dsh.client.platform, "web")
  const readme = readFileSync(join(pluginRoot, "README.md"), "utf8")
  assert.match(readme, /pnpm pack/)
  assert.match(readme, /api\/router\/health/)
  assert.match(readme, /engine-provider/)
  assert.match(readme, /Optional deploy/)
})
