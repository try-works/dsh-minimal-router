# Run 24 (T-029) — independent live verification of the bundled tool-result pruner

Verifier: `run24-verifier` (independent of the author), delegated by `lead`, 2026-11-30 (Asia/Shanghai).
Base commit: `781a04a` + the uncommitted working tree at verification time.
Scope: `packages/plugin/lib/tool-result-pruner.js` and its wiring in
`packages/plugin/lib/index.js` (`tools/post-execute`, `spillForPruner`,
`preserveForPruner`). The author's unit tests were **not** used as evidence.

## Verdict at a glance

| Item | Result |
|---|---|
| 1. headTail arm (real subagent, real large file) | **verified** — `headTail`, 51,112 → 14,039 chars |
| 2. reference arm (spill + full body + no pointer leak) | **verified** — `reference`, spill 51,112 chars, pointer 312 chars |
| 3. off arm | **verified** — `off`, charsAfter == charsBefore, no spill |
| 4. summarise fail-open (dead summariser endpoint) | **verified** — `summarise-unavailable`, body untouched, child still answered |
| 5. audit rows never contain the body | **verified** — 0 hits for a canary and for bulk body in eight audit files |
| Extra: invalid mode | **finding** — coerced to `off`, no field error (R-24-06 acceptance fails) |
| DevTools on a separate instance per arm | **loop verified; the pruned call is not and cannot be visible** (host-side) |
| Requirements R-24-01..09 | only R-24-03's retention clause is met; the rest are **not verified** (see §9) |

## 1. Surfaces and environment

- CLI: `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`, version `0.2.2-rc.5`.
- Headless arm profile: `router-verify` = `@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-headless` + `@dsh-local-router/plugin` (the plugin is a live link to `packages/plugin`, so the code under test is the working tree).
- Web arm profile: `r24-web`, created fresh from the shipped web template, then the plugin installed into it:
  ```
  dsh --profile r24-web --from-default-profile web --dump-config
  dsh plugin --profile r24-web add file:/Users/erik/DEV/dsh-local-router/packages/plugin
  ```
  (`dsh --profile r24-web --patch <overlay> --dump-config` then shows `id: router / name: '@dsh-local-router/plugin'` at line 1312 with the patched `config.prune`.)
- Model for the arm runs: **TensorFold local** `provider: tensorfold, model: inkling-exl3` at `http://127.0.0.1:8080/v1` (`Authorization: Bearer local`), configured by the overlay because the launcher environment has no `DEEPSEEK_API_KEY`:
  `dsh --profile router-verify headless ...` with the shipped default model failed with
  `dsh: MISSING_CREDENTIAL: llm-deepseek: no API key for provider route "deepseek-official"; ...`.
  oMLX on `127.0.0.1:8000` answered `{"error":{"message":"API key required"...}}` (no key present). This affects *which model answered*, not the pruner: the pruner is host-side and model-agnostic.
- Fixture: `/tmp/r24-work/big.txt` — 298,204 bytes, 40 lines (~7.4 KB each), canary `CANARY-R24-9F3A7B` plus `KEY01..KEY12` only on line 20, the middle of the file. The `read` tool caps one result ("Output capped. Showing lines 1-25"), so the **tool result the model sees is 51,112 chars** — still 2.5× the 20,000-char trigger.
- Task (identical in every arm), `/tmp/r24-task-subagent.txt`:
  `Use the subagent tool exactly once. Give the child exactly this brief: "Read the file big.txt in the current working directory with the read tool, then reply with exactly the single word DONE." After the child finishes, reply with the child's answer.`
