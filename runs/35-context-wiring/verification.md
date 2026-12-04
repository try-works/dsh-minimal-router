# Run 35 — independent verification (v35-verify)

- Verified code: `db42e1c` (run 35 S3: the Context page drives the runtime, 2026-12-04 22:57:53 +0800).
  `git diff --stat db42e1c HEAD -- packages scripts` is empty, so HEAD `c2b8f1d` (run page / Paper evidence only) tests the same code.
- Verified at: 2026-12-04 22:59–23:07 +0800. Node v24.21.0 (`/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`).
- Independence: I did not write Run 35 and did not edit `packages/**`, `scripts/**` or `docs/**`. Everything below was run against
  the shipped files. I added this file and the harness under `runs/35-context-wiring/verify/`.
- Method: every host check boots the SHIPPED plugin entry (`packages/plugin/lib/index.js`) through a stub cordis context
  (`tools`, `agents`, `llm`, `on`, `inject` plus a fake `webServer`, no network) and drives the real `tools/post-execute`,
  `agent/created` and `/api/router/settings/pages` handlers. The harness and its raw JSON output are in `verify/` and
  `verify/out/`; each section repeats its command. The author's own tests are used only as the gate run in item 6, never as
  evidence for items 1–5.
- "Boot" below means "apply(ctx) with a fresh temp dataDir", not a full `dsh` process. Why that matters is in
  "What I could not verify and why".

## Verdicts

| # | Item | Requirement | Verdict |
|---|---|---|---|
| 1 | PRUNER | document enabled/mode/trigger drive the hook; reference prunes; off/enabled:false does nothing; unsupported mode warns once and disables | **PARTIAL** — core all PASS; the "unknown mode" and "config fallback" acceptance edges do not hold through the shipped boot (1c/1d) |
| 2 | TOOL SUBSET | hook restricts a subagent to the real saved ids, ignores unknown ids with a warning, never restricts a main agent, never rejects creation | **PASS** |
| 3 | SUMMARISER | block enabled gives a summary plus summarised:true and the model; block disabled gives no model call and summarise-unavailable; throwing model keeps the original body | **PARTIAL** — enabled works only in prune mode `summary`; with the block disabled no row (and no summarise-unavailable) is written at all |
| 4 | EFFECTIVE BLOCK | served effective equals the document-derived truth and changes after a PUT | **PASS** (payload; browser rendering not live-verified) |
| 5 | MIGRATION | real settings document: retired ids dropped, one warning naming them, persisted rev unchanged | **PASS** |
| 6 | GATES | both tsc configs; full suite with the 5 known external failures named | **PASS** — tsc 0+0; suite 890 tests / 883 pass / 5 fail / 2 skipped |
| 7 | LIVE SURFACE | can the running DSH serve this code? | **NO — restart required.** The host predates the commit and is still writing pre-35 audit rows |

Mapping to the run requirements: 1 → R-35-01, 2 → R-35-02, 3 → R-35-03, 4 → R-35-04, 5 → R-35-04 / A-35-02 gap 2 (stored tool-id migration), 6 and 7 are the run's verification gates (R-35-01..04 do not own them; item 7 answers the run's "live verification" acceptance).

---

## 1. PRUNER — PARTIAL (core PASS)

Command (all sections use the PATH prefix on the node binary):

    cd runs/35-context-wiring/verify
    node s1-pruner.mjs          # raw output: verify/out/s1.json

### 1a. Document enabled/reference/auto vs config.prune enabled:false, mode:"off", trigger:"off" — PASS

Booted with a temp `settings-pages.json` holding
`prune {enabled:true, mode:"reference", trigger:"auto", trimAbove:20000, keepHead:10000, keepTail:4000, spill:true}`
and config `{prune:{enabled:false, mode:"off", trigger:"off"}}`. One subagent result of 30,008 chars through the real hook:

