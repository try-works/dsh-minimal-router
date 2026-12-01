// @dsh-local-router/plugin — request handlers for the Router Settings pages
// (Run 25). Kept out of lib/index.js so the semantics are unit-testable:
// the page sends the rev it loaded in If-Match and can only write on a match.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

export const createSettingsHandlers = (store) => ({
  get: () => ({ status: 200, payload: store.get() }),
  put: (body, ifMatch) => {
    const expectedRev = Number.parseInt(String(ifMatch ?? ""), 10)
    if (!Number.isInteger(expectedRev)) {
      return { status: 400, payload: { ok: false, error: { field: "if-match", message: "If-Match must carry the rev the page loaded" } } }
    }
    if (!isRecord(body)) {
      return { status: 400, payload: { ok: false, error: { field: "body", message: "body must be an object" } } }
    }
    const result = store.write({ context: body.context, roles: body.roles }, expectedRev)
    if (result.ok === true) return { status: 200, payload: result.settings }
    if (result.conflict === true) return { status: 409, payload: result.current }
    return { status: 400, payload: { ok: false, error: { field: result.field, message: result.message } } }
  }
})
