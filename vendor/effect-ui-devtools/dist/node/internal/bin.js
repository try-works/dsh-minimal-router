#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { parseArgs } from "node:util";
import * as DevToolsServer from "../DevToolsServer.js";
const usage = `Usage: effect-ui-devtools [--port <n>] [--size <n>] [--keep <n>] [--dispatch]

Runs the Effect UI DevTools MCP server. Pages connect with
DevTools.layer({ server: "<url>" }), terminal apps with
DevToolsHeadless.layer({ server: "<url>" }), agents with <url>/mcp.
Open <url> in a browser to inspect the newest session.`;
const {
  values
} = /*#__PURE__*/parseArgs({
  options: {
    port: {
      type: "string"
    },
    size: {
      type: "string"
    },
    keep: {
      type: "string"
    },
    dispatch: {
      type: "boolean"
    },
    help: {
      type: "boolean",
      short: "h"
    }
  }
});
const number = (name, value) => {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    process.stderr.write("--" + name + " takes a whole number, got " + value + "\n\n" + usage + "\n");
    process.exit(2);
  }
  return parsed;
};
if (values.help === true) {
  process.stdout.write(usage + "\n");
} else {
  const options = {
    port: /*#__PURE__*/number("port", values.port),
    size: /*#__PURE__*/number("size", values.size),
    keep: /*#__PURE__*/number("keep", values.keep),
    dispatch: values.dispatch === true
  };
  const url = /*#__PURE__*/DevToolsServer.url(options);
  Layer.build(DevToolsServer.layer(options)).pipe(Effect.andThen(Effect.sync(() => process.stdout.write("Effect UI DevTools: " + url + "\nEffect UI DevTools MCP server: " + url + "/mcp\n"))), Effect.andThen(Effect.never), Effect.scoped, NodeRuntime.runMain);
}
//# sourceMappingURL=bin.js.map