- decision `{kind:"accept"}`, body replaced by "[tool result pruned: reference]" plus "The full text is written to <path>";
- audit row (exact, one row):

      {"at":"2026-12-04T14:00:00.000Z","tool":"read","sessionId":"child-session-v35","subagent":true,
       "charsBefore":30008,"charsAfter":323,"mode":"reference",
       "spillPath":"<dataDir>/tool-results/read-6edb78043dab7f86.txt",
       "effectiveMode":"reference","trigger":"auto","modeSource":"document"}

- the spill file exists and is 30,008 bytes (the full body), so reference mode is honest about retention;
- zero warnings.

The document beat config's off, the row says mode "reference", effectiveMode "reference" and modeSource "document".

### 1b. Flip to enabled:false and to mode:off — PASS

- `enabled:false` through the real route (GET rev, PUT with if-match rev, then one more result through the hook): PUT 200; row
  count after the PUT is 0; the decision has no `content` (body untouched); the PUT response and the next GET both carry
  `effective.prune = {enabled:false, mode:"reference", trigger:"auto", reason:"the switch is off"}`. So a save applies
  without a restart, and the audit trail stops.
- `enabled:false` in a fresh boot: no replacement, 0 rows.
- `mode:"off"` (enabled true): no replacement, 0 rows; `effective.prune = {enabled:false, mode:"off", trigger:"auto", reason:""}`.
- `trigger:"off"`: no replacement, 0 rows. `trigger:"always"` replaces a 10-char result (row trigger "always") — see finding E.

### 1c. "Set mode to an unsupported value: ONE warning and disabled pruning" — PARTIAL

What is reachable through the shipped code:

- The document schema (`validateDocument`) accepts only reference, summary, off, so a PUT with `mode:"bogus-mode"` is refused:
  400 `{field:"context.prune.mode", message:"must be one of reference, summary, off"}`.
- Editing the file to `mode:"bogus-mode"` (rev 7) is rejected by the loader: the whole document is discarded, the served GET
  returns the DEFAULTS (rev 1, mode reference, trigger auto) and no warning about the mode is logged; the next subagent result
  is pruned with row mode "reference". The bad document was silently replaced by defaults that prune harder.
- The only unsupported value the runtime actually reaches is the page's summary mode when the inline summariser cannot run
  (`lazySummary.enabled:false` or no `ctx.llm.stream`). Two results in that state:

      rowCount: 0
      replacement: none for both results
      warning:  router: prune mode "summary" needs the inline summariser; enable the lazy-summary block or choose reference - the tool-result pruner is OFF

  Exactly one warning (not one per result), pruning disabled, `effective.prune = {enabled:false, mode:"off", reason:"summary needs the inline summariser — enable the lazy-summary block or choose reference"}`, `effective.summary.supported:false`.

So "one warning plus disabled pruning" holds for the reachable summary case; for a truly unknown mode string it does NOT warn and
does NOT disable — it replaces the document with defaults and keeps pruning. The unit-level `resolvePrunePlan` branch does
produce `router: unknown prune mode "bogus-mode" - the tool-result pruner is OFF`, but no boot path can deliver an unknown
mode to it (the store only ever holds a schema-valid document).

### 1d. "mode/trigger missing from the document means config.prune.mode is used" — FAIL

A document with `trigger` deleted (rev 9) and config `{prune:{enabled:true, mode:"off", trigger:"off"}}` boots as the DEFAULTS:
served rev 1, mode reference, trigger auto; the result is pruned with row mode "reference" and no warning. The loader refuses
the partial document and substitutes defaults before the store exists, so `config.prune.mode/trigger` is never consulted in the
shipped boot. The same holds for an unknown config mode (row modeSource "document", no warning). The fallback exists in
`resolvePrunePlan` and in the store unit tests, but no persisted document reaches it.

---

## 2. TOOL SUBSET — PASS

