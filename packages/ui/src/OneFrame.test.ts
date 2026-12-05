import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { Effect } from "effect"
import { Window } from "happy-dom"
import { HtmlLocator } from "@effect/ui/html/testing"
import { Locator, TestHost } from "@effect/ui/testing"
import { Overview } from "./Overview.ts"
import { ActivityPage, EnginePage, ModelsPage, RoutingPage } from "./EvidencePages.ts"
import { SettingsPage } from "./SettingsPages.ts"
import { PageFrameCss } from "./PageFrame.ts"
import { fixtureActivityPayload, fixtureEnginePayload, fixtureModelsPayload, fixtureRoutingPayload } from "./evidence.fixtures.ts"
import { fixturePolicy } from "../../domain/src/policy.ts"
import { defaultContextSettings } from "../../domain/src/context-settings.ts"
import { defaultRoleChain } from "../../domain/src/roles.ts"

/**
 * Run 34 P3 (F-34-09, F-34-20, F-34-21, F-34-22) — one frame for seven tabs.
 *
 * Approved source: Paper p-1A-0 board 13RT-0 "S · Page skeleton — one frame for
 * seven tabs" and the seven page artboards on p-1B-0. The skeleton states the
 * contract this file pins:
 *   - two slots, body and footer, one frame, 1180 max-width, 32/20 gutter,
 *     one gap of 28 (20 below 760) — F-34-20;
 *   - Context and Roles mount inside it, and the Save/Reset cluster IS the
 *     frame's footer slot (their own host and hand-rolled footer are deleted) —
 *     F-34-09;
 *   - the footer slot is an action cluster only: no page status, hint or
 *     saved/rev line (DEC-34-03);
 *   - the shell column owns the fold (flex: 1; min-height: 0), so no page
 *     subtracts the tab-bar height — F-34-21;
 *   - no page draws a header block: the tab names the page and the body starts
 *     with its first content unit (DEC-34-07) — F-34-22.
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

const srcDir = dirname(fileURLToPath(import.meta.url))
const read = (rel: string): string => readFileSync(join(srcDir, rel), "utf8")
const PAGE_SOURCES: Readonly<Record<string, string>> = {
  "Overview.ts": read("Overview.ts"),
  "EvidencePages.ts": read("EvidencePages.ts"),
  "SettingsPages.ts": read("SettingsPages.ts"),
  "PageFrame.ts": read("PageFrame.ts"),
  "RouterPage.ts": read("../../plugin/client/RouterPage.ts"),
  "ShellCss.ts": read("../../plugin/client/ShellCss.ts")
}

// The mount scope owns the rendered tree, so every assertion runs inside it:
// closing the scope tears the nodes down (root.all would be empty afterwards).
const inHost = (body: (host: typeof TestHost) => Effect.Effect<void, any, any>): Promise<void> =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function*() {
        yield* body(TestHost)
      }).pipe(Effect.provide(TestHost.layer()))
    ) as unknown as Effect.Effect<void, never, never>
  ) as Promise<void>

type AnyNode = {
  readonly _tag: string
  readonly tag?: string
  readonly attrs?: Record<string, string>
  readonly children?: ReadonlyArray<AnyNode>
}
const firstElement = (node: AnyNode | undefined): AnyNode | undefined =>
  node?.children?.find((child) => child._tag === "Element" && child.tag !== "style")

const doc = { context: defaultContextSettings, roles: defaultRoleChain, rev: 1 }

const PAGES: ReadonlyArray<readonly [string, unknown, unknown, string]> = [
  ["overview", Overview, { initialPolicy: fixturePolicy, overview: null, models: [], policyError: null }, "router-overview"],
  ["models", ModelsPage, { payload: fixtureModelsPayload() }, "page-body"],
  ["routing", RoutingPage, { payload: fixtureRoutingPayload() }, "router-card router-panel"],
  ["activity", ActivityPage, { payload: fixtureActivityPayload() }, "router-filters"],
  ["engine", EnginePage, { payload: fixtureEnginePayload() }, "router-engine-grid"],
  ["context", SettingsPage, { doc, page: "context", windowTokens: 200000 }, "router-settings"],
  ["roles", SettingsPage, { doc, page: "roles" }, "router-settings"]
]

/* ── F-34-20 · one gap, owned by the frame ───────────────────────────────── */

test("P3 · the frame owns one inter-child gap (28, 20 below 760) for every tab", () => {
  const collapsed = PageFrameCss.replace(/\s+/g, " ")
  assert.match(collapsed, /\.page-frame \{[^}]*gap: var\(--spacing-7\)/, "the frame declares the one gap: the 28px scale step")
  // P8 (ui-review blocker 1): the narrow frame rule carries the frame's own
  // attribute so it outranks the panel recipe's edge (see PageFrame.test.ts).
  assert.match(collapsed, /@media \(max-width: 760px\)[\s\S]*\.page-frame(?:\[data-page-frame\])? \{[^}]*gap: var\(--spacing-5\)/, "the gap collapses to the 20px scale step below 760")
  // The settings pages must not bring their own gap or their own host: both
  // were the measured F-34-20 break. They are frame children now.
  assert.ok(!PAGE_SOURCES["SettingsPages.ts"].includes("router-settings-host"), "the settings host is deleted")
  assert.ok(!PAGE_SOURCES["RouterPage.ts"].includes("router-settings-host"), "the shell no longer hosts the settings pages")
  assert.match(
    PAGE_SOURCES["SettingsPages.ts"],
    /className\(\)?.*router-settings|"router-settings"/,
    "the settings page keeps one named root inside the frame"
  )
})

