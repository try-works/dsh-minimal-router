import fs from "node:fs"
import {
  decodeModelsPayload, decodeRoutingPayload, decodeActivityPayload, decodeEnginePayload
} from "/Users/erik/DEV/dsh-local-router/packages/domain/src/evidence.ts"
const map = { models: decodeModelsPayload, routing: decodeRoutingPayload, activity: decodeActivityPayload, engine: decodeEnginePayload }
for (const tab of ["models", "routing", "activity", "engine"]) {
  const body = JSON.parse(fs.readFileSync("/tmp/r26-bodies/" + tab + ".json", "utf8"))
  try {
    const d = map[tab](body)
    console.log(tab + ": DECODE OK")
    if (tab === "models") console.log("  remoteModels=" + JSON.stringify(d.view.remoteModels) + " selectedModel=" + JSON.stringify(d.view.selectedModel))
    if (tab === "routing") console.log("  view.policy=" + JSON.stringify(d.view.policy) + " evidence.policy.mainModel=" + JSON.stringify(d.evidence.policy.mainModel))
  } catch (error) {
    console.log(tab + ": DECODE FAILED name=" + (error?.name ?? typeof error))
    console.log(String(error?.message ?? error).split("\n").slice(0, 30).join("\n"))
  }
}
