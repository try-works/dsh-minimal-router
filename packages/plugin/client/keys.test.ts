import assert from "node:assert/strict"
import { test } from "node:test"
import { isTypingTarget } from "./keys.ts"

test("typing guard ignores text-editing controls", () => {
  assert.equal(isTypingTarget({ tagName: "INPUT" } as unknown as EventTarget), true)
  assert.equal(isTypingTarget({ tagName: "textarea" } as unknown as EventTarget), true)
  assert.equal(isTypingTarget({ tagName: "SELECT" } as unknown as EventTarget), true)
  assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget), true)
  assert.equal(isTypingTarget({ tagName: "BUTTON" } as unknown as EventTarget), false)
  assert.equal(isTypingTarget({ tagName: "DIV" } as unknown as EventTarget), false)
  assert.equal(isTypingTarget(null), false)
  assert.equal(isTypingTarget(undefined), false)
  assert.equal(isTypingTarget({} as unknown as EventTarget), false)
})
