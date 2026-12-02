// @dsh-local-router/plugin — request handlers for the Router Settings pages
// (Run 25). Kept out of lib/index.js so the semantics are unit-testable:
// the page sends the rev it loaded in If-Match and can only write on a match.
//
// Run 25 repair (review B3/B4): the request body is closed, like the store's
// document. Only the two fragments are accepted; the page also sends its rev as
// expectedRev (the If-Match header is authoritative, the duplicate is tolerated,
// not trusted), and anything else is a 400 naming the offending key instead of
// being silently dropped. The 409 payload is the shape the page reads:
// { ok:false, conflict:true, current, error:{ field, message } }.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

const PATCH_KEYS = new Set(["context", "roles"])
const BODY_KEYS = new Set([...PATCH_KEYS, "expectedRev"])

const invalid = (field, message) => ({ status: 400, payload: { ok: false, error: { field, message } } })

export const createSettingsHandlers = (store) => ({
  get: () => ({ status: 200, payload: store.get() }),
  put: (body, ifMatch) => {
    const expectedRev = Number.parseInt(String(ifMatch ?? ""), 10)
    if (!Number.isInteger(expectedRev)) {
      return invalid("if-match", "If-Match must carry the rev the page loaded")
    }
    if (!isRecord(body)) {
      return invalid("body", "body must be an object")
    }
    const unknown = Object.keys(body).find((key) => !BODY_KEYS.has(key))
    if (unknown !== undefined) {
      return invalid(unknown, "unknown field")
    }
    const result = store.write({ context: body.context, roles: body.roles }, expectedRev)
    if (result.ok === true) return { status: 200, payload: result.settings }
    if (result.storage === true) {
      // Run 25 T5: a failed persist is a server-side failure, never a Saved 200.
      return { status: 500, payload: { ok: false, error: { field: "storage", message: result.message } } }
    }
    if (result.conflict === true) {
      return {
        status: 409,
        payload: {
          ok: false,
          conflict: true,
          current: result.current,
          error: { field: "rev", message: "settings changed elsewhere" }
        }
      }
    }
    return invalid(result.field, result.message)
  }
})
