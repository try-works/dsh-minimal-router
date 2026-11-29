import assert from "node:assert/strict"
import { test } from "node:test"
import { Window } from "happy-dom"
import { renderBuildMismatchBanner } from "./build-mismatch.ts"

const win = new Window()
const doc = win.document as unknown as Document

test("the mismatch banner renders when host and client ids differ", () => {
  const banner = renderBuildMismatchBanner("host-abc", "client-def", doc)
  assert.ok(banner !== null, "a host/client mismatch must render a banner")
  if (banner === null) return
  assert.equal(banner.getAttribute("role"), "alert")
  assert.match(banner.textContent ?? "", /host-abc/)
  assert.match(banner.textContent ?? "", /client-def/)
  assert.match(banner.textContent ?? "", /Reload the page/)
  assert.match(banner.textContent ?? "", /restart DSH/)
  assert.equal(banner.querySelector("button"), null, "the banner is persistent and non-dismissible")
})

test("the banner does not render when ids match or when health has no buildId", () => {
  assert.equal(renderBuildMismatchBanner("same", "same", doc), null)
  assert.equal(renderBuildMismatchBanner(undefined, "client-def", doc), null)
  assert.equal(renderBuildMismatchBanner("host-abc", undefined, doc), null)
  assert.equal(renderBuildMismatchBanner(null, "client-def", doc), null)
})
