#!/usr/bin/env node
// Vendors the pinned upstream packages listed in vendor/VENDOR.json.
//
//   node scripts/vendor.mjs            sync (download missing/mismatched, extract)
//   node scripts/vendor.mjs --verify   check existing vendor dirs against the manifest
//   node scripts/vendor.mjs --force    re-download and re-extract everything
//   node scripts/vendor.mjs --only effect,ui-sdk-web
//
// The extracted package contents are committed under vendor/<id>/ and included in
// the pnpm workspace, so packages depend on them with "workspace:*".
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const vendorDir = path.join(root, "vendor")
const cacheDir = path.join(root, ".vendor-cache")
const manifestPath = path.join(vendorDir, "VENDOR.json")

const args = process.argv.slice(2)
const verifyOnly = args.includes("--verify")
const force = args.includes("--force")
const onlyIndex = args.indexOf("--only")
const only = onlyIndex >= 0 ? new Set(String(args[onlyIndex + 1] || "").split(",").filter(Boolean)) : null

function fail(message) {
  console.error("vendor: " + message)
  process.exit(1)
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex")
}

function localVendoredFile(id) {
  return path.join(vendorDir, id, "VENDORED.json")
}

function readVendored(id) {
  const file = localVendoredFile(id)
  if (!fs.existsSync(file)) return null
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))
  } catch {
    return null
  }
}

async function download(url, destination) {
  const response = await fetch(url, { redirect: "follow" })
  if (!response.ok) fail("download failed " + response.status + " " + url)
  const bytes = Buffer.from(await response.arrayBuffer())
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  fs.writeFileSync(destination, bytes)
  return bytes
}

function extract(tarball, destination) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vendor-"))
  const result = spawnSync("tar", ["-xzf", tarball, "-C", tmp], { encoding: "utf8" })
  if (result.status !== 0) fail("tar failed for " + tarball + ": " + result.stderr)
  const packageDir = path.join(tmp, "package")
  if (!fs.existsSync(packageDir)) fail("tarball has no package/ root: " + tarball)
  fs.rmSync(destination, { recursive: true, force: true })
  fs.mkdirSync(destination, { recursive: true })
  fs.cpSync(packageDir, destination, { recursive: true, dereference: true })
  fs.rmSync(tmp, { recursive: true, force: true })
}

function fmt(bytes) {
  if (bytes > 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB"
  return Math.round(bytes / 1024) + " kB"
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
const entries = manifest.entries.filter((entry) => !only || only.has(entry.id))
if (entries.length === 0) fail("no entries selected")
fs.mkdirSync(cacheDir, { recursive: true })

let ok = 0
let changed = 0
let failed = 0

for (const entry of entries) {
  const label = entry.name + "@" + entry.version
  const vendored = readVendored(entry.id)
  const matches = vendored && vendored.source && vendored.source.sha256 === entry.source.sha256

  if (verifyOnly) {
    if (!matches) {
      failed += 1
      console.error("MISSING/MISMATCH " + label + " (vendor/" + entry.id + ")")
    } else {
      ok += 1
      console.log("ok " + label)
    }
    continue
  }

  if (matches && !force) {
    ok += 1
    console.log("ok " + label + " (already vendored)")
    continue
  }

  const tarball = path.join(cacheDir, entry.id + ".tgz")
  let bytes = null
  if (fs.existsSync(tarball)) {
    bytes = fs.readFileSync(tarball)
    if (sha256(bytes) !== entry.source.sha256) bytes = null
  }
  if (!bytes) {
    console.log("fetch " + label + " <- " + entry.source.url)
    bytes = await download(entry.source.url, tarball)
  }
  const actual = sha256(bytes)
  if (actual !== entry.source.sha256) fail("sha256 mismatch for " + label + ": expected " + entry.source.sha256 + ", got " + actual)

  const target = path.join(vendorDir, entry.id)
  extract(tarball, target)
  const provenance = {
    name: entry.name,
    version: entry.version,
    license: entry.license,
    source: entry.source,
    upstream: entry.upstream,
    vendoredAt: new Date().toISOString(),
    generator: "scripts/vendor.mjs",
  }
  fs.writeFileSync(localVendoredFile(entry.id), JSON.stringify(provenance, null, 1) + "\n")
  const size = fs.statSync(tarball).size
  changed += 1
  console.log("vendored " + label + " (" + fmt(size) + " tarball) -> vendor/" + entry.id)
}

if (verifyOnly) {
  console.log("\nvendor verify: " + ok + " ok, " + failed + " missing/mismatched")
  process.exit(failed === 0 ? 0 : 1)
}
console.log("\nvendor sync: " + ok + " unchanged, " + changed + " vendored")
