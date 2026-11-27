import assert from "node:assert/strict"
import { Cause, Effect, Exit, Fiber } from "effect"
import { test } from "node:test"
import { Window } from "happy-dom"
import { mountRouter } from "./mount.ts"

const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

test("mounts the Overview and disposes it", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountRouter(container as unknown as HTMLElement)
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.match(container.textContent ?? "", /Subagents can use/)
  assert.ok(container.querySelector("ui-select"))
  await mounted.dispose()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(container.childElementCount, 0)
  const exit = await Effect.runPromise(Fiber.await(mounted.fiber as never))
  assert.equal(Exit.isFailure(exit), true)
  if (Exit.isFailure(exit)) assert.equal(Cause.hasInterrupts(exit.cause), true)
})
