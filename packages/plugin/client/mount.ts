import { Effect, Fiber, Layer } from "effect"
import { BrowserHost } from "@effect/ui/html"
import { Overview } from "../../ui/src/Overview.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"

export const mountRouter = (container: HTMLElement) => {
  const fiber = Effect.runFork(
    Layer.launch(
      BrowserHost.mount(Overview, { initialPolicy: fixturePolicy }, container, {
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
