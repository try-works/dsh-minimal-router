// @dsh-local-router/plugin — DSH host cordis plugin entry.
//
// Registers the policy API and ledger as first-party host tools on ctx.tools,
// reaching the plain-JS runtime in ./host.js (a faithful port of the Effect
// host/policy-api.ts and host/ledger-store.ts implementations). The client
// slot bundle (client/index.js) is a separate web module and stays intact.

import { createRouterRuntime, createToolDefinitions } from "./host.js"

export const name = "router"
export const inject = ["tools"]

export function apply(ctx) {
  const runtime = createRouterRuntime()
  const definitions = createToolDefinitions(runtime)
  ctx.tools.register(definitions.router_policy)
  ctx.tools.register(definitions.router_ledger)
}