Command: `node s2-subset.mjs` (`verify/out/s2.json`), `node s2b-all-bogus.mjs` (`verify/out/s2b.json`).

### 2a. One real id plus one id the child cannot be restricted to — PASS

Saved subset `["read","bash"]`, synthetic subagent with `session.header.origin:"subagent"`, child view
`restrictableNames = Set(["read"])`:

- `restrict({allow:["read"]})` called once per spawn, in saved order; two spawns produced two calls of `{allow:["read"]}`;
- exactly one warning across both spawns: `router: the tool subset ignores "bash" - no such inherited global tool`;
- the handler returned `undefined` (the serial `agent/created` dispatch did not reject).

The literal retired-id path differs because boot migration runs first: a saved subset `["read","code_run"]` produces the boot
warning `router: removed 1 unknown tool id from the saved tool subset: "code_run" - they are not DSH tools`, the persisted
subset becomes `["read"]`, and the spawn then calls `restrict({allow:["read"]})` with no second warning.

### 2b. Main agent never restricted — PASS

`header.origin:"main"` and a header with no origin: 0 restrict calls, no warnings, handler returns `undefined`. A throwing
scoped service is not even touched for the main agent.

### 2c. All-bogus subset makes no call — PASS

- Persisted `["code_run","list_tools"]`: migration disables the block, persists `{enabled:false, tools:[]}`, and the spawn hook
  makes 0 calls (the only warning is the boot migration warning).
- A subset whose ids are all absent from the child's view (saved `["bash"]`, child view `["read"]`): 0 calls, plus exactly one
  warning `router: the saved tool subset names no inherited global tool, so the child keeps the harness default` (and the
  per-id ignored warning).

### 2d. Throwing restrict does not reject creation — PASS

Child view `["read"]`, subset `["read"]`, `restrict` throws `Error("scope exploded")`: the handler returned `undefined` (no
rejection, creation unaffected) and logged `router: the saved tool subset was not applied: scope exploded`. A missing scoped
tools service and a throwing `view()` likewise return `undefined` with their own warnings.

## 3. SUMMARISER — PARTIAL

Command: `node s3-summariser.mjs` (`verify/out/s3.json`), `node s6-coupling.mjs` (`verify/out/s6.json`).

### 3a. Enabled (with prune mode summary) gives a summary plus summarised:true and the model — PASS

Document `prune.mode:"summary"`, `lazySummary {enabled:true, model:"agent", reserve:4, perResult:1, identifiers:"index"}`,
stub stream yields "VERIFIED-CONDENSED", child current model `{provider:"deepseek-official", model:"child-v35-model"}`:

- body = "VERIFIED-CONDENSED" then a blank line then "Identifiers preserved: ID-1234";
- one `llm.stream` call with `{provider:"deepseek-official", model:"child-v35-model", maxTokens:4}` whose messages contain the body;
- row:

      {"mode":"summarise","effectiveMode":"summarise","trigger":"auto","modeSource":"document",
       "charsBefore":208,"charsAfter":50,"summarised":true,
       "summariser":{"provider":"deepseek-official","model":"child-v35-model"}}

- `identifiers:"drop"` yields exactly "VERIFIED-CONDENSED" (no index);
- `model:"local"` used the engine route the host advertises (`{provider:"engine", model:"local-v35"}`); `model:"remote"` used the
  policy main model (`{provider:"deepseek-official", model:"remote-v35"}` after a real `router_policy` write);
- `reserve:1000` with a 208-token-equivalent body: 0 calls, row `mode:"summarise-unavailable", summarySkipped:"below-reserve"`;
- `perResult:1` across two results in one turn: 1 call, second row `mode:"summarise-unavailable", summarySkipped:"per-result-limit"`.

### 3b. Block disabled: no model call, but no summarise-unavailable row — PARTIAL

