import { Effect, Fiber, Layer } from "effect"
import * as Socket from "effect/socket/Socket"
import { BrowserHost } from "@effect/ui/html"
import { DevTools } from "@effect/ui-devtools"
import { Overview } from "../../ui/src/Overview.ts"
import { type MainModel, type Policy } from "../../domain/src/policy.ts"

/**
 * DevTools are opt-in per browser so ordinary captures stay clean. The DSH
 * shell rewrites its URL (dropping query strings), so the durable switch is
 * localStorage: `localStorage.routerDevtools = "1"`, then reload. A query flag
 * still works for a direct page load, and a global works for tests.
 */
const devToolsEnabled = (): boolean => {
  try {
    const scope = globalThis as {
      __ROUTER_DEVTOOLS__?: unknown
      location?: { search?: unknown }
      localStorage?: { getItem?: (key: string) => string | null }
    }
    if (scope.__ROUTER_DEVTOOLS__ === true) return true
    if (scope.localStorage?.getItem?.("routerDevtools") === "1") return true
    const search = scope.location?.search
    return typeof search === "string" && /(?:^|[?&])devtools=1(?:&|$)/.test(search)
  } catch {
    return false
  }
}

/** The DevTools overlay and MCP feed need a document; tests may not have one. */
const hostLayer = (component: unknown, props: unknown, container: HTMLElement): Layer.Layer<never> => {
  const host = BrowserHost.mount(component as never, props as never, container, { head: false })
  if (!devToolsEnabled() || typeof document === "undefined") return host as Layer.Layer<never>
  // The log sink streams over a socket and needs a WebSocketConstructor, which
  // nothing provides at app scope; without it the sink retries forever and the
  // server never sees an entry.
  const devTools = DevTools.layer({
    position: "BottomRight",
    server: "http://127.0.0.1:4774"
  }).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal))
  return host.pipe(Layer.provide(devTools)) as Layer.Layer<never>
}

/** Mount one Effect UI page into a container and own its lifetime. */
export const mountEffectPage = (component: unknown, props: unknown, container: HTMLElement) => {
  const fiber = Effect.runFork(Layer.launch(hostLayer(component, props, container)))
  return {
    fiber,
    dispose: async () => {
      await Effect.runPromise(Fiber.interrupt(fiber as never))
      container.replaceChildren()
    }
  }
}

// A model-agnostic loading placeholder: the client bundle must not name a
// provider or model (DEC-23-01). The Overview renders "no model selected" for a
// null mainModel until the real policy arrives from the host.
const noModelPolicy: Policy = {
  subagentScope: "localAndRemote",
  mainScope: "remoteOnly",
  floorTps: 50,
  mainModel: null,
  advisoryModel: null,
  rev: 1
}

export const mountRouter = (
  container: HTMLElement,
  overview: unknown = null,
  extras: { models?: MainModel[]; policyError?: string | null; buildMismatch?: boolean } = {}
) =>
  mountEffectPage(
    Overview,
    {
      initialPolicy: (overview as Record<string, unknown> | null)?.policy ?? noModelPolicy,
      overview: overview ?? null,
      models: extras.models ?? [],
      policyError: extras.policyError ?? null,
      buildMismatch: extras.buildMismatch === true
    },
    container
  )
