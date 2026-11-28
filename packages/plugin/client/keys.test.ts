import assert from "node:assert/strict"
import { test } from "node:test"
import { isTypingTarget } from "./keys.ts"

test("typing guard ignores text-editing controls", () => {
  assert.equal(isTypingTarget({ tagName: "INPUT" }), true)
  assert.equal(isTypingTarget({ tagName: "textarea" }), true)
  assert.equal(isTypingTarget({ tagName: "SELECT" }), true)
  assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true }), true)
  assert.equal(isTypingTarget({ tagName: "BUTTON" }), false)
  assert.equal(isTypingTarget({ tagName: "DIV" }), false)
  assert.equal(isTypingTarget(null), false)
  assert.equal(isTypingTarget(undefined), false)
  assert.equal(isTypingTarget({}), false)
})
