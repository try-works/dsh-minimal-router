#!/usr/bin/env node
// Smoke test for the vendored stack: resolves every package and imports the runtime
// surfaces a Node-side build uses. Browser-only packages are checked structurally.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const rows = []
const check = async (label, fn) => {
  try {
    const detail = await fn()
    rows.push([label, "ok", String(detail ?? "")])
  } catch (error) {
    rows.push([label, "FAIL", String((error && error.message) || error).split("\n")[0]])
  }
}

await check("resolve effect", () => import.meta.resolve("effect"))
await check("import effect", async () => {
  const mod = await import("effect")
  return "Effect" in mod && "Layer" in mod && "Schema" in mod ? "Effect, Layer, Schema" : Object.keys(mod).length + " exports"
})
await check("resolve @effect/ui", () => import.meta.resolve("@effect/ui"))
await check("import @effect/ui", async () => {
  const mod = await import("@effect/ui")
  return Object.keys(mod).length + " exports (e.g. " + Object.keys(mod).slice(0, 4).join(", ") + ")"
})
await check("import @effect/ui/html", async () => {
  const mod = await import("@effect/ui/html")
  const wanted = ["BrowserHost", "Html", "HtmlHydrate", "HtmlServer"]
  return wanted.filter((k) => k in mod).join(", ") || Object.keys(mod).slice(0, 6).join(", ")
})
await check("import @effect/ui/testing", async () => {
  const mod = await import("@effect/ui/testing")
  return Object.keys(mod).slice(0, 6).join(", ")
})
await check("import @alchemy.run/domain", async () => {
  const mod = await import("@alchemy.run/domain")
  return Object.keys(mod).length + " exports (e.g. " + Object.keys(mod).slice(0, 5).join(", ") + ")"
})
await check("@ui-sdk/web package", async () => {
  const dir = path.join(root, "vendor/ui-sdk-web")
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"))
  const manifest = path.join(dir, "custom-elements.json")
  const browser = path.join(dir, "browser/web.js")
  return [
    pkg.name + "@" + pkg.version,
    fs.existsSync(manifest) ? "custom-elements.json" : "missing manifest",
    fs.existsSync(browser) ? "browser/web.js" : "missing browser bundle",
  ].join(" · ")
})
await check("@ui-sdk/core package", async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "vendor/ui-sdk-core/package.json"), "utf8"))
  return pkg.name + "@" + pkg.version
})
await check("vendored workspace links", async () => {
  const links = fs.readdirSync(path.join(root, "node_modules/@effect"))
  const targets = links.map((name) => {
    const p = path.join(root, "node_modules/@effect", name)
    const real = fs.realpathSync(p)
    return name + " -> " + path.relative(root, real)
  })
  return targets.join(", ")
})

let failed = 0
for (const [label, status, detail] of rows) {
  if (status !== "ok") failed += 1
  console.log(status.padEnd(4) + " " + label.padEnd(26) + (detail ? "  " + detail : ""))
}
console.log("\n" + (rows.length - failed) + "/" + rows.length + " checks ok")
process.exit(failed === 0 ? 0 : 1)
