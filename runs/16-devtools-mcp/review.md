# Run 16 review — Effect UI DevTools + MCP wiring

- **Reviewer:** run16-reviewer (independent child of the lead)
- **Commit reviewed:** `c971732` (working tree clean; client bundle rebuild is byte-identical — see below)
- **Date:** 2026-11-29
- **Verdict:** **APPROVE** (3 LOW findings, none blocking)

## Scope

Requirements R-16-01 … R-16-05. Independent end-to-end run (fresh server, fresh
DSH instance, fresh headless Chrome), code review of the commit, both
typechecks, the full test suite, and run-state validation. Nothing below is
taken from the lead's evidence.

## Independent environment (all started by this reviewer)

| Piece | Value |
|---|---|
| DevTools server | `node node_modules/@effect/ui-devtools/dist/node/internal/bin.js --port 4774 --dispatch` (job `bash-a9f264e60bbd4c0e`), listening `127.0.0.1:4774` only, log clean |
| DSH instance | `dsh --profile router-test --no-open --port 52257`, `DSH_ROUTER_DATA_DIR=/tmp/router-r16-review` (removed first), `OMLX_*` unset, token `X44v1i…` |
| Browser | headless Chrome 158.0.8127.89, CDP 9333, fresh `--user-data-dir=/tmp/router-r16-review-chrome` |
| Session | `mx118sr2-k1`, app `Overview`, host `browser` |

I killed the previously listening processes on 4774/9333 first (server PID
33872, Chrome PID 33914), so every frame and MCP result below came from this
environment.

## Live evidence

### Wire (CDP Network, not DOM inference)

Opening the Router nav item with `localStorage.routerDevtools = "1"` produced
exactly these sockets:

```
ws://127.0.0.1:52257/api/remote.mux
ws://127.0.0.1:4774/log
ws://127.0.0.1:4774/control
```

`/log` sent frames in order:

```
{"_tag":"Hello","version":1,"host":"browser"}
{"_tag":"SessionStarted","seq":1,"session":"mx118sr2-k1","app":"Overview"}
{"_tag":"Mounted","seq":2,"path":"/Overview","instance":0,"component":"Overview",...}
```

The overlay is a real iframe: `srcdoc`, `position: fixed; inset: auto 12px 12px auto; … width: 80px` — the vendor launcher, not a stray element.

### MCP loop (`scripts/devtools-mcp-call.mjs`)

| Call | Observed |
|---|---|
| `list_sessions` | `mx118sr2-k1`, connected true, controllable true, instances 1, entries 2, first 1, last 2 |
| `list_instances` | `{"instance":0,"path":"/Overview","component":"Overview","mounted":2}` |
| `get_state` | policy `subagentScope: localAndRemote, mainScope: remoteOnly, floorTps: 30, mainModel: deepseek-v4-pro, rev: 1`, `pending: false` |
| `dispatch` `CommittedScope {scope:"remoteOnly"}` | `{"outcomes":[{"_tag":"Updated","seq":3}],"applied":1,"of":1}`; entries 2 → 6 |
| `diff_state` seq 3 | `pending false → true` (in-flight write) |
| `diff_state` seq 5 | `policy.subagentScope localAndRemote → remoteOnly`, `policy.rev 1 → 2`, `pending true → false` |
| `GET /api/router/policy` **on the same 52257 instance** | `200 {"policy":{"subagentScope":"remoteOnly","mainScope":"remoteOnly","floorTps":30,"mainModel":"deepseek-v4-pro","advisoryModel":null,"rev":2}}` |
| `list_entries` | `seq 3 Update CommittedScope → seq 4 CommandStarted "SavePolicy started" → seq 5 Update "PolicySaved" → seq 6 CommandEnded "SavePolicy ended"` |

The entry chain proves the dispatched message ran the component's real
`SavePolicy` Command, not just a model mutation. `tools/list` reports
`effect-ui-devtools` 0.1.0 with 13 tools (list_sessions, list_instances,
list_entries, count_entries, get_entry, get_chain, get_state, diff_state,
show_entry, resume, get_message_schema, dispatch, wait).

### Opt-in is real

- Flag cleared, reload, Router opened: the page's only socket is
  `ws://127.0.0.1:52257/api/remote.mux`; no `/log` or `/control` socket is
  created. The previous session flips to `connected:false, controllable:false`.
- With `localStorage` empty, a fresh navigation to `http://127.0.0.1:52257/?devtools=1`
  opens `/log` + `/control` and mounts the overlay iframe, so the query-flag
  path in `devToolsEnabled` works too.
- No console errors or uncaught exceptions in either mode.

## Code review

- `packages/plugin/client/mount.ts`: `DevTools.layer({position:"BottomRight", server:"http://127.0.0.1:4774"})`
  is piped through `Layer.provide(Socket.layerWebSocketConstructorGlobal)`, then
  provided into the BrowserHost layer; `devToolsEnabled()` gates on
  `__ROUTER_DEVTOOLS__`, `localStorage.routerDevtools === "1"` and
  `?devtools=1`, and `typeof document` guards tests. Verified live (above) and
  by reading the diff.
- `pnpm-workspace.yaml` overrides `effect`, `@effect/ui`, `@effect/ui-kit`,
  `@effect/ui-devtools` to `workspace:*`. `readlink -f` resolves
  `node_modules/@effect/ui-devtools/node_modules/effect` → `vendor/effect` and
  `…/@effect/ui` → `vendor/effect-ui`.
