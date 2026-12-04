import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { Window } from "happy-dom"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { NumberField } from "@effect/ui-kit"
import { ActivityPage, ActivityPageMessage, EvidenceStatus, ModelsPage } from "./EvidencePages.ts"
import { SettingsPage, type SettingsDoc } from "./SettingsPages.ts"
import { fixtureActivityPayload, fixtureEmptyModelsPayload } from "./evidence.fixtures.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"
import { Overview } from "./Overview.ts"

/**
 * Run 34 P4 (F-34-12, F-34-13): one state grammar, shown inside the page frame,
 * on all seven pages. Each page has one test: the shared RouterState renders for
 * empty/loading/error (the shell routes every tab through EvidenceStatus), the
 * page itself declares no state style, and the state's tone/density are the
 * approved ones.
 *
 * A parent's HtmlScene shows only the slot content it passes, not the frame's
 * own view (the same constraint the P3 frame test records), so the page-level
 * states are mounted on TestHost and the frame + state are counted on the full
 * tree. Inline states and interactive pages stay on HtmlScene.
 */
const win = new Window()
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  customElements: win.customElements
})

type AssertTree = (root: any) => void

/**
 * F-34-13: the page file that renders a tab must not declare a state style of
 * its own. The one grammar lives in StateComponent.ts; a page only composes it.
 */
const assertNoPageStateStyles = (file: string): void => {
  const text = readFileSync(new URL("./" + file, import.meta.url), "utf8")
  for (const selector of [".router-empty", ".router-state {", ".router-state-box", ".router-skeleton", ".router-state-label", ".router-save-error", ".router-settings-alert"]) {
    assert.ok(!text.includes(selector), file + " must not define " + selector)
  }
}

const statusTree = (
  tab: "models" | "routing" | "activity" | "engine" | "overview" | "context" | "roles",
  state: "loading" | "empty" | "error",
  message: string,
  assertTree: AssertTree,
  extra: Record<string, unknown> = {}
): Promise<void> =>
  Effect.runPromise(
    Effect.scoped(Effect.gen(function*() {
      const root = yield* TestHost.mount(EvidenceStatus, { tab, state, message, ...extra } as any)
      yield* TestHost.settle
      assertTree(root)
    }).pipe(Effect.provide(TestHost.layer()))) as unknown as Effect.Effect<void, never, never>
  )

const expectSharedState = (root: any, tone: "neutral" | "progress" | "danger"): void => {
  // The state is rendered inside the one page frame, so the shell chrome and
  // the frame's slots never move when a page swaps into a state.
  assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1, "one page frame")
  assert.equal(root.all(Locator.attr("data-state-component", "")).length, 1, "one shared state component")
  assert.equal(root.all(Locator.attr("data-tone", tone)).length, 1, "tone " + tone)
  assert.equal(root.all(Locator.attr("data-density", "page")).length, 1, "page density")
  if (tone === "progress") {
    assert.equal(root.all(Locator.attr("data-state-skeleton", "")).length, 1, "loading skeleton")
    for (const width of ["100", "72", "44"]) {
      assert.equal(root.all(Locator.attr("data-width", width)).length, 1, "skeleton width " + width)
    }
  } else {
    assert.equal(root.all(Locator.attr("data-state-skeleton", "")).length, 0, "no skeleton outside loading")
  }
}

test("states · Overview: loading and error use the one component inside the frame; the inline failure is the one error role", async () => {
assertNoPageStateStyles("Overview.ts")
  await statusTree("overview", "loading", "", (root) => expectSharedState(root, "progress"), { variant: "railless" })
  await statusTree("overview", "error", "Cannot reach the router host.", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Overview evidence is unavailable/)
    assert.match(root.text(), /Cannot reach the router host\./)
    assert.match(root.text(), /Retry/)
    assert.match(root.text(), /Open Engine/)
  }, { variant: "railless" })
  // The Overview page's settings-unavailable failure is the same T5 13/18 role,
  // and it stays inside the frame (the page never grows a state of its own).
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(Overview, {
      initialPolicy: fixturePolicy,
      overview: { headroom: { used: 0, atFloor: 3, engineMax: 8 }, recent: [], staleAt: null, settings: null, engine: null },
      models: [],
      policyError: null
    })
    s.expect(Locator.text("The settings document is unavailable — refresh to reload it")).toExist()
    s.expect(Locator.attr("class", "router-field-error")).toExist()
    s.expect(Locator.attr("data-state-component", "")).toBeAbsent()
  })))
})