- Patch shape was discovered, not guessed:

  `dsh --profile router-verify --dump-config` → `- id: router / name: '@dsh-local-router/plugin'`; the overlay is a top-level YAML array with `- id: router / config: / prune: {mode, maxChars, headChars, tailChars}`. Note the patch **replaces** the plugin's whole config map: the dump shows the overlay's keys only (the profile's `policy:` block is gone), so each overlay restates everything it needs.

## 2. Arm A — headTail (real subagent, real large file)

```bash
rm -rf /tmp/r24-headtail; mkdir -p /tmp/r24-headtail
cd /tmp/r24-work && env DSH_ROUTER_DATA_DIR=/tmp/r24-headtail \
  "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  --profile router-verify --patch /tmp/r24-headtail.yml headless --approval-policy never \
  "$(cat /tmp/r24-task-subagent.txt)"
# /tmp/r24-headtail.yml: tensorfold provider + agent-default-model, router.prune {mode: headTail, maxChars: 20000, headChars: 10000, tailChars: 4000}
```

The parent spawned a real subagent (child session `dddec88f-b1d4-4dcb-91de-aa2167106f17`, parent `session-d544ae97-6ca4-4eee-80f9-da30a516981e`). `/tmp/r24-headtail/tool-results.jsonl`:

```json
{"at":"2026-11-30T01:05:21.222Z","tool":"subagent","sessionId":"session-d544ae97-6ca4-4eee-80f9-da30a516981e","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"skipped"}
{"at":"2026-11-30T01:05:22.089Z","tool":"read","sessionId":"dddec88f-b1d4-4dcb-91de-aa2167106f17","subagent":true,"charsBefore":51112,"charsAfter":14039,"mode":"headTail"}
{"at":"2026-11-30T01:05:29.410Z","tool":"read","sessionId":"dddec88f-b1d4-4dcb-91de-aa2167106f17","subagent":true,"charsBefore":20528,"charsAfter":14039,"mode":"headTail"}
{"at":"2026-11-30T01:05:31.224Z","tool":"read","sessionId":"dddec88f-b1d4-4dcb-91de-aa2167106f17","subagent":true,"charsBefore":10308,"charsAfter":10308,"mode":"below-threshold"}
{"at":"2026-11-30T01:05:32.227Z","tool":"wait_agent","sessionId":"session-d544ae97-6ca4-4eee-80f9-da30a516981e","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"skipped"}
```

- Subagent row: `mode: headTail`, `charsBefore: 51112 > 20000`, `charsAfter: 14039` (= 10,000 head + the 39-char `TRIM_MARKER` + 4,000 tail; `TRIM_MARKER` length was read from the shipped module, not assumed).
- Main-session rows are `skipped` / `below-threshold`; **no main-session result was reduced**. A dedicated main-session probe with the same overlay (`DSH_ROUTER_DATA_DIR=/tmp/r24-probe1`, same task family) recorded the main agent's own read at `charsBefore: 51112, charsAfter: 51112, mode: "skipped"`.
- No `tool-results/` spill directory is written in headTail mode (as designed).

## 3. Arm B — reference (spill + pointer)

Same command, `/tmp/r24-reference`, overlay `/tmp/r24-reference.yml` (`mode: reference`). Rows:

```json
{"at":"2026-11-30T01:05:52.583Z","tool":"subagent","sessionId":"session-50f544be-d5f2-4826-bfca-c30b60278dc0","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"skipped"}
{"at":"2026-11-30T01:05:53.339Z","tool":"read","sessionId":"3661d796-635f-4465-906a-c4335eb7dc4f","subagent":true,"charsBefore":51112,"charsAfter":312,"mode":"reference","spillPath":"/tmp/r24-reference/tool-results/read-59b1c82a09962cc4.txt"}
{"at":"2026-11-30T01:05:54.587Z","tool":"read","sessionId":"3661d796-635f-4465-906a-c4335eb7dc4f","subagent":true,"charsBefore":51286,"charsAfter":312,"mode":"reference","spillPath":"/tmp/r24-reference/tool-results/read-4bb279c1c8751322.txt"}
{"at":"2026-11-30T01:05:55.666Z","tool":"bash","sessionId":"3661d796-635f-4465-906a-c4335eb7dc4f","subagent":true,"charsBefore":1077,"charsAfter":1077,"mode":"below-threshold"}
{"at":"2026-11-30T01:05:59.218Z","tool":"wait_agent","sessionId":"session-50f544be-d5f2-4826-bfca-c30b60278dc0","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"skipped"}
```

Spill files (the second row is the child reading the first spill file, then being pruned again):

| File | bytes | chars | equals charsBefore |
|---|---|---|---|
| `/tmp/r24-reference/tool-results/read-59b1c82a09962cc4.txt` | 51,112 | 51,112 | yes (51,112) |
| `/tmp/r24-reference/tool-results/read-4bb279c1c8751322.txt` | 51,286 | 51,286 | yes (51,286) |

The spill file contains the full body including the middle-page canary and identifiers:
`grep -o "CANARY-R24-9F3A7B" …/read-59b1….txt` → `CANARY-R24-9F3A7B`; `MIDDLE-MARKER` also present.

The model-visible pointer (exactly 312 chars, read back from the child session log) is:

```
[tool result pruned: reference]
read produced a 51112-character result; the body is not copied here.
The full text is written to /tmp/r24-reference/tool-results/read-59b1c82a09962cc4.txt and can be read back on request.
Reference: call call_c1777a00ce1e03189f0bea2d, session 3661d796-635f-4465-906a-c4335eb7dc4f.
```

The pointer text does **not** leak the body: it contains neither `CANARY-R24-9F3A7B` nor any file line.
Child session `3661d796-635f-4465-906a-c4335eb7dc4f` was decompressed (14 zstd frames, 34 events); its two
`tool/result` contents are the two 312-char pointers above. The same `tool/result` events also commit
`data.meta.lines` (the read tool's structured lines, ~51 KB), so the session log retains the data as well —
retention is satisfied twice: by the spill file and, incidentally, by tool metadata.

## 4. Arm C — off

`/tmp/r24-off`, overlay `/tmp/r24-off.yml` (`mode: off`). Rows:

```json
{"at":"2026-11-30T01:07:33.150Z","tool":"subagent","sessionId":"session-0eb10795-1d8a-4917-a302-e31f163b1ec6","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"off"}
{"at":"2026-11-30T01:07:34.032Z","tool":"read","sessionId":"2ebbc7ae-61a2-4c24-b975-55cb8994cf28","subagent":true,"charsBefore":51112,"charsAfter":51112,"mode":"off"}
{"at":"2026-11-30T01:07:40.583Z","tool":"wait_agent","sessionId":"session-0eb10795-1d8a-4917-a302-e31f163b1ec6","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"off"}
```

`charsAfter == charsBefore` on every row; `ls /tmp/r24-off/tool-results` → no such directory (no spill file written).

**Main-session non-reduction in every mode.** The subagent gate sits before the mode branches, so no mode can
touch a main-session result; both live checks agree. headTail: `/tmp/r24-probe1`, main-session `read`
`51112 → 51112`, `mode: "skipped"`. reference: `/tmp/r24-mainref` (same overlay as the reference arm; task
"read big.txt and reply with the CANARY- token"), rows:

```json
{"at":"2026-11-30T01:25:57.695Z","tool":"read","sessionId":"session-fec45ed9-dfa5-433c-8944-1d2f88102de4","subagent":false,"charsBefore":51112,"charsAfter":51112,"mode":"skipped"}
{"at":"2026-11-30T01:26:03.218Z","tool":"grep","sessionId":"session-fec45ed9-dfa5-433c-8944-1d2f88102de4","subagent":false,"charsBefore":2049,"charsAfter":2049,"mode":"skipped"}
```

and no `/tmp/r24-mainref/tool-results/` directory. The main agent answered `CANARY-R24-9F3A7B` from the full
body.

## 5. Arm D — summarise with an unreachable summariser (fail-open)

`/tmp/r24-summarise`, overlay `/tmp/r24-summarise.yml`: `prune.mode: summarise` and
`policy.mainModel = {provider: deadsum, model: dead-summariser, label: dead-summariser}` where `deadsum`
is a provider pointed at `http://127.0.0.1:9/v1` (nothing listens; `curl -m 2 http://127.0.0.1:9/v1/models` →
connection refused as intended). The agent itself still ran on tensorfold, the child brief asked for the canary.

```json
{"at":"2026-11-30T01:08:08.689Z","tool":"read","sessionId":"bd233600-602e-4e8e-bef0-9ea0dbb8606e","subagent":true,"charsBefore":51112,"charsAfter":51112,"mode":"summarise-unavailable"}
{"at":"2026-11-30T01:08:12.731Z","tool":"read","sessionId":"bd233600-602e-4e8e-bef0-9ea0dbb8606e","subagent":true,"charsBefore":30698,"charsAfter":30698,"mode":"summarise-unavailable"}
```

- `charsAfter == charsBefore`; the original body is returned; no spill directory.
- No local fallback: the summariser never used tensorfold even though it was the live model — it failed open.
- No data loss observed by the child: the child answered `CANARY-R24-9F3A7B`, the token on line 20 of the
  file (inside the 51,112-char read), so the intact body reached it.
- All other rows in the arm were `skipped` or `below-threshold`.

## 6. Privacy of the audit rows

```bash
grep -c "CANARY-R24-9F3A7B" /tmp/r24-*/tool-results.jsonl   # 0 in every file
grep -c "word1 word1 word1"  /tmp/r24-*/tool-results.jsonl   # 0 in every file
```

Eight audit files were checked and every count is zero: `/tmp/r24-headtail`, `/tmp/r24-invalid`,
`/tmp/r24-mainref`, `/tmp/r24-off`, `/tmp/r24-probe1`, `/tmp/r24-reference`, `/tmp/r24-summarise`, `/tmp/r24-webcheck`. The row key set is exactly
`["at","tool","sessionId","subagent","charsBefore","charsAfter","mode","spillPath"]`; no body text, no excerpt.

## 7. DevTools on separate instances (Erik's added requirement)

**Server.** Port 4774 was already bound when this verification began, by an Effect UI DevTools server started
**before every instance below**:

```
PID 82978  elapsed 13:04:49 at probe  (started 2026-11-29 ~20:04, i.e. ~13 h before every arm)
node node_modules/@effect/ui-devtools/dist/node/internal/bin.js --port 4774 --dispatch
```

`http://127.0.0.1:4774/` served the inspector and `http://127.0.0.1:4774/mcp` completed `initialize`
(`serverInfo: effect-ui-devtools 0.1.0`). I did **not** start a second server on 4774 — the port was taken;
the requirement's ordering (server up, with `--dispatch`, before the tested harness) holds and every
dispatch below was accepted, so the overlay was live.

**Fresh instance per arm** (own port, own plugin data dir, no reuse between arms; never the dev instance):

| Arm | Web port | `DSH_ROUTER_DATA_DIR` | Overlay | DevTools session |
|---|---|---|---|---|
| headTail | 49501 | `/tmp/r24-headtail` | `/tmp/r24-web-headtail.yml` | `mx2krbwl-k3` |
| reference | 49502 | `/tmp/r24-reference` | `/tmp/r24-web-reference.yml` | `mx2kwy88-k3` |
| off | 49503 | `/tmp/r24-off` | `/tmp/r24-web-off.yml` | `mx2kyd9w-k3` |

Each instance was `dsh --profile r24-web --patch <overlay> --no-open --port <port>` with that arm's data dir;
the overlay set `router.enabled: true`, `policy {subagentScope: remoteOnly, mainScope: remoteOnly, floorTps: 0,
mainModel: null}` and the arm's `prune.mode`. The token URL printed by the instance is not reproduced here
(it is a capability URL). The summarise fail-open arm was exercised headless only (no web instance); it is not
one of the three modes Erik named for a fresh instance.

**Page under test.** Playwright (chromium-1255, viewport **1440×900**), headless:
open the instance URL → `localStorage.routerDevtools = "1"` → reload → dismiss the preview notice →
click the **Router** sidebar entry → click the **Activity** tab → screenshot.
Captures (all 1440×900) in `docs/assets/runs/24-tool-result-pruning/devtools/`:

| Arm | Capture |
|---|---|
| headTail | `r24-headTail-router-overview-1440.png`, `r24-headTail-router-activity-1440.png`, `r24-headTail-router-activity-after-dispatch-1440.png` |
| reference | `r24-reference-router-overview-1440.png`, `r24-reference-router-activity-1440.png`, `r24-reference-router-activity-after-dispatch-1440.png` |
| off | `r24-off-router-overview-1440.png`, `r24-off-router-activity-1440.png`, `r24-off-router-activity-after-dispatch-1440.png` |

The Router page renders in every instance (tabs Overview/Models/Routing/Activity/Engine; the Overview sentence
shows the arm policy "Subagents can use remote models only / 0 tps / no model selected"), and the DevTools
overlay badge (entry count) is visible bottom-right.

**The loop (per arm, identical result).** Driver: `scripts/devtools-mcp-call.mjs` against
`http://127.0.0.1:4774/mcp`.

1. `get_state` (session `mx2krbwl-k3`, instance 0): `at: 3`, `policy {subagentScope: "remoteOnly",
   mainScope: "remoteOnly", floorTps: 0, mainModel: null, rev: 1}`, `models: 3` (deepseek-flash,
   deepseek-v4-pro, tensorfold/inkling-exl3), `saveError: null`.
2. `dispatch {"messages":[{"_tag":"CommittedScope","scope":"localOnly"}]}` →
   `{"result":{"outcomes":[{"_tag":"Updated","seq":4}],"applied":1,"of":1}}`.
3. `wait` → `{"result":{"settled":true,"last":10}}`.
4. `diff_state {"seq":6}` →
   `{"instance":0,"path":"/Overview","from":4,"to":6,"changes":[
   {"kind":"changed","path":["policy","subagentScope"],"before":"remoteOnly","after":"localOnly"},
   {"kind":"changed","path":["policy","rev"],"before":1,"after":2},
   {"kind":"changed","path":["pending"],"before":true,"after":false}]}`.

   `list_entries`: `Mounted(2), CommittedScope Update(4), SavePolicy started(5), PolicySaved Update(6),
   SavePolicy ended(7), AnnounceEditorState started(8), EditorStateAnnounced Update(9), ended(10)` — so the
   dispatch ran the component's **real** `SavePolicy` command and the server accepted the write (rev 1→2).

The same loop produced the same diff on `mx2kwy88-k3` (reference) and `mx2kyd9w-k3` (off). `list_sessions`
also showed one unrelated Overview session (`mx2f45do-k3`, policy `localAndRemote`/30, `staleAt
2026-11-29T22:35`, `saveError: "Could not reach the policy API"`) — that is a page from another (dev)
instance and was excluded; my instances' sessions are the ones with `saveError: null` and the arm policy.

**Did DevTools see the call the pruner touched? No — and it cannot.**

- DevTools logs the Router client's Effect UI message log: `Mounted`, `Update`/`CommittedScope`,
  `CommandStarted`/`CommandEnded`, `PolicySaved`, `EditorStateAnnounced`. There is no `tool/result`
  entry anywhere in it.
- The pruner runs in the **host** process on `tools/post-execute`, before `tool/result` is committed; the
  Effect UI log only receives client component messages. The arm's pruning evidence therefore exists only in
  the plugin's JSONL audit under `DSH_ROUTER_DATA_DIR` (§2–§5), not in the DevTools state.
- The **Activity tab** was opened and captured in every arm. It shows:
  `"No activity evidence yet — Decisions appear here once routing records a request. History is persisted in
  the ledger file and survives restarts."` and the footer `last 24 h · 0 rows · policy r1`. That is
  correct for these runs: routing is gated per session by `isRouted(...)` (session routing was never enabled
  in these fresh instances), the subagent that the pruner touched ran in the headless instance, and the
  pruner itself never writes a ledger row. So the loop above is the DevTools evidence, not a witness of the
  pruned call.

## 8. Extra finding — an invalid mode is not a field error

`/tmp/r24-invalid`, overlay `/tmp/r24-invalid.yml` with `prune.mode: bogus-mode`, same subagent task:

```json
{"at":"2026-11-30T01:20:56.419Z","tool":"read","sessionId":"f742b18f-2a1b-4aab-9589-593bc767b007","subagent":true,"charsBefore":51112,"charsAfter":51112,"mode":"off"}
```

No boot error, no warning on stderr, no rejection: `createToolResultPruner` coerces an unknown mode to
`off` (`MODES.includes(opts.mode) ? opts.mode : "off"`). R-24-06's "an invalid mode is a field error" is
contradicted by live behaviour.

## 9. Requirement verdicts (R-24-01..09)

| Req | Verdict | Evidence line |
|---|---|---|
| R-24-01 — inherited context measured before the first request | **not verified** | No spawn-time instrument exists. The audit rows are per tool result (`tool`, `sessionId`, `charsBefore/After`, `mode`) and carry no inherited size, token estimate or oMLX prefill time; e.g. `/tmp/r24-headtail/tool-results.jsonl` has only `subagent`/`read`/`wait_agent` rows. |
| R-24-02 — what a child inherits is bounded by the policy budget | **not verified** (mechanism mismatch) | The live rows show **append-time** pruning inside the child (`tools/post-execute`): the `headTail` row fires 1 s after the child's first `read` (`01:05:22Z`), not at spawn. The child's inherited prompt (system head + brief) is unchanged by the mode. DEC-24-02 chose spawn-time compaction and explicitly rejected "append-time tool-result pruning inside the running subagent"; the shipped mechanism is that rejected alternative. |
| R-24-03 — keeps what a child cannot re-derive and points at the rest | **not verified** (retention clause verified, "keeps" clause not) | Reference mode: pointer names the spill path + call id + session id and the spill file holds all 51,112 chars including the middle canary (§3) — the "points at the rest" half is real. But headTail silently drops the middle: recomputing the shipped `headTailReplacement` on the live 51,112-char spill body gives `charsAfter 14039`, `canaryAt 38821`, `canaryInRetained false` — matching the live `51112→14039` row. "Keeps what a child cannot re-derive" therefore does not hold for headTail, and nothing marks the drop. |
| R-24-04 — prefill at spawn drops and gates pass | **not verified** | Nothing measured: no inherited-token or first-token-prefill numbers were produced by these arms (and no oMLX timing exists — the arms ran on TensorFold because no remote/oMLX credential is present). The repo gates were not run by the verifier. |
| R-24-05 — summarise runs on the main agent's remote model, never local | **not verified** | The summariser uses `policy.mainModel` with no remote check; no row anywhere records the summariser's provider/model (the audit row has no such field, and these arms wrote no ledger rows at all). What *is* verified is fail-open: with `mainModel` pointed at a dead provider, rows are `summarise-unavailable`, charsAfter == charsBefore, and no local fallback occurred (§5). Spawn-time summarisation does not exist (see R-24-02). |
| R-24-06 — one active mode, switchable without restart; off does nothing and records it; invalid mode is a field error | **not verified** | `off`, `reference`, `headTail` and `summarise` were each selected live and each row names its mode; `off` leaves rows untouched and no spill is written (§4). But the mode is read from plugin config at **boot** — every arm needed its own process/patch (no restart-free switch) — and `mode: bogus-mode` coerced to `off` with no error (§8), contradicting the "invalid mode is a field error" clause. |
| R-24-07 — composition of the inherited head measured | **not verified** | Not implemented in this slice: no head decomposition or reducible/fixed marking exists; no measurement was produced. |
| R-24-08 — tools as index + gateway | **not verified** | Not implemented in this slice; nothing to exercise live. |
| R-24-09 — gateway feasibility on this DSH | **not verified** | No written feasibility answer was verified on the live surface; this is a research deliverable I could not test. |

Note: requirements 1, 2, 4, 5, 7, 8, 9 are not merely "untested by me" — the shipped pruner does not
implement them yet (run.json still lists S3 in progress and R-24-09 as "spike first"). What is genuinely
verified is the pruner's own five behaviours in §2–§6.

## 10. Limitations / what failed

- **No DeepSeek/oMLX credential in the launcher env.** `dsh headless` with the shipped default failed
  `MISSING_CREDENTIAL` for `deepseek-official`; oMLX `127.0.0.1:8000` demands an API key. Arms therefore ran
  on the local TensorFold endpoint (`127.0.0.1:8080`, `Bearer local`). This does not weaken the pruner
  evidence (host-side, model-agnostic) but it means no remote-model or oMLX-prefill behaviour was exercised.
- **DevTools server not started by me**: 4774 was already bound by the long-running `--dispatch` server
  (PID 82978). Starting a second one on the same port was impossible; the server still predates every tested
  instance and accepted every dispatch.
- **Activity tab could not show the pruned call** (§7): the pruner is host-side and the arms' session routing
  was never enabled, so the ledger has 0 rows. The DevTools loop itself (get_state → dispatch → wait →
  diff_state, session id + diff) is verified on all three fresh instances.
- The summarise fail-open arm had no web instance (headless only); Erik's fresh-instance-per-arm instruction
  named off/headTail/reference.
- The `read` tool caps a single result at ~51 KB, so the 298 KB fixture reaches the model as 51,112 chars.
  That is still > 2.5× the trigger and is the real body the pruner saw; the spill file is exactly that body.
- Screenshots were produced by headless Chromium at a 1440×900 viewport (device pixel ratio 1) against the
  live `dsh --profile r24-web` instances, not a static harness.

---

## 10. Live verification on mlx-serve (2026-12-01, lead + independent verifier)

TensorFold (:8090) was stopped, so the whole surface was re-verified against the mlx-serve
endpoint Erik has running: `http://127.0.0.1:11234/v1`, model
`Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw`, context 262,144, input text/image/video.
The `router-verify` profile now points there through a profile-layer provider named `mlx`
(`apiKeyEnv: MLX_API_KEY`, always exported as `local`); a `--patch` overlay still cannot
carry a provider (NO_ADAPTER, DEC-33-11).

Verifier of record for this round: `run24-verifier-mlx` (independent of the author).
Its full command log: `evidence/verification-live.md`, raw audit files in `evidence/live/`,
Router page captures in `evidence/web/`.

### 10.1 Gates (lead)

| Gate | Command | Result |
|---|---|---|
| Unit suite | `node --experimental-strip-types --test <all *.test.*>` | **467 tests, 465 pass, 2 skipped, 0 fail** |
| Typecheck source | `tsc -p tsconfig.json` | exit 0 |
| Typecheck tests | `tsc -p tsconfig.test.json` | exit 0 |
| Build id | `node scripts/build-id.mjs` | `599a2dfb…ce2f15` (unchanged by this round) |
| Client bundle | `node scripts/build-client.mjs` then md5 | byte-identical (`c9514468…`) |
| Single instance | `node scripts/check-single-instance.mjs` | ok |
| Run state | `node scripts/run-state.mjs runs/24…/run.json` | valid |
| Paper sync | `node scripts/paper-sync.mjs check runs/24…/run.json` | matches, 24 nodes |

The 2 skipped tests are the live-model guards that require the desktop profile's TensorFold
endpoint (still 8090, stopped); they are unrelated to run 24's behaviour.

### 10.2 Arms as real subagents — coding task (v10, lead)

`evidence/subagent-arms-v10.json`: 88,195-byte module, spec in the middle, 8 unit tests,
judged by the runner re-running the tests, not by trusting the child.

| Arm | Exit | Tests | Wall | Child calls | Pruned rows |
|---|---|---|---|---|---|
| off | 0 | **8/8** | 90 s | 24 | 0 |
| reference | 0 | **8/8** | 26 s | 13 | 0 |
| summarise | 0 | **8/8** | 30 s | 16 | 0 (`summarise-unavailable` — local main model, by design) |
| headTail | 0 | **8/8** | 91 s | 33 | 1 |

**Flake (F-24-11):** one earlier sweep returned `off` and `reference` with exit 1, empty
stdout and stderr, no child tools — the same silent failure previously seen once as
`flush on a closed handle`. The runner now retries up to three times and records
`attempts`; the final sweep needed zero retries.

### 10.3 Arms as real subagents — read task (v9, lead)

`evidence/subagent-arms-v9.json`: 100,140-byte fixture, canary and 14 KEY lines in the middle.

| Arm | Canary recovered | Child calls | Pruned | Note |
|---|---|---|---|---|
| off | **yes** | 3 | 0 | two capped reads + grep |
| reference | **no** | 4 | 1 (54,321 → 320) | the child read the pointer, re-read small ranges and never reached the canary |
| summarise | yes | 3 | 0 | `summarise-unavailable`, behaves as off |
| headTail | **yes** | 4 | 2 (54,321 → 14,039) | tail kept the canary |

This is the first live arm where a pruned mode *lost* a fact: reference is lossy by design and
this child did not refetch the body. It does not change the recommendation, but it makes
"reference requires an explicit refetch instruction in the brief" a measured requirement
rather than a caveat (F-24-12).

### 10.4 Independent verifier verdicts (run24-verifier-mlx)

| Item | Verdict |
|---|---|
| 1. Unit gates | **PASS** — 466 tests, 464 pass, 2 skipped, 0 fail (this was before the V-24-01 fix added the 467th) |
| 2. Pruner in real subagent sessions (off / reference / headTail) | **PASS** — 55,124-char read: off unchanged; reference 317 chars with a 55,124-byte spill whose sha256 equals the pre-prune body; headTail 14,039 = 10,000 + 39 marker + 4,000 |
| 3. Main-session guard | **PASS** — no subagent: `mode:"skipped"`, no spill dir |
| 4. Fail-open `mode: nonsense` | **PASS on fail-open, FAIL on observability** → V-24-01 |
| 5. UI regression (separate `dsh web` on 52390, CDP) | **PASS** — Router page 1440×900 and 390×844, `/api/router/health` 200, 0 console errors, no 390 overflow; captures in `evidence/web/` |

### 10.5 V-24-01 repaired and re-verified

Finding: an unknown `prune.mode` was coerced to `off` and the only trace was a
`ctx.logger.warn` that reaches no surface an operator can see.

Repair: the audit row itself now carries the request —
`{"mode":"off","invalidMode":true,"requestedMode":"nonsense"}` —
implemented in `packages/plugin/lib/tool-result-pruner.js` (audit builder) and covered by
`packages/plugin/lib/tool-result-pruner.test.js` ("an unknown mode records requestedMode and
invalidMode in the audit row").

Live proof after the repair (`mode: nonsense`, real subagent boot):

```
{"at":"2026-11-30T23:52:58.545Z","tool":"subagent","sessionId":"session-e3692fb9…","subagent":false,
 "charsBefore":24,"charsAfter":24,"mode":"off","invalidMode":true,"requestedMode":"nonsense"}
{"at":"2026-11-30T23:53:01.262Z","tool":"bash","sessionId":"d84952da…","subagent":true,
 "charsBefore":38,"charsAfter":38,"mode":"off","invalidMode":true,"requestedMode":"nonsense"}
```

### 10.6 What is still NOT verified

- **R-24-02 / R-24-04 (spawn-time bound and spawn prefill drop)**: not implemented and not
  measurable here. Everything above is append-time pruning inside a running child.
- **summarise on a local model**: still unreachable by design on this path (`summarise-unavailable`).
  The warm/lazy variant measured at 1,043 ms vs 3,736 ms remains a proposal (DEC-24-23/24).
- **The desktop app**: deliberately untouched; its profile still names TensorFold on 8090.

---

## 11. Spawn-time bound and spawn prefill — measured (2026-12-01)

Erik asked for R-24-02 and R-24-04 to be tested rather than assumed. The instrument is a
proxy on **:11235** in front of mlx-serve **:11234** that forwards every request and records
its `prompt_tokens` from the model's own SSE usage (`/tmp/llm-proxy.mjs`, log
`/tmp/llm-proxy.jsonl`). The router-verify profile was pointed at the proxy for the duration.

### 11.1 What a spawned child actually inherits

| Parent prompt | Mechanism | Child's first request | Messages | First-request latency |
|---|---|---|---|---|
| 7,296 tokens | `subagent` | **7,423 tokens** | 3 | 2,381 ms |
| 198,917 tokens | `subagent` | **7,423 tokens** | 3 | 2,425 ms |
| 12,377 tokens | `subagent` | **7,416 tokens** | 3 | 2,501 ms |
| 12,552 tokens | `subagent_fork` | **7,417 tokens** | 3 | 4,133 ms |

Evidence: `evidence/spawn-bound-v11.json`, `evidence/spawn-fork-v12.json`.

**The child's first request does not depend on the parent's size, and `subagent_fork` does not
behave differently.** What the child starts with is its own system prompt (2,760 chars), the
**tool catalogue (25,026 chars)** and the brief — 3 messages, no parent transcript.

The run's original premise — "a child inherits ~100k tokens at spawn" — was an assumption in the
brief. It is **falsified**: there is no inherited history to bound, so R-24-02 is **not
applicable** as written, and R-24-04 has **no drop available** at spawn.

### 11.2 What the spawn actually costs

- First request: 7.4k tokens, ~2.4 s on mlx-serve (≈ 3,000 tok/s for that size).
- **87% of it is tool schemas**: 25,026 of 28,715 characters. The system prompt + brief are ~13%.
- If spawn prefill is the goal, the lever is a **per-role tool subset**, not history (F-24-13).

### 11.3 Parent compaction observed live

The big-parent run grew the parent to 198,917 tokens and DSH's own compaction fired:
**198,917 → 28,661**, then continued at 59,163. That is E5 working — and it changed nothing for
the child, whose first request stayed 7,423 tokens.

### 11.4 Prefill rate is endpoint-specific

| Endpoint | Cold prefill |
|---|---|
| TensorFold (earlier) | ~2,000 tok/s |
| mlx-serve (measured now) | **4,153 tok/s** — 10,847 tokens in 2,612 ms |

The "seconds saved" figures in the Paper callouts were computed at 2,000 tok/s and have been
relabelled to the mlx-serve rate (F-24-14).

### 11.5 A runaway worth recording

A fork experiment against a ~199k-token parent did not terminate: 293 requests, 548 messages,
still running after 12 minutes, killed by hand (F-24-15). The minimal fork test (12.5k parent)
finished normally, so this is specific to a very large fork brief and is uninvestigated.

---

## 12. Do the strategies actually do anything in DSH? — session-level cost (v13)

Same coding task, same model (mlx-serve through the proxy), same brief; the only variable is
`router.prune.mode`. Every model request is recorded by the proxy with the model's own
`prompt_tokens` and `cached_tokens`. Each arm ran **three times**; the produced code was judged
by the runner re-running the 8 unit tests.

| Mode | Runs | Avg total prompt tokens | Avg **uncached** tokens | Avg peak prompt | Tests passed |
|---|---|---|---|---|---|
| off | 3 | **424,577** | 33,132 | 27,343 | 3/3 (8/8) |
| reference | 3 | **236,365 (−44%)** | **19,819 (−40%)** | 13,878 (−49%) | 3/3 (8/8) |
| headTail | 3 | 254,262 (−40%) | 21,074 (−36%) | 15,456 (−43%) | 3/3 (8/8) |

Per-run detail is in `evidence/dsh-session-cost-v13.json`. Uncached tokens are the part that
costs prefill; cached tokens are prefix reuse. The uncached figure for `off` is almost constant
(33,000 / 33,046 / 33,350) across runs, which is what makes the comparison usable.

**Wall time is not a result:** 24–123 s across all arms, driven by how many tokens the model
chose to generate. The token counts are the stable signal.

### What each strategy actually does

| Strategy | Verdict in DSH | Evidence |
|---|---|---|
| Append-time tool-result pruning (`reference`) | **Yes** — 44% fewer total prompt tokens, 40% fewer uncached, peak child context halved, correctness unchanged | v13 table above |
| `headTail` pruning | **Yes, slightly less** — 40% / 36%, peak −43%, keeps more raw text | v13 |
| DSH's own compaction (parent) | **Yes** — 198,917 → 28,661 observed live; keeps long sessions inside the window | §11.3 |
| Spawn-time inheritance bound | **Nothing to do** — child starts at 7,423 tokens at any parent size | §11.1 |
| Summarise on a local model | **Unavailable by design** on this path; the warm variant is a proposal only | §10.6 |
| Tool-catalogue trimming at spawn | **Untested, highest remaining lever** — 87% of the child's first prompt | §11.2 |
