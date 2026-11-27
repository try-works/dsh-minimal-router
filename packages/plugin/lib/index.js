// @dsh-local-router/plugin — DSH host cordis plugin entry.
//
// Registers the policy API, ledger and router_route tools, and a DSH
// agent/pre-step observer that writes one routing-decision ledger row per step.
//
// Pre-step limitation (verified against the DSH 0.2.2-rc.5 bundle): the loop
// captures modelSelection and resolves the step's tools/context before it
// dispatches agent/pre-step; PreStepDecision can only reject or replace
// messages, and agent/request throws on a provider/model/effort change. The
// hook therefore records the decision but cannot select the current step's
// model. See packages/plugin/lib/routing.js and the run report.
//
// The client slot bundle (client/index.js) is a separate web module and stays
// intact.

import { createRouterRuntime, createToolDefinitions, initialPolicy } from "./host.js"
import { createPreStepHandler, createRoutingController } from "./routing.js"
import { createOmlxTelemetry, DEFAULT_OMLX_BASE_URL } from "./telemetry.js"

export const name = "router"
export const inject = ["tools"]

export function apply(ctx, config = {}) {
  const runtime = createRouterRuntime(config.policy ?? initialPolicy())
  const telemetry =
    config.telemetry ??
    createOmlxTelemetry({
      baseUrl:
        config.oMLXBaseUrl ??
        process.env.DSH_ROUTER_OMLX_URL ??
        process.env.OMLX_BASE_URL ??
        DEFAULT_OMLX_BASE_URL,
      apiKey: config.oMLXApiKey ?? process.env.DSH_ROUTER_OMLX_API_KEY ?? process.env.OMLX_API_KEY,
      timeoutMs: config.timeoutMs,
      retries: config.retries
    })
  const routing = createRoutingController({
    runtime,
    readTelemetry: telemetry,
    fallbackPolicy: runtime.get(),
    now: config.now,
    newId: config.newId,
    logger: ctx.logger
  })
  const definitions = createToolDefinitions(runtime, { routing })

  ctx.tools.register(definitions.router_policy)
  ctx.tools.register(definitions.router_ledger)
  ctx.tools.register(definitions.router_route)
  ctx.on("agent/pre-step", createPreStepHandler({ routing, logger: ctx.logger }))
}
