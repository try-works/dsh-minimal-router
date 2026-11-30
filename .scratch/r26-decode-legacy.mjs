import fs from "node:fs"
import {
  decodeRoutingPayload, decodeActivityPayload, decodeEnginePayload
} from "/Users/erik/DEV/dsh-local-router/packages/domain/src/evidence.ts"
const map = { routing: decodeRoutingPayload, activity: decodeActivityPayload, engine: decodeEnginePayload }
for (const tab of ["routing", "activity", "engine"]) {
  const raw = fs.readFileSync("/Users/erik/DEV/dsh-local-router/runs/26-evidence-pages-broken/evidence/legacy/" + tab + ".json", "utf8")
  const body = JSON.parse(raw)
  console.log("=== " + tab + " ===")
  console.log("evidence.policy = " + JSON.stringify(body.evidence.policy))
  try {
    map[tab](body)
    console.log(tab + ": DECODE OK")
  } catch (error) {
    console.log("name: " + (error?.name ?? typeof error))
    console.log(String(error?.message ?? error).split("\n").slice(0, 16).join("\n"))
  }
  console.log()
}