With `lazySummary.enabled:false` and `prune.mode:"summary"` there are 0 model calls — good — but there is also no audit row at
all (`rowCount:0`), because the plan resolves the summary mode to unsupported and gates the whole hook off before the pruner can
record `summarise-unavailable`. The only warning is the summary-mode warning quoted in 1c, and the effective block says
`summary.supported:false`. So the literal "no model call and summarise-unavailable" is half true: no model call is true, but a
summarise-unavailable row does not exist in this state. Such rows only appear while the block is ON and the model fails or
returns nothing (3c), or the reserve/allowance skips it (3a).

### 3c. Throwing model keeps the original body — PASS

`llm.stream` throws `model unreachable`: the decision is `{kind:"accept"}`, `content === undefined` (the model-facing content is
the original 208-char body, charsAfter equals charsBefore), one row
`{"mode":"summarise-unavailable","effectiveMode":"summarise","summarised":false,"summarySkipped":"model-error: model unreachable"}`.
An empty stream yields the same shape with summarySkipped "empty-summary".

### 3d. The block is inert outside prune mode summary — the defect

With the block enabled and prune mode `reference` (exactly Erik's saved document) there are 0 model calls and the result is
pruned by reference; the served effective block still reports `summary:{supported:true, model:"agent"}`. Only changing
`prune.mode` to summary (one PUT) produces the call. The page's summary line ("per-result summary · model agent") does not say
the mode must be summary. This directly contradicts R-35-03 acceptance bullet "enabled=true + model=agent means the summariser
call happens for the first perResult results" under the saved/default document.

---

## 4. EFFECTIVE BLOCK — PASS

Command: `node s4-effective.mjs` (`verify/out/s4.json`). The effective fragment is what `GET /api/router/settings/pages` serves
(the real route handler mounted on the stub webServer; the stub `webCtx.get("connection")` returns undefined, so the route is
unauthenticated like the documented ROUTE_AUTH_LIMITATION path).

### 4a. Defaults: effective matches a truth I computed independently from the document — PASS

Document: prune happy path, subset enabled with the 11 default ids, lazysummary enabled with model agent, `ctx.llm.stream`
present. Served:

    "effective": {
      "prune":   {"enabled":true,  "mode":"reference", "trigger":"auto", "reason":""},
      "subset":  {"supported":true,"limitation":"inherited global tools only; scoped tools stay visible; run_code cannot be named","applied":true},
      "summary": {"supported":true,"model":"agent"}
    }

Equal to my document-derived expectation field for field (JSON string equality true).

### 4b. It changes after a PUT, and the runtime agrees — PASS

- PUT `prune.enabled=false` (if-match rev 1) gives 200 and rev 2, `effective.prune = {enabled:false, mode:"reference", trigger:"auto", reason:"the switch is off"}`;
  the next GET returns the same object; the next subagent result is not replaced and writes 0 rows.
- PUT `prune.mode:"summary"` with the block on and `trimAbove:100` gives 200, `effective.prune.mode:"summarise"` (the RUNTIME
  vocabulary) and `summary.supported:true`; the next result row is mode "summarise" with summarised true — page and runtime agree.
- PUT mode summary with the block off gives 200, `effective.prune = {enabled:false, mode:"off", reason:"summary needs the inline summariser — enable the lazy-summary block or choose reference"}`
  and `summary.supported:false`.
- PUT `prune.trigger:"off"` gives 200, `effective.prune = {enabled:false, mode:"reference", trigger:"off", reason:"trigger is off"}`.
- PUT subset off gives `subset.applied:false` (limitation still the exact sentence); PUT `{enabled:true, tools:["read"]}` gives
  `applied:true`.
- PUT subset `["read","code_run"]` is accepted (the schema allows any non-empty string), and `subset.applied` is still true
  because read is restrictable; the response does not say that code_run will be ignored. See finding F.

The UI consumes this block: `packages/plugin/client/RouterPage.ts:469–478` passes the served effective into SettingsPage and
`packages/ui/src/SettingsPages.ts:609–643` marks the source host/document/none; with no block the page falls back to its document
mirror and shows `EFFECTIVE_MISSING`. I did not see it render live (item 7).

---

## 5. MIGRATION — PASS

Command: `node s5-migration.mjs` (`verify/out/s5.json`). Source was Erik's real file, copied read-only:
`~/.dsh/storages/dsh-local-router/settings-pages.json` (sha256 9573451e34bd03a834ad442adb238bdf19ddbf711fe6487b908aeae49a2ab199,
mtime 2026-12-04T10:31:13Z). The source sha256 and mtime are identical before and after the run.

- Before: rev 15, subset `[read, write, edit, bash, grep, glob, todo_write, working_directory, subagent, code_run, list_tools]`.
- After: rev 15 (unchanged), subset `[read, write, edit, bash, grep, glob, todo_write, working_directory, subagent]` (9 ids);
  prune, lazySummary and roles are identical; code_run and list_tools are the only removals.
- Exactly one warning, naming both:

      router: removed 2 unknown tool ids from the saved tool subset: "code_run", "list_tools" - they are not DSH tools

- The served GET shows the cleaned subset at rev 15 with `effective.subset.applied:true`.
- A second boot on the migrated directory: zero warnings, byte-identical file (mtime same) — idempotent.
- An all-retired stored subset (`["code_run","list_tools"]`, rev 4) is persisted as `{enabled:false, tools:[]}` with the same rev
  and the same single warning, so an empty enabled subset is never enforced.
- With no live tool view the migration leaves the file untouched (empty known set means no knowledge means no edit).

The consequence I verified separately (`s7-real-subset.mjs`, `verify/out/s7.json`): the migrated 9-id subset is enforced on every
subagent, and against a realistic global view it masks `skill`, `ask_user_question`, every `mcp_*` tool (Paper included),
`team_task_create` and `agent_teams`. See the risk section.

---

## 6. GATES — PASS

All commands with `PATH=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH`.

- `node node_modules/typescript/bin/tsc -p tsconfig.json` gave exit 0.
- `node node_modules/typescript/bin/tsc -p tsconfig.test.json` gave exit 0.
- The full suite (`node --experimental-strip-types --test` over the sorted `find packages scripts -type f -name '*.test.*'` list)
  gave exit 1, exact summary at 23:06 (`verify/out/suite.log`):

      tests 890
      suites 0
      pass 883
      fail 5
      cancelled 0
      skipped 2
      todo 0
      duration_ms 1218.825916
      real 1.25 / user 12.26 / sys 3.18

  All 5 failures are the known external model-config guard, all in `scripts/model-config.test.mjs`, all failing with "tensorfold
  provider missing" because `~/.dsh/profiles/desktop/cordis.patch.yml` does not declare that provider (the file mentions
  tensorfold only in the allowedModels list). Names:
  1. the profile declares the tensorfold provider
  2. every tensorfold model declares the fields DSH needs
  3. the provider uses schema keys for reasoning, not thinking/reasoningEffort
  4. every small-context model has a compaction policy that fits its window
  5. flash-next maps schema LEVELs to values the endpoint supports

  They are unrelated to Run 35 (the test file was last changed in Run 24, `db42e1c` touches no `scripts/` file, and the cause is
  the machine profile). The 2 skips are the same file's endpoint-dependent tests (TensorFold not reachable on 127.0.0.1:8090).
  The suite count moved from 887/880/5/2 at 22:59 to 890/883/5/2 because commit `c2b8f1d` added Run 35 paper map/coverage/UI
  evidence that generates three more tests; the code is identical (the packages/scripts diff between db42e1c and HEAD is empty).

