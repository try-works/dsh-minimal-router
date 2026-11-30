import fs from "node:fs"
import { decodeLedgerRow } from "/Users/erik/DEV/dsh-local-router/packages/domain/src/ledger.ts"
const text = fs.readFileSync(process.argv[2], "utf8")
const lines = text.split("\n").filter((l) => l.trim().length > 0)
console.log("rows: " + lines.length)
let bad = 0
for (let i = 0; i < lines.length; i += 1) {
  let row
  try { row = JSON.parse(lines[i]) } catch (e) { console.log("line " + (i+1) + " not json"); bad += 1; continue }
  try { decodeLedgerRow(row) } catch (error) {
    bad += 1
    if (bad <= 6) {
      console.log("line " + (i + 1) + " id=" + row.id + " FAILED")
      console.log(String(error?.message ?? error).split("\n").slice(0, 12).join("\n"))
    }
  }
}
console.log("bad rows: " + bad)
const keys = new Map()
for (const line of lines) { try { const r = JSON.parse(line); for (const k of Object.keys(r)) keys.set(k, (keys.get(k) ?? 0) + 1) } catch {} }
console.log("keys: " + JSON.stringify([...keys.entries()].sort()))
