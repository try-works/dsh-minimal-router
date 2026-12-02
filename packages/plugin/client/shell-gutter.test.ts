import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

// Run 25 (post-DEC-25-16): the Context/Roles pages are main-page tabs, but
// SettingsPage has no PageFrame around it, so its content sat flush on the
// sidebar divider (x=280 with the 280px sidebar; x=0 at 390) while every
// other tab starts 32px inside the panel. The shell must host the settings
// mount with the canonical PageFrame gutters: 32, and 20 under 760.
const source = readFileSync(new URL("./RouterPage.ts", import.meta.url), "utf8")

test("settings tabs mount into a padded host, not bare", () => {
  assert.match(source, /className = "router-settings-host"/, "settings branch must mount into .router-settings-host")
})

test("the shell CSS carries the canonical gutters for the settings host", () => {
  assert.match(source, /\[data-router-shell\] \.router-settings-host \{ padding: 32px/, "32px gutter")
  assert.match(source, /\.router-settings-host \{ padding: 20px/, "20px gutter under 760")
})