/* ── F-34-09 · Context and Roles mount inside the frame ──────────────────── */

test("P3 · the frame carries a body slot and a footer slot, and the footer is actions-only", () => {
  assert.ok(PageFrameCss.includes(".page-frame-footer"), "the frame owns the footer rule")
  const footer = /\.page-frame-footer \{([^}]*)\}/.exec(PageFrameCss.replace(/\s+/g, " "))
  assert.ok(footer !== null, "the frame footer rule exists")
  assert.ok(!footer[0].includes("justify-content: space-between"), "the footer is not a two-label status bar")
  assert.match(PageFrameCss, /\.page-frame-footer-actions[^}]*justify-content: end/, "the footer actions sit at the end")
  assert.ok(!PageFrameCss.includes("page-frame-footer-text"), "the frame footer carries no status text role")
})

test("P3 · the Context and Roles pages mount inside the frame and the footer holds Reset + Save", async () => {
  for (const [page, expectedBlocks] of [["context", 3], ["roles", 4]] as const) {
    await inHost((host) =>
      Effect.gen(function*() {
        const root = yield* host.mount(SettingsPage, { doc, page, windowTokens: 200000 } as never)
        yield* host.settle
        assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1, page + ": exactly one page frame")
        const frame = root.get(Locator.attr("data-page-frame", "")) as unknown as AnyNode
        const frameChild = firstElement(frame)
        assert.equal(frameChild?.attrs?.class, "router-settings", page + ": the settings root is the frame body child")
        // The settings root is display: contents, so its blocks are the frame's
        // flex items and the frame gap spaces them (F-34-20). Run 34 P5 (F-34-15)
        // moved that declaration out of an inline style into the page sheet.
        assert.match(readFileSync(new URL("./SettingsPages.ts", import.meta.url), "utf8"), /\.router-settings \{[^}]*display: contents/, page + ": the settings root adds no box, so the frame gap spaces the blocks")
        assert.ok(root.all(Locator.attr("data-settings-block", "")).length >= expectedBlocks, page + ": the settings body renders its blocks inside the frame")
        // The first content unit is a block, not a header.
        assert.equal(firstElement(frameChild)?.attrs?.["data-settings-block"], "", page + ": the first unit is a settings block")
        const footer = root.get(Locator.attr("data-frame-footer", "")) as unknown as AnyNode
        assert.equal(root.all(Locator.inside(Locator.attr("data-frame-footer", ""), HtmlLocator.role("button", { name: /^Reset$/ }))).length, 1, page + ": Reset is the frame footer's action")
        assert.equal(root.all(Locator.inside(Locator.attr("data-frame-footer", ""), HtmlLocator.role("button", { name: /Save changes/ }))).length, 1, page + ": Save is the frame footer's action")
        // And nowhere else on the page is a second footer.
        assert.equal(root.all(Locator.attr("data-frame-footer", "")).length, 1, page + ": one footer for the page")
        // The footer is actions-only: no saved/rev/hint line.
        const footerText = Locator.textOf(footer as never)
        assert.ok(!/saved|unsaved|no changes|rev |snapshot/i.test(footerText), page + ": the footer carries no status line (" + footerText.trim() + ")")
      })
    )
  }
})

/* ── F-34-21 · the shell column owns the fold ────────────────────────────── */