test("states · Models: loading/empty/error use the one component; a bare catalog is the inline state", async () => {
assertNoPageStateStyles("EvidencePages.ts")
  await statusTree("models", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("models", "empty", "Start a model in the backend, then Refresh.", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No models evidence yet/)
    assert.match(root.text(), /Start a model in the backend, then Refresh\./)
    assert.match(root.text(), /Open Engine/)
    assert.match(root.text(), /Refresh/)
  })
  await statusTree("models", "error", "Cannot reach the router host.", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Models evidence is unavailable/)
  })
  const empty = structuredClone(fixtureEmptyModelsPayload()) as any
  empty.view.remoteModels = []
  // The page mounts inside PageFrame's content slot, so the full tree needs
  // TestHost (a parent Scene does not expand a slotted child's tree).
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const root = yield* TestHost.mount(ModelsPage, { payload: empty })
    yield* TestHost.settle
    assert.match(root.text(), /No models reported/)
    assert.match(root.text(), /Start a model in the backend, then Refresh\./)
    assert.equal(root.all(Locator.attr("data-state-component", "")).length, 1)
    assert.equal(root.all(Locator.attr("data-density", "inline")).length, 1)
    assert.equal(root.all(Locator.attr("data-tone", "neutral")).length, 1)
  }).pipe(Effect.provide(TestHost.layer()))) as unknown as Effect.Effect<void, never, never>)
})

test("states · Routing: loading, empty and error are the one component, with the payload summary as the mono code", async () => {
assertNoPageStateStyles("EvidencePages.ts")
  await statusTree("routing", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("routing", "empty", "Enable Auto routing for this session, then send a message. Each decision is written to the ledger and kept across restarts.", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No routing evidence yet/)
    // The hint is a mono code line of the same component, not the retired
    // .router-empty-hint family.
    assert.match(root.text(), /policy r7 · 4 gates · ledger 0 rows/)
    assert.equal(root.all(Locator.attr("class", "router-state-code")).length, 1)
  }, { hint: "policy r7 · 4 gates · ledger 0 rows" })
  await statusTree("routing", "error", "Cannot reach the router host.", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Routing evidence is unavailable/)
  })
})

test("states · Activity: loading/empty/error use the one component; a filtered-out table is the inline state with Clear filter", async () => {
assertNoPageStateStyles("EvidencePages.ts")
  await statusTree("activity", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("activity", "empty", "Decisions appear here once routing records a request. History is persisted in the ledger file and survives restarts.", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No activity evidence yet/)
    assert.match(root.text(), /last 24 h · 0 rows · policy r7/)
  }, { hint: "last 24 h · 0 rows · policy r7" })
  await statusTree("activity", "error", "Cannot reach the router host.", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Activity evidence is unavailable/)
  })
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const root = yield* TestHost.mount(ActivityPage, { payload: fixtureActivityPayload() })
    yield* TestHost.settle
    root.send(ActivityPageMessage.PickedActivityDecision({ decision: "local" }))
    root.send(ActivityPageMessage.PickedActivityGate({ gate: "residency" }))
    yield* TestHost.settle
    assert.match(root.text(), /No rows match these filters/)
    assert.equal(root.all(Locator.attr("data-state-component", "")).length, 1)
    assert.equal(root.all(Locator.attr("data-density", "inline")).length, 1)
    assert.equal(root.all(Locator.attr("data-tone", "neutral")).length, 1)
    assert.match(root.text(), /Clear filter/)
    root.send(ActivityPageMessage.ClearedActivityFilters())
    yield* TestHost.settle
    assert.match(root.text(), /Refactor auth tests/)
    assert.equal(root.all(Locator.attr("data-density", "inline")).length, 0)
  }).pipe(Effect.provide(TestHost.layer()))) as unknown as Effect.Effect<void, never, never>)
})

