import * as MessageLog from "@effect/ui/MessageLog";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
export const Request = /*#__PURE__*/Schema.Union([/*#__PURE__*/Schema.TaggedStruct("Show", {
  session: Schema.String,
  seq: Schema.Number
}), /*#__PURE__*/Schema.TaggedStruct("Resume", {}), /*#__PURE__*/Schema.TaggedStruct("MessageSchema", {
  session: Schema.String,
  instance: Schema.Number,
  tag: /*#__PURE__*/Schema.optionalKey(Schema.String)
}), /*#__PURE__*/Schema.TaggedStruct("Dispatch", {
  session: Schema.String,
  instance: Schema.Number,
  messages: /*#__PURE__*/Schema.Array(Schema.Json),
  within: Schema.Number
})]);
export const ToPage = /*#__PURE__*/Schema.Struct({
  id: Schema.Number,
  request: Request
});
export const Paused = /*#__PURE__*/Schema.Struct({
  session: Schema.String,
  seq: Schema.Number,
  fellBack: /*#__PURE__*/Schema.Array(Schema.String),
  fallbacks: /*#__PURE__*/Schema.Array(Schema.String),
  // Absent from a page on an older version.
  skipped: /*#__PURE__*/Schema.Array(Schema.String).pipe(/*#__PURE__*/Schema.withDecodingDefaultKey(/*#__PURE__*/Effect.succeed([])))
});
export const ToServer = /*#__PURE__*/Schema.Union([/*#__PURE__*/Schema.TaggedStruct("State", {
  sessions: /*#__PURE__*/Schema.Array(Schema.String),
  paused: /*#__PURE__*/Schema.NullOr(Paused)
}), /*#__PURE__*/Schema.TaggedStruct("Reply", {
  id: Schema.Number,
  ok: Schema.Boolean,
  value: Schema.Json
})]);
export const Outcome = /*#__PURE__*/Schema.Union([/*#__PURE__*/Schema.TaggedStruct("Updated", {
  seq: Schema.Number
}), /*#__PURE__*/Schema.TaggedStruct("Failed", {
  seq: Schema.Number
}), /*#__PURE__*/Schema.TaggedStruct("Ignored", {
  reason: Schema.String
}), /*#__PURE__*/Schema.TaggedStruct("Unknown", {})]);
export const Dispatched = /*#__PURE__*/Schema.Struct({
  outcomes: /*#__PURE__*/Schema.Array(Outcome),
  paused: /*#__PURE__*/Schema.NullOr(Schema.Number)
});
export const encodeToPage = /*#__PURE__*/Schema.encodeSync(/*#__PURE__*/Schema.fromJsonString(ToPage));
export const decodeToPage = /*#__PURE__*/Schema.decodeUnknownOption(/*#__PURE__*/Schema.fromJsonString(ToPage));
export const encodeToServer = /*#__PURE__*/Schema.encodeSync(/*#__PURE__*/Schema.fromJsonString(ToServer));
export const decodeToServer = /*#__PURE__*/Schema.decodeUnknownOption(/*#__PURE__*/Schema.fromJsonString(ToServer));
export const metaName = "effect-ui-devtools";
export const fromPage = () => {
  const content = document.querySelector("meta[name=\"" + metaName + "\"]")?.content;
  try {
    return content === undefined ? {} : JSON.parse(content);
  } catch {
    return {};
  }
};
// Sent on /watch at connection and after eviction so viewers can remove dropped sessions.
export const Held = /*#__PURE__*/Schema.TaggedStruct("Held", {
  sessions: /*#__PURE__*/Schema.Array(Schema.String)
});
export const encodeHeld = /*#__PURE__*/Schema.encodeSync(/*#__PURE__*/Schema.fromJsonString(Held));
export const decodeWatched = /*#__PURE__*/Schema.decodeUnknownOption(/*#__PURE__*/Schema.fromJsonString(/*#__PURE__*/Schema.Union([MessageLog.Wire, Held])));
export const defaultPort = 4774;
export const serverUrl = (port = defaultPort) => "http://127.0.0.1:" + port;
export const socketUrl = (server, path) => {
  const url = new URL(path, server);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
};
//# sourceMappingURL=control.js.map