---

## 7. LIVE SURFACE — NO: the running DSH cannot serve this code yet

Evidence: `verify/out/live-surface.txt`.

- The GUI at http://127.0.0.1:58103 is served by PID 15280, started Fri Dec 4 17:08:19 2026.
- `db42e1c` was committed at 2026-12-04 22:57:53 +0800; the plugin files were last written 22:35–22:46. The host process is
  about 5h 49m older than the code.
- The desktop profile loads the plugin from the repo through a symlink
  (`~/.dsh/profiles/desktop/node_modules/@dsh-local-router/plugin -> /Users/erik/DEV/dsh-local-router/packages/plugin`), so the
  process holds the pre-22:35 ESM modules in memory; nothing re-reads `lib/index.js` at request time.
- Direct proof rather than inference: every tool result this session made is still appended by the running host as
  `{"mode":"off", "subagent":true}` with no `effectiveMode` or `modeSource` field (latest rows 2026-12-04T15:06:03Z; for example
  `{"at":"2026-12-04T15:06:03.859Z","tool":"run_code","sessionId":"be53b565-...","subagent":true,"charsBefore":283,"charsAfter":283,"mode":"off"}`).
  The new code can only write rows carrying `effectiveMode`, and with this document it would write mode "reference".
- The live settings route exists but is guarded by the DSH Connection service: a plain curl of
  http://127.0.0.1:58103/api/router/settings/pages returns 401 unauthorized, so the payload (including effective) cannot be read
  without the Connection token.
- The other hosts on this machine are also older: router-test profile processes started 18:14:46, 18:16:41 and 18:23:50
  (ports 52533, 52544, 52555).

What a restart would change (all derived from the code, not observed live):

1. The boot migration rewrites Erik's settings-pages.json: rev 15 kept, code_run and list_tools dropped, one warning logged.
2. The pruner starts running with the document's enabled/reference/auto — subagent tool results over 20,000 chars are replaced
   by a reference pointer with a spill path; rows start carrying effectiveMode/trigger/modeSource instead of mode "off".
   This is the first time reference pruning would actually be exercised on this install.
3. The saved 9-id subset becomes enforced on every newly created subagent (see the risk).
4. GET /api/router/settings/pages starts returning effective, and the Context tab renders the host block instead of its document
   mirror.
5. Lazy summaries still will not run, because Erik's saved prune mode is reference (finding 3d), even though the page reports
   summary.supported true.

No process was restarted or stopped, and no dsh instance was started.

---

## The single most important risk

The first subagent created after the restart will be restricted to Erik's saved 9-id subset, which masks `skill`, `ask_user_question`, every `mcp_*` tool (Paper MCP included) and the agent-team tools. Verified with a copy of the real document (s7-real-subset.mjs): the hook calls `restrict({allow:["read","write","edit","bash","grep","glob","todo_write","working_directory","subagent"]})` and the masked set includes every MCP/team/skill tool in the global view. No test exercises the real saved document, and the page shows the nine chips without saying that the Paper MCP disappears for subagents. This is the first live effect of the run and it is the one most likely to break the Run 34/35/36 agent workflows.

The two acceptance edges that should be repaired or explicitly accepted before Review are the lazy-summary switch being inert outside prune mode `summary` while the page reports `summary.supported` (3d), and an unknown mode in the stored document silently resetting the whole document to pruning defaults instead of warning and disabling (1c/1d).

## Additional adversarial findings

- **A. Unknown mode in the file silently discards the entire document.** mode "bogus-mode" (or any other schema violation)
  makes the loader serve defaults with no warning — rev, roles, subset and prune all reset — and the default pruner then prunes.
  "An unknown mode disables the pruner with a warning" is only true for summary without a summariser.
- **B. The config.prune fallback is unreachable.** A document that would need the fallback is refused wholesale, so defaults,
  not config.prune, decide; no boot path reads config.prune.mode/trigger/enabled for a value the document lacks (defaults always
  carry all three). resolvePrunePlan supports it; the loader prevents it.
