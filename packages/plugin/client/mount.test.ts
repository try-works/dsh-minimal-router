import assert from "node:assert/strict"
import { Cause, Effect, Exit, Fiber } from "effect"
import { test } from "node:test"
import { Window } from "happy-dom"
import { mountEffectPage, mountRouter } from "./mount.ts"
import { EnginePage, EvidenceStatus, ModelsPage } from "../../ui/src/EvidencePages.ts"
import {
  fixtureEnginePayload,
  fixtureModelsPayload
} from "../../ui/src/evidence.fixtures.ts"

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
  assert.ok(container.querySelector("ui-select[aria-label='Subagent scope']"), "scope editor is a ui-select")
  assert.equal(container.querySelector("button[aria-label='Edit subagentScope']"), null)
  await mounted.dispose()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(container.childElementCount, 0)
  const exit = await Effect.runPromise(Fiber.await(mounted.fiber as never))
  assert.equal(Exit.isFailure(exit), true)
  if (Exit.isFailure(exit)) assert.equal(Cause.hasInterrupts(exit.cause), true)
})

test("mounts the approved Models page with local and remote rows", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    ModelsPage,
    { payload: fixtureModelsPayload() },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.match(container.textContent ?? "", /Llama 3\.3 70B/)
  assert.match(container.textContent ?? "", /deepseek-v4-pro/)
  assert.match(container.textContent ?? "", /3 of 5/)
  await mounted.dispose()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(container.childElementCount, 0)
})

test("mounts the approved Engine page with a masked key input", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    EnginePage,
    { payload: fixtureEnginePayload() },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.match(container.textContent ?? "", /oMLX/)
  const password = container.querySelector('input[type="password"]')
  assert.ok(password)
  await mounted.dispose()
})

test("mounts the shared evidence loading state", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    EvidenceStatus,
    { tab: "activity", state: "loading", message: "" },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.match(container.textContent ?? "", /Reading activity evidence/)
  await mounted.dispose()
})
test("mounts three UI SDK selects and no custom option lists", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountRouter(container as unknown as HTMLElement, null, { models: ["deepseek-flash", "qwen"] })
  await new Promise((resolve) => setTimeout(resolve, 20))
  const selects = container.querySelectorAll("ui-select")
  assert.equal(selects.length, 3)
  for (const label of ["Subagent scope", "Main scope", "Main model"]) {
    assert.ok(container.querySelector(`ui-select[aria-label='${label}']`), label + " is a ui-select")
    assert.ok(container.querySelector(`ui-select[aria-label='${label}'] button[aria-label='${label}']`), label + " has a native button trigger")
  }
  assert.equal(container.querySelectorAll("button[aria-label^='Set ']").length, 0, "no custom option buttons")
  const mainModel = container.querySelector("ui-select[aria-label='Main model']")
  assert.ok((mainModel?.textContent ?? "").trim().length > 0, "main model select renders the current policy value")
  await mounted.dispose()
})