- Stronger single-instance check: an esbuild `--metafile` build of
  `packages/plugin/client/index.ts` has **261 `effect` modules, all under one
  root (`vendor`)** and 13 devtools modules — one framework instance in the
  client graph.
- Source/bundle consistency: `node scripts/build-client.mjs` reproduces the
  committed `packages/plugin/client/index.js` byte-for-byte
  (SHA-256 `ff483a2dca55172f6556ce3434f186f7f3c64f6ff17b385e78a42f620ba2487d`,
  2,292,756 bytes; `git diff` empty). Old bundle was 2,890,620 bytes, matching
  the run's 2.90 MB → 2.29 MB claim.
- Profile registration exists: `~/.dsh/profiles/desktop/cordis.patch.yml:151`
  `id: mcp-effect-ui-devtools`, `serverName: effect-ui-devtools`,
  `transport: streamable-http`, `url: http://127.0.0.1:4774/mcp`,
  `failOnStartupError: false`.
- Server binds loopback only (`lsof` shows `127.0.0.1:4774`).

## Gates (run by this reviewer)

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` | exit 0 |
| `tsc -p tsconfig.test.json` | exit 0 |
| `node --run test` (package.json script) | 264 tests, 264 pass, 0 fail, 0 skipped (includes the three mount tests) |
| `node scripts/run-state.mjs runs/16-devtools-mcp/run.json` | `valid`; status `review`, S6 in_progress 0/1 |

## Requirements

| Req | Status | Basis |
|---|---|---|
| R-16-01 DevTools layer in the app mount | covered | live /log frames + overlay iframe; opt-out creates no socket |
| R-16-02 MCP server with dispatch | covered | 13 tools, dispatch applied 1/1, SavePolicy Command ran |
| R-16-03 DSH profile registration | **config only** (see F2) | entry verified; live MCP client is disconnected in this harness |
| R-16-04 End-to-end agent loop | covered | get_state → dispatch → diff_state seq 5 + policy rev 2 |
| R-16-05 Docs | covered-with-F1 | docs/DEVTOOLS.md correct except the data-dir sentence (F1) |

## Findings

### F1 — LOW — docs claim the throwaway data dir protects the policy

`docs/DEVTOOLS.md`: "A dispatch … really hits `POST /api/router/policy` — point
it at a throwaway `DSH_ROUTER_DATA_DIR`." The policy is an in-memory
`Ref` (`packages/plugin/host/policy-api.ts:38`, `Ref.make(initial)`); nothing is
persisted. After my dispatch, `/tmp/router-r16-review` was empty while the
instance's policy went rev 1 → 2. `DSH_ROUTER_DATA_DIR` relocates
connection/session-routing/ledger only (already recorded in run 12's V-12-06).
Isolation comes from driving a **separate instance**, not the data dir. Reword
the sentence; the current text overstates the safety of the throwaway dir.

### F2 — LOW — native MCP tools not observable in this harness; evidence wording overclaims

The registration is correct, but in the live desktop harness the devtools MCP
client is disconnected: `list_mcp_resources({server:"effect-ui-devtools"})` →
`mcp-client(effect-ui-devtools): server is disconnected`; no DSH process holds
a TCP connection to 4774 (`lsof` shows only Chrome); and my session tool list
contains the `paper` MCP tools but no `effect-ui-devtools` tools. Cause is
ordering: the desktop host started 07:10:54, the first server I saw started
07:14, and my restart at 07:18:23 — DSH does not reconnect to an MCP server
that was down at its start. E-16-03's "the tools appeared in the session tool
list" is therefore not reproducible here. The HTTP MCP path is fully verified,
so this is not a wiring defect: state the required order (server first, then
DSH) and the disconnected symptom in docs/evidence, and don't cite native tool
appearance without the session/ordering that produced it.

### F3 — LOW — no automated regression coverage for the opt-in gate or socket constructor

`packages/plugin/client/mount.test.ts` never sets a devtools flag, so neither
the `devToolsEnabled()` gate nor the `Socket.layerWebSocketConstructorGlobal`
provision is covered by the suite; R-16-01's "tests" field points at
`scripts/devtools-log-probe.mjs`, a manual probe outside `package.json test`.
Live verification is good, but the exact regression this run fixed
(sink retrying without a WebSocketConstructor) can return silently. A small
test that asserts the host layer stays devtool-free when the flag is off (and
that the flag-on layer builds) would protect it. Non-blocking for tooling.

### Notices (INFO, no action required for this run)

- The devtools layer is a static import: the code ships in the always-loaded
  2.29 MB client bundle and "opt-in" is runtime-only (no traffic). Acceptable
  for dev tooling, but the size cost is not gated by the flag.
- `node_modules/.pnpm/effect@4.1.5` and `effect@4.1.6` still exist for
  host-side alchemy packages; do not use `ls .pnpm` as the single-instance
  check. The client bundle metafile and the documented `readlink` both show one
  instance.
- I did not modify the repo except this file; `git status` was clean at
  `c971732` before and after, including the rebuilt bundle.
- `run.json` still has `reviews[0].verdict = "pending"` and an empty
  `reviewRegister`. The lead should record REV-16-01 there (and on R6b) when
  integrating this review; S6 is still in_progress.

## Verdict

**APPROVE.** The wiring the run claims — opt-in DevTools layer, `/log`
SessionStarted/Mounted frames reaching the MCP server, a real dispatch that
runs `SavePolicy` and persists rev 2 through the instance's policy API, one
effect instance in the bundle, and green gates — is independently reproduced.
Findings F1–F3 are LOW documentation/coverage corrections, not defects in the
wiring.
