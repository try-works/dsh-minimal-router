import { Effect, Fiber, Layer } from "effect"
import { BrowserHost } from "@effect/ui/html"
import { Overview } from "../../ui/src/Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

/** Mount one Effect UI page into a container and own its lifetime. */
export const mountEffectPage = (component: unknown, props: unknown, container: HTMLElement) => {
  const fiber = Effect.runFork(
    Layer.launch(
      BrowserHost.mount(component as never, props as never, container, {
        head: false
      })
    )
  )
  return {
    fiber,
    dispose: async () => {
      await Effect.runPromise(Fiber.interrupt(fiber as never))
      container.replaceChildren()
    }
  }
}

export const mountRouter = (
  container: HTMLElement,
  overview: unknown = null,
  extras: { models?: string[]; policyError?: string | null } = {}
) =>
  mountEffectPage(
    Overview,
    {
      initialPolicy: (overview as Record<string, unknown> | null)?.policy ?? fixturePolicy,
      overview: overview ?? null,
      models: extras.models ?? [],
      policyError: extras.policyError ?? null
    },
    container
  )