- **C. The lazy-summary switch does nothing outside prune mode summary**, while the served effective block says
  summary.supported true and the page line says "per-result summary · model agent". Erik's saved document is exactly this shape.
  This is the inert-switch failure R-35-04 was meant to remove, reappearing between two blocks.
- **D. The stored subset will mask MCP/Paper/team tools from subagents after restart.** The migrated saved subset is
  [read, write, edit, bash, grep, glob, todo_write, working_directory, subagent]. Used as allow, that removes skill,
  ask_user_question, every mcp_* tool (Paper MCP included) and the agent-team tools from every subagent. The saved list predates
  enforcement; no test uses the real document.
- **E. trigger "always" can grow a result.** A 10-char result became a 331-char pointer (row charsBefore 10, charsAfter 331)
  because the reference pointer is longer than the body it replaces.
- **F. A PUT can re-introduce a non-restrictable id.** code_run is accepted by the document schema; subset.applied stays true if
  one other id is restrictable, and the response/effective block does not name the ignored id. Only the next spawn logs one
  warning; migration only runs at boot.
- **G. reserve is overloaded.** It is both a token floor for the body (below it nothing is sent) and maxTokens for the summary.
  With the default 4096 any result under about 16 KB is skipped, while the summary may be up to 4096 tokens. The page does not
  define the field, so the intent is unverified.

## Where the run's tests only match the code

- The "unknown mode" host test uses mode summary with the block off, not an unknown string, because the string branch is
  unreachable from a stored document. The run.json acceptance bullet "an unknown mode disables the pruner with a warning" is
  therefore covered by a test that cannot fail for the stated requirement.
- The summariser tests (and my checks) stub llm.stream; "a summary is produced" asserts the stub's own text. The request shape
  is plausible (the engine adapter serializes options.messages; the pi-ai adapter's textOnlyContext accepts plain user text
  messages), but no test or observation in this run executes a real model.
- The effective-block tests assert hardcoded expectations; I recomputed them from the document independently and they match, so
  this one is not merely self-consistent.
- The migration test in the repo uses a synthetic document; my run repeats it with Erik's real file, so that claim is real.
- The tool-subset tests use a synthetic agent view; the plugin calls view(agent) exactly as DSH's own tools.resolve does
  (dsh-tools view(scope), cited from the asar), and a real child's restrictable set is the inherited global tools — but the exact
  set on this machine is not observed.

## What I could not verify and why

1. **The new code running in a live DSH host.** That needs the desktop app restarted (explicitly out of scope) or another dsh
   profile; a new profile would load the repo plugin, but its default dataDir is Erik's real storage directory, so it would run
   the migration and start pruning against his real state. I would not do that unasked. Everything host-side above is the
   shipped plugin booted in-process with a stub cordis context.
2. **The browser rendering of the effective block.** The new client bundle is served by the host; without a restart I can
   neither load the new payload (401) nor see the page. UI claims are code inspection only.
3. **A real summariser model call** (real latency, credentials, adapter behaviour, the page's "about 0.6 s"). Stubs only.
4. **The exact live global tool names and scoped visibility.** The synthetic view is the 11 default ids plus a few unrelated
   global names and MCP/team names; DSH source confirms restrictableNames is inherited globals only and scoped registrations
   stay visible, but the real set on this machine is unverified.
5. **The real tools/post-execute pipeline ordering.** I invoked the registered hook with the documented (exec, result, next)
   shape and an accept decision; the DSH source (dsh-tools/lib/pipeline.js) is cited in the analysis, but I did not execute the
   real waterfall. The hook preserves additionalContexts when it replaces content; I did not exercise a decision object that
   carries other fields.
6. **The 409 conflict payload's effective block.** I exercised 200/400 only (the run's acceptance mentions GET/PUT/409).
7. **The real reserve/perResult intent and summary quality.** Finding G.
8. **Performance/latency and the client-bundle staleness question** (whether a page refresh would serve the new client against
   the old host, which is exactly the mismatch R-35-04 is meant to hide or surface).
