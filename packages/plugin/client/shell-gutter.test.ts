import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/**
 * Run 34 P3 (F-34-09, F-34-21): the Context/Roles pages are main-page tabs and
 * mount inside PageFrame like the other five. The shell is the flex column that
 * owns the fold and carries the measured shell-header token; it no longer hosts
 * the settings pages in a second frame (the .router-settings-host is deleted).
 *
 * Run 25 kept these tabs in the same 1180 centred column with a 32/20 gutter;
 * P3 moves that ownership into the page frame itself.
 */
const source = readFileSync(new URL("./RouterPage.ts", import.meta.url), "utf8")
// P5 moved the shell stylesheet into its own module so it is injected once and
// can be read by the hygiene tests without pulling React into the process.
const shell = readFileSync(new URL("./ShellCss.ts", import.meta.url), "utf8")
const entry = readFileSync(new URL("./index.ts", import.meta.url), "utf8")
const preview = readFileSync(new URL("./preview.ts", import.meta.url), "utf8")
const settings = readFileSync(new URL("../../ui/src/SettingsPages.ts", import.meta.url), "utf8")

test("the shell no longer hosts the settings pages in a second frame", () => {
  assert.ok(!source.includes("router-settings-host"), "the deleted settings host must not come back")
  assert.ok(!settings.includes("router-settings-host"), "the page owns no host either")
  assert.match(source, /mount\(content, SettingsPage/, "the settings page mounts straight into the tab wrapper")
})

test("the shell is the flex column that owns the fold", () => {
  assert.match(shell, /\[data-router-shell\] \{[^}]*display: flex/, "the shell is a flex container")
  assert.match(shell, /\[data-router-shell\] \{[^}]*flex-direction: column/, "the shell is a column")
  assert.match(shell, /\[data-router-content\][^{]*\{[^}]*flex: 1 1 auto/, "the content column takes the remaining height")
  assert.match(shell, /\[data-router-content\][^{]*\{[^}]*min-height: 0/, "the content column can shrink to the fold")
  assert.match(shell, /\[data-router-tab\][^{]*\{[^}]*min-height: 0/, "a mounted tab is a flex column with min-height 0")
  assert.match(shell, /height: var\(--shell-header\)/, "the tab bar's height is the measured token")
  assert.match(shell, /--shell-header: 115px/, "the measured 390 header figure is declared")
})

test("the dead editor events and the unused select import are gone", () => {
  // Run 34 P2 moved the Overview editor to the kit Popover, which owns Escape,
  // outside press and focus return: the shell's document close-editor dispatch
  // and its editor-closed listener have no producer/consumer left.
  assert.ok(!source.includes('"router:close-editor"'), "the shell must not dispatch router:close-editor")
  assert.ok(!source.includes('"router:editor-closed"'), "the shell must not listen for router:editor-closed")
  // The refresh decision still reads the open-editor announcement: that channel
  // is live, so it must stay.
  assert.match(source, /"router:editor-state"/, "router:editor-state is still the live refresh channel")
  assert.ok(!entry.includes("@ui-sdk/web/select"), "the client entry must not import the retired ui-select")
  assert.ok(!preview.includes("@ui-sdk/web/select"), "the preview entry must not import the retired ui-select")
})

// The 390 leg: a native select sizes to its widest option (a model id), so
// "Inkling-2-Mini-Uncensored-oQ8-mtp" painted a 340px control that reached
// x=411 inside a 350px content box: past the gutter, past the viewport.
// Run 34 P2 replaces it with the kit Select, whose trigger caps at its column
// and whose value ellipsizes, so the long id can only clip inside the control.
test("controls cannot paint past the mobile gutter", () => {
  // P5 (F-34-15): the row, the trigger cap and the ellipsis are class rules in
  // the settings sheet, not inline styles on the view.
  assert.match(settings, /\.router-settings-row \{[^}]*flex-wrap: wrap/, "rows must wrap instead of overflowing")
  assert.match(settings, /\.router-settings-row \{[^}]*min-width: 0/, "rows must be able to shrink")
  assert.match(settings, /\.router-select-trigger \{[^}]*max-width: 100%/, "the kit Select trigger must cap at its column")
  assert.match(settings, /\.router-select-value \{[^}]*text-overflow: ellipsis/, "a long model id ellipsizes inside the trigger")
})