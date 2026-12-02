import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

// Run 25 (post-DEC-25-16): the Context/Roles pages are main-page tabs, so they
// must sit in the SAME centered column as every other tab: PageFrame is
// width:100% / max-width:1180px / margin:0 auto with 32px gutters (20 under
// 760). SettingsPage must not keep its own 620px Settings-dialog column.
const source = readFileSync(new URL("./RouterPage.ts", import.meta.url), "utf8")
const settings = readFileSync(new URL("../../ui/src/SettingsPages.ts", import.meta.url), "utf8")

test("settings tabs mount into a host that carries the frame geometry", () => {
  assert.match(source, /className = "router-settings-host"/, "settings branch must mount into .router-settings-host")
  assert.match(source, /\[data-router-shell\] \.router-settings-host \{[^}]*max-width: 1180px/, "host must cap at the frame's 1180")
  assert.match(source, /\[data-router-shell\] \.router-settings-host \{[^}]*margin: 0 auto/, "host must center like the frame")
  assert.match(source, /\[data-router-shell\] \.router-settings-host \{[^}]*padding: 32px/, "32px gutter")
  assert.match(source, /\.router-settings-host \{ padding: 20px/, "20px gutter under 760")
})

test("the settings page keeps no dialog-width column", () => {
  assert.doesNotMatch(settings, /maxWidth: "620px"/, "the 620px Settings-dialog column must not survive on a main tab")
})

// The 390 leg: a native select sizes to its widest option (a model id), so
// "Inkling-2-Mini-Uncensored-oQ8-mtp" painted a 340px control that reached
// x=411 inside a 350px content box: past the gutter, past the viewport.
test("controls cannot paint past the mobile gutter", () => {
  assert.match(settings, /const ROWBAR = \{[^}]*flexWrap: "wrap"/, "rows must wrap instead of overflowing")
  assert.match(settings, /const ROWBAR = \{[^}]*minWidth: "0"/, "rows must be able to shrink")
  assert.match(settings, /h\.select[^\n]*minWidth: "0"/, "the select must shrink")
  assert.match(settings, /h\.select[^\n]*maxWidth: "100%"/, "the select must cap at its column")
})