test("states · Engine: the error is the one component with Retry only (no Open Engine on Engine)", async () => {
assertNoPageStateStyles("EvidencePages.ts")
  await statusTree("engine", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("engine", "empty", "Choose an adapter, then test the connection.", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No engine evidence yet/)
  })
  await statusTree("engine", "error", "Cannot reach the router host.", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Engine evidence is unavailable/)
    assert.match(root.text(), /Retry/)
    assert.doesNotMatch(root.text(), /Open Engine/)
  })
})

test("states · Context: settings loading/empty/error use the one component", async () => {
assertNoPageStateStyles("SettingsPages.ts")
  await statusTree("context", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("context", "empty", "", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No context settings yet/)
  })
  await statusTree("context", "error", "Could not load the settings document from the host", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Context settings are unavailable/)
    assert.match(root.text(), /Retry/)
  })
})

test("states · Roles: settings loading/empty/error use the one component", async () => {
assertNoPageStateStyles("SettingsPages.ts")
  await statusTree("roles", "loading", "", (root) => expectSharedState(root, "progress"))
  await statusTree("roles", "empty", "", (root) => {
    expectSharedState(root, "neutral")
    assert.match(root.text(), /No roles settings yet/)
  })
  await statusTree("roles", "error", "Could not load the settings document from the host", (root) => {
    expectSharedState(root, "danger")
    assert.match(root.text(), /Roles settings are unavailable/)
    assert.match(root.text(), /Retry/)
  })
})

test("F-34-12 · the settings field error is T5 13/18 danger, attached with aria-invalid + aria-describedby", async () => {
  const typed = (value: number) => ({ _tag: "Updated", value, reason: "input-change" } as const)
  const doc: SettingsDoc = { context: defaultContextSettings, roles: defaultRoleChain, rev: 3, catalogue: ["deepseek-flash", "deepseek-v4-pro", "flash-next"] }
  // A select row that names a missing value: the error element and the control
  // point at each other, and the control is marked invalid.
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "roles" })
    s.click(HtmlLocator.role("button", { name: /add fallback l2/ }))
    const trigger = Locator.attr("data-control", "roles.l2.fallbacks.1")
    s.expect(trigger).toHaveAttribute("aria-invalid", "true")
    s.expect(trigger).toHaveAttribute("aria-describedby", "router-field-error-roles-l2-fallbacks-1")
    s.expect(Locator.attr("id", "router-field-error-roles-l2-fallbacks-1")).toHaveText("choose a model")
    s.expect(Locator.attr("id", "router-field-error-roles-l2-fallbacks-1")).toHaveAttribute("class", "router-field-error")
  })))
  // A number row: the kit Field owns the wiring, and the rendered error is the
  // same role.
  await Effect.runPromise(Effect.scoped(Effect.gen(function*() {
    const s = yield* HtmlScene.make(SettingsPage, { doc, page: "context", windowTokens: 200000 })
    s.childEmit(NumberField, "context.prune.keepTail", typed(99999))
    const input = HtmlLocator.label("keep tail")
    s.expect(input).toHaveAttribute("aria-invalid", "true")
    s.expect(input).toHaveAttribute("aria-describedby", /.+/)
    s.expect(Locator.attr("data-field", "context.prune.keepTail")).toHaveText("head + tail exceed trim above")
    s.expect(Locator.attr("data-field", "context.prune.keepTail")).toHaveAttribute("class", "router-field-error")
    // The one page-level alert keeps the same role (text preserved).
    s.expect(Locator.attr("role", "alert")).toExist()
  })))
})
