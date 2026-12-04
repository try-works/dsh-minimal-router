import assert from "node:assert/strict"
import { Cause, Effect, Exit, Fiber } from "effect"
import { test } from "node:test"
import { Window } from "happy-dom"
import { mountEffectPage, mountRouter } from "./mount.ts"
import "@ui-sdk/web/select"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/popover"
import "@ui-sdk/web/segmented-control"
import "@ui-sdk/web/pagination"
import "@ui-sdk/web/meter"
import "@ui-sdk/web/progress"
import { ActivityPage, EnginePage, EvidenceStatus, ModelsPage, RoutingPage } from "../../ui/src/EvidencePages.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"
import {
  fixtureActivityPayload,
  fixtureEnginePayload,
  fixtureModelsPayload,
  fixtureRoutingPayload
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

// DEC-34-13: the Overview's sentence is the Roles page's four seats, read from
// the settings document the overview projection carries.
const settingsDoc = () => ({
  context: defaultContextSettings,
  roles: defaultRoleChain,
  rev: 3,
  catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"]
})
// Run 36 (DEC-36-01/09): the policy the client mounts with is scopeless - a
// role picks a model, not a local/remote target.
const overviewPayload = () => ({
  policy: { floorTps: 35, mainModel: null, advisoryModel: null, rev: 1 },
  headroom: { used: 0, atFloor: 3, engineMax: 8 },
  recent: [],
  staleAt: null,
  settings: settingsDoc(),
  engine: { kind: "omlx", label: "oMLX", endpoint: "http://127.0.0.1:8000" }
})

test("mounts the Overview and disposes it", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountRouter(container as unknown as HTMLElement, overviewPayload())
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.match(container.textContent ?? "", /Controller agent runs on/)
  assert.match(container.textContent ?? "", /Workers use the/)
  assert.match(container.textContent ?? "", /Assistants are/)
  assert.match(container.textContent ?? "", /An advisory agent is available running on/)
  // The chip is the kit Select's combobox, named by its hidden kit label.
  const combos = [...container.querySelectorAll("[role='combobox']")]
  const labelledBy = (element: { getAttribute(name: string): string | null }, name: string) => {
    const id = element.getAttribute("aria-labelledby")
    return id !== null && (container.querySelector("#" + id)?.textContent ?? "") === name
  }
  assert.equal(combos.length, 6, "the local engine and the five role controls are kit Select comboboxes")
  for (const name of ["Local engine", "Controller model", "Workers model", "Assistants", "Assistants model", "Advisor model"]) {
    assert.ok(combos.some((combobox) => labelledBy(combobox, name)), name + " is a kit Select combobox")
  }
  assert.equal(container.querySelectorAll("ui-select").length, 0, "the UI SDK select is gone")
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
test("mounts the role kit Select comboboxes and no UI SDK selects", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountRouter(container as unknown as HTMLElement, overviewPayload())
  await new Promise((resolve) => setTimeout(resolve, 20))
  const combos = [...container.querySelectorAll("[role='combobox']")]
  assert.equal(combos.length, 6)
  assert.equal(container.querySelectorAll("ui-select").length, 0, "no UI SDK select remains")
  const labelledBy = (element: { getAttribute(name: string): string | null }, name: string) => {
    const id = element.getAttribute("aria-labelledby")
    return id !== null && (container.querySelector("#" + id)?.textContent ?? "") === name
  }
  for (const label of ["Controller model", "Workers model", "Assistants", "Assistants model", "Advisor model"]) {
    assert.ok(combos.some((combobox) => labelledBy(combobox, label)), label + " is a kit Select combobox")
  }
  const controller = combos.find((combobox) => labelledBy(combobox, "Controller model"))
  assert.equal((controller?.textContent ?? "").trim(), defaultRoleChain.l1.model, "the chip renders the document's model")
  await mounted.dispose()
})

test("mounts the kit Select parts and the kit Meter", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountRouter(container as unknown as HTMLElement, overviewPayload())
  await new Promise((resolve) => setTimeout(resolve, 20))
  const combos = [...container.querySelectorAll("[role='combobox']")]
  const controller = combos.find((combobox) => {
    const id = combobox.getAttribute("aria-labelledby")
    return id !== null && (container.querySelector("#" + id)?.textContent ?? "") === "Controller model"
  })
  assert.ok(controller, "the hidden kit label names the trigger")
  assert.ok(container.querySelector(".router-chip-label"), "the kit Select label part renders")
  assert.ok(container.querySelector("[role='listbox']"), "the kit Select listbox renders")
  assert.ok(container.querySelectorAll("[role='option']").length >= 3, "the kit Select options render")
  assert.ok(container.querySelector("[role='meter']"), "the kit Meter renders the engine status")
  assert.equal(container.querySelector("meter"), null, "no native meter remains")
  await mounted.dispose()
})

test("mounts Engine page with the canonical non-interactive adapter chips", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    EnginePage,
    { payload: fixtureEnginePayload() },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  // Run 15 review + follow-up: the vendor segmented control did not match the
  // p-2-0 chip spec and overflowed at 390, so adapters are static chips now.
  const chips = container.querySelectorAll(".router-segment-chip")
  assert.ok(chips.length >= 2, "adapter chips render")
  assert.equal(container.querySelectorAll("ui-segmented-control").length, 0, "no inert vendor control")
  assert.ok(
    [...chips].some((chip) => chip.getAttribute("data-current") === "true"),
    "the current adapter is marked"
  )
  await mounted.dispose()
})

test("mounts Routing page with kit escape bars and a kit ceiling meter", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    RoutingPage,
    { payload: fixtureRoutingPayload() },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  // F-34-17 repair (P6): the escape bars and the ceiling gauge are the kit
  // Progress and Meter parts — the same kit vocabulary the board approves —
  // not hand-built native elements dressed by an inline style.
  assert.ok(
    container.querySelectorAll('[role="progressbar"]').length >= 2,
    "escape bars are kit progress parts"
  )
  assert.ok(container.querySelector('[role="meter"]'), "the ceiling gauge is a kit meter part")
  assert.equal(container.querySelector("progress"), null, "no native progress element remains")
  assert.equal(container.querySelector("meter"), null, "no native meter element remains")
  await mounted.dispose()
})

test("mounts Activity page with a nav landmark pagination", async () => {
  const container = win.document.createElement("div")
  win.document.body.append(container)
  const mounted = mountEffectPage(
    ActivityPage,
    { payload: fixtureActivityPayload() },
    container as unknown as HTMLElement
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.ok(container.querySelector("nav.router-pager"), "pagination has a nav landmark")
  await mounted.dispose()
})
