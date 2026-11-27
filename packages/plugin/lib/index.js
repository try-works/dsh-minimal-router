// @dsh-local-router/plugin — DSH host cordis plugin entry.
//
// Registers the policy API, ledger and router_route tools, and applies routing
// decisions to DSH model selection using only existing DSH APIs:
//
//   agent/status(running)   -> select a turn-level route before turn/start
//   session/event(turn/start)-> resolve ctx.agents.get(session.id), persist turn
//   agent/inbox/claimed      -> select before pre-step reads modelSelection
//   agent/pre-step           -> write one row; deferred fallback for next step
//
// session/event turn/start itself cannot append model/selection: the Session
// append is still publishing, and a selection append would be reentrant. This
// exact limitation is recorded in packages/plugin/lib/route-application.js.
// The client slot bundle (client/index.js) is a separate web module and stays
// intact.

import { createRouterRuntime, createToolDefinitions, initialPolicy } from "./host.js"
import { createRoutingController } from "./routing.js"
import { createRouteApplication, createRouteMapper } from "./route-application.js"
import { createLocalBackend } from "./backend.js"
import { DEFAULT_OMLX_BASE_URL } from "./telemetry.js"

export const name = "router"
export const inject = ["tools", "agents"]

export function apply(ctx, config = {}) {
  const runtime = createRouterRuntime(config.policy ?? initialPolicy())
  const localProvider =
    config.localProvider ?? process.env.DSH_ROUTER_LOCAL_PROVIDER ?? "omlx"
  const backend =
    config.backend ??
    config.telemetry ??
    createLocalBackend({
      kind: config.backendKind ?? "omlx",
      baseUrl:
        config.oMLXBaseUrl ??
        process.env.DSH_ROUTER_OMLX_URL ??
        process.env.OMLX_BASE_URL ??
        DEFAULT_OMLX_BASE_URL,
      apiKey: config.oMLXApiKey ?? process.env.DSH_ROUTER_OMLX_API_KEY ?? process.env.OMLX_API_KEY,
      timeoutMs: config.timeoutMs,
      retries: config.retries
    })
  const readTelemetry = typeof backend.read === "function" ? backend.read : backend
  const mapper = createRouteMapper({
    localProvider,
    remoteProvider: config.remoteProvider,
    remoteModel: config.remoteModel,
    remoteReasoningEffort: config.remoteReasoningEffort
  })
  const application = createRouteApplication({
    runtime,
    readPolicy: runtime.get,
    readTelemetry,
    fallbackPolicy: initialPolicy(),
    mapper,
    resolveAgent: (sessionId) => ctx.agents.get(sessionId),
    now: config.now,
    newId: config.newId,
    logger: ctx.logger,
    cacheMaxAgeMs: config.cacheMaxAgeMs
  })
  if (config.telemetrySnapshot !== undefined) {
    application.primeTelemetry(config.telemetrySnapshot)
  }
  void application.refreshTelemetry()

  if (config.poll !== false) {
    const interval = setInterval(
      () => void application.refreshTelemetry(),
      typeof config.pollIntervalMs === "number" ? config.pollIntervalMs : 2000
    )
    interval.unref?.()
    if (typeof ctx.effect === "function") {
      ctx.effect(() => () => clearInterval(interval), "router.telemetryPoll()")
    }
  }

  const routing = createRoutingController({
    runtime,
    readTelemetry,
    fallbackPolicy: initialPolicy(),
    now: config.now,
    newId: config.newId,
    logger: ctx.logger
  })
  const definitions = createToolDefinitions(runtime, { routing })

  ctx.tools.register(definitions.router_policy)
  ctx.tools.register(definitions.router_ledger)
  ctx.tools.register(definitions.router_route)
  ctx.on("agent/status", application.handleStatus)
  ctx.on("session/event", application.handleTurnStart)
  ctx.on("session/disposed", application.handleSessionDisposed)
  ctx.on("agent/inbox/claimed", application.handleClaimed)
  ctx.on("agent/pre-step", application.handlePreStep)
  return application
}