test("P3 · no page subtracts the tab-bar height; the fold is the shell's flex column", () => {
  for (const [name, text] of Object.entries(PAGE_SOURCES)) {
    assert.ok(!/calc\(\s*100(vh|dvh)\s*-\s*\d+px\s*\)/.test(text), name + " must not subtract a literal from the viewport")
    assert.ok(!/min-height:\s*calc\(100vh/.test(text), name + " must not pin the fold with a hardcoded tab-bar height")

  }
  const frame = /\.page-frame \{([^}]*)\}/.exec(PageFrameCss.replace(/\s+/g, " "))
  assert.ok(frame !== null, "the frame rule exists")
  // The card hugs its content (Owner, 2026-12-04): the shell column owns the fold,
  // the frame never grows into it.
  assert.match(frame[0], /flex: 0 0 auto/, "the frame hugs its content instead of growing to the fold")
  assert.ok(!/flex: 1 0 auto/.test(frame[0]), "the frame must not grow into the shell's content column")
  assert.match(frame[0], /min-height: 0/, "the frame's min-height is 0, not a viewport subtraction")
  // The shell declares the measured header token (DEC-34-05: 59 at 1440, 115 at
  // 390) and the content column that owns the fold.
  const shell = PAGE_SOURCES["ShellCss.ts"]
  assert.match(shell, /\[data-router-shell\] \{[^}]*display: flex;[^}]*flex-direction: column/, "the shell is the flex column")
  assert.match(shell, /\[data-router-shell\] \{[^}]*flex: 1 1 auto/, "the shell fills the host column instead of asking for 100vh")
  assert.ok(!shell.includes("minHeight: \"100vh\""), "the shell root does not ask for 100vh (it overflows the host column)")
  // The bar's height is the measured token: no 44px/77px literal in the rule.
  const tabbar = /\.router-shell-tabbar, \[data-router-shell\] ui-tabs-list \{([^}]*)\}/.exec(shell.replace(/\s+/g, " "))
  assert.ok(tabbar !== null, "the shell declares the tab bar rule")
  assert.match(tabbar[1], /min-height: var\(--shell-header\)/, "the tab bar's height is the measured shell-header token")
  assert.ok(!/(^|;)\s*height:\s*\d+px/.test(tabbar[1]), "the tab bar carries no literal px height")
  assert.ok(!/min-height:\s*\d+px/.test(tabbar[1]), "the tab bar carries no literal px min-height")
  assert.match(shell, /\[data-router-content\][^{]*\{[^}]*flex: 1 1 auto/, "the content column takes the fold")
  assert.match(shell, /\[data-router-content\][^{]*\{[^}]*min-height: 0/, "the content column has min-height 0")
  assert.match(shell, /\[data-router-content\][^{]*\{[^}]*overflow-y: auto/, "the content column is the page's scroll container")
  assert.match(shell, /--shell-header: 115px/, "the 390 measured header figure is declared by the shell")
})

test("P3 · the shell header height is a measured token, not a literal in page CSS", () => {
  const tokens = read("tokens.ts")
  assert.match(tokens, /--shell-header: 59px/, "tokens.ts declares the measured 1440 shell header (DEC-34-05)")
  const shell = PAGE_SOURCES["ShellCss.ts"]
  assert.match(shell, /height: var\(--shell-header\)/, "the shell header's height is the token")
  assert.ok(!/height: 44px/.test(shell), "the shell header no longer carries the 44px literal")
  assert.ok(!/min-height: 44px/.test(shell), "the narrow shell header no longer carries the 44px literal")
})

/* ── F-34-22 · no page header, the body starts with its first unit ───────── */

test("P3 · no page draws a title, description or status opener", () => {
  const forbidden = ["router-freshness", "page-title", "page-lead", "page-header", "router-page-title", "router-page-description"]
  for (const [name, text] of Object.entries(PAGE_SOURCES)) {
    for (const marker of forbidden) {
      assert.ok(!text.includes(marker), name + " must not render a page opener (" + marker + ")")
    }
  }
})

test("P3 · every page's frame body starts with its first content unit", async () => {
  for (const [page, component, props, unit] of PAGES) {
    await inHost((host) =>
      Effect.gen(function*() {
        const root = yield* host.mount(component as never, props as never)
        yield* host.settle
        assert.equal(root.all(Locator.attr("data-page-frame", "")).length, 1, page + ": exactly one frame")
        const frame = root.get(Locator.attr("data-page-frame", "")) as unknown as AnyNode
        const first = firstElement(frame)
        assert.equal(first?.attrs?.class, unit, page + ": the frame's first element child is the page's first content unit")
        if (page === "models") {
          // The board's first unit (17Q9-0): the note banner heads the body.
          assert.equal(firstElement(first)?.attrs?.class, "router-notice router-panel", "models: the body opens on the note banner")
        }
        if (page === "overview") {
          const overview = firstElement(first)
          assert.equal(overview?.attrs?.class, "router-statements", "Overview starts on the sentence, not a status line")
          assert.equal(root.all(Locator.text("LIVE")).length, 0, "the LIVE badge is gone (DEC-34-04 / DEC-34-07)")
          assert.equal(root.all(Locator.text("STALE · showing last known")).length, 0, "the STALE badge is gone")
        }
      })
    )
  }
})

/* ── the frame footer is one definition, in the frame ─────────────────────── */

test("P3 · the evidence pages declare no footer of their own", () => {
  assert.ok(!PAGE_SOURCES["EvidencePages.ts"].includes("read-only · seven tabs"), "the evidence footer status is retired")
  assert.ok(!PAGE_SOURCES["Overview.ts"].includes("read-only · seven tabs"), "the Overview footer status is retired")
  assert.ok(!PAGE_SOURCES["RouterPage.ts"].includes("read-only · seven tabs"), "the shell no longer maps page footers")
  assert.ok(!PAGE_SOURCES["RouterPage.ts"].includes("frameFor"), "frameFor's parallel footer map is deleted")
})