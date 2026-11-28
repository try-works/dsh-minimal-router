# Plugin audit through the Effect UI DevTools MCP

- **Date:** 2026-11-29
- **Instrument:** `@effect/ui-devtools` server on 4774 (`--dispatch`), DSH `--profile router-test --port 52258`, headless Chrome 158
- **Method:** drove the real app, then read the message log, dispatched messages into the live model and diffed state. Every claim below cites a session, an entry seq or a code line.
- **Not a run:** this is research. Fixes need a card before they are implemented.

## Environment

| Piece | Value |
|---|---|
| Session (interacted) | `mx1295nt-k1` — Overview, 10 entries, `connected:false` after the tab round-trip |
| Session (live) | `mx129mj4-kd` — Overview, started at seq 1 after returning to the tab |
| Other sessions | `mx129e60-k3` ModelsPage, `mx129g96-k5` RoutingPage, `mx129icb-k7` ActivityPage, `mx129kfh-k9` EnginePage — 2 entries each |
| Model | `get_state` at each step; policy read back from `/api/router/policy` |

## Findings

### F1 — MEDIUM — a failed save throws the draft away

```
3 Update          CommittedScope        (scope chip → localOnly)
4 CommandStarted  SavePolicy started
5 Update          PolicySaved
6 CommandEnded    SavePolicy ended
7 Update          OpenEditor
8 Update          SaveEditor
9 CommandStarted  SavePolicy started
10 Update         PolicySaved
11 CommandEnded   SavePolicy ended
```

Driving the floor editor with an invalid draft (by dispatch, bypassing the range
input) ends at `PolicySaveFailed` with `editor: null`:

```
5 Update          SaveEditor
6 CommandStarted  SavePolicy started
7 Update          PolicySaveFailed
8 CommandEnded    SavePolicy ended
```

`model.editor` is `null` afterwards and `model.saveError` is set. The user has to
reopen the editor and retype the value they just typed. `SaveEditor` opts into that
by clearing the editor before the command resolves
([Overview.ts:288](../packages/ui/src/Overview.ts#L288)); `PolicySaveFailed` never
restores it.

### F2 — LOW — the server's validation reason is discarded

The write endpoint answers a bad value with a field and a message
([index.js:757](../packages/plugin/lib/index.js#L757)):

```json
{ "ok": false, "error": { "field": "floorTps", "message": "invalid policy value" } }
```

`saveResult` reads the body but only consumes `ok`, `policy` and `conflict`
([Overview.ts:187](../packages/ui/src/Overview.ts#L187)), so `PolicySaveFailed`
carries `{key, status, policy}` and the UI shows:

> Could not save floorTps (status 400)

The field and message never reach the model, the UI, or a dispatching agent. Both
invalid probes (`999`, `abc`) returned 400 and this same opaque text.

### F3 — MEDIUM — switching tabs destroys the page, its session and any open editor

One visit produced **six** sessions, one per tab activation:

```
mx1295nt-k1  Overview      10 entries  connected:false
mx129e60-k3  ModelsPage     2 entries  connected:false
mx129g96-k5  RoutingPage    2 entries  connected:false
mx129icb-k7  ActivityPage   2 entries  connected:false
mx129kfh-k9  EnginePage     2 entries  connected:false
mx129mj4-kd  Overview       2 entries  connected:true
```

Consequences an agent sees immediately:

- The session that received the interactions is **not** the controllable one; an
  audit that lists sessions and picks the first match reads a dead page.
- An open editor is lost on the tab switch with no message and no warning
  (`editor: null` on return, policy re-seeded from props).
- The log is split across sessions, so a behaviour that spans a tab switch cannot
  be followed in one timeline.

### F4 — LOW — nothing validates a draft before the request

`SetDraft` accepts any string and `SaveEditor` posts it
([Overview.ts:161](../packages/ui/src/Overview.ts#L161),
[Overview.ts:293](../packages/ui/src/Overview.ts#L293)). The constraint
(integer 1..100) exists only in the domain
([policy-api.test.ts:38](../packages/plugin/host/policy-api.test.ts#L38)). The range
input clamps a human, but a dispatched message does not, so every invalid value is
a round-trip and a 400. `abc` and `999` both reached the API.

### F5 — INFO — sessions end without a closing entry

`list_entries` ends at `CommandEnded`; there is no `Unmounted` tag in the log at
all (`grep -rn "Unmounted" vendor/effect-ui/dist/html/*.js` → nothing). A page that
unmounts cleanly is indistinguishable from one that crashed, and stale sessions stay
listed with no terminal entry.

## What held up

- **Command causality is complete:** every `CommandStarted` has a matching
  `CommandEnded`, and each `CommandStarted` carries `causedBy` pointing at the
  update that started it (seq 4 ← 3, seq 6 ← 5).
- **Conflict handling exists:** a 409 reloads the policy
  ([Overview.ts:302](../packages/ui/src/Overview.ts#L302)).
- **Concurrent saves serialise:** two `CommittedScope` dispatches in a row both
  committed, rev 2 → 4, final scope `localOnly`, `saveError: null`.
- **No-op saves do not bump rev:** saving the unchanged floor left rev at 2.
- **No double mounts:** every session has exactly one `Mounted`.

## Recommended follow-ups (need a card)

| # | Fix | Sev |
|---|---|---|
| 1 | Restore the editor (and draft) on `PolicySaveFailed` so the user can correct the value | Med |
| 2 | Carry `error.field`/`error.message` into `PolicySaveFailed` and render it | Low |
| 3 | Keep tab pages alive (or persist editor state across the switch) so a tab switch is not a silent discard | Med |
| 4 | Validate the draft in `SaveEditor` (`policy-rules`) before dispatching the command | Low |
| 5 | Record session provenance in audit evidence: cite the `connected:true` session only | Info |
