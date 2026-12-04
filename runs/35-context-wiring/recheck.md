# Run 35 — second independent verification (v35-recheck)

- Verified code: `0c8aa3c` ("run 35 repairs from independent verification (DEC-35-04/05/06)",
  committed 2026-12-04 23:13:56 +0800). `git diff --stat HEAD -- packages scripts` is empty
  (HEAD is 0c8aa3c); only `runs/35-context-wiring/recheck.md` and `recheck/` are new in the worktree.
- Verified at: 2026-12-04 23:14–23:22 +0800. Node v24.21.0
  (`/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`).
- Independence: the first verification is `runs/35-context-wiring/verification.md` (v35-verify);
  its author did not write this file. I did not write Run 35, did not write the repairs, and I
  did not edit `packages/**`, `scripts/**`, `docs/**` or `run.json`. I read the plugin's boot
  contract and wrote my own harness (`recheck/harness.mjs`) and scenarios; I did not reuse the
  author's tests or the first verifier's scripts as evidence.
- Method: every check below boots the SHIPPED entry `packages/plugin/lib/index.js` (import of
  `apply`) against a stub cordis context (`tools`, `agents`, `llm`, `on`, `inject` plus a stub
  `webServer`; no network, no dsh process) and drives the real `apply()`, `tools/post-execute`,
  `agent/created` and the real `GET /api/router/settings/pages` handler. Every document under
  test is a COPY of Erik's real `~/.dsh/storages/dsh-local-router/settings-pages.json` in a fresh
  temp dataDir; the source file is read-only here (sha256 9573451e…199, mtime 2026-12-04T10:31:13Z,
  identical before and after all runs).
- Evidence: `recheck/out/r1-subset.json`, `r2-unknown-mode.json`, `r3-kept-smaller.json`,
  `gates.txt`, `suite.log`, `live-surface.txt`; harness and scenarios in `recheck/`.

## Verdicts

| # | Repair | Requirement (as specified for this pass) | Verdict |
|---|---|---|---|
| 1 | DEC-35-04 | legacy subset DISABLED not narrowed; one warning; persisted `{enabled:false,tools:[]}`; rev/prune/roles intact; 0 restrict() on `agent/created`; a valid subset is still enforced | **PASS** — all checks; F-35-01 residual is real and judged below |
| 2 | DEC-35-05 | unknown mode keeps the document (same rev), one warning, pruning off, `effective.prune.reason` exactly `unknown mode bogus-mode`, 0 audit rows; unknown mode + another invalid field still falls back to defaults | **PASS** |
| 3 | DEC-35-06 | trigger `always` + 10-char body: no replacement, row kind `kept-smaller`, `charsAfter` = body length, `attemptedCharsAfter` recorded; 4000-char reference body: real reduction, no kind | **PASS** |
| 4 | GATES | both tsc configs, full suite, 5 known external failures named | **PASS** — tsc 0+0; suite 900 tests / 893 pass / 5 fail / 2 skipped |
| 5 | LIVE SURFACE | can the running DSH serve this code? | **NO — restart required** |

---

## 1. DEC-35-04 — PASS

Command (from the repo root; PATH prefix on the node binary for every command below):

    node runs/35-context-wiring/recheck/r1-subset.mjs      # raw: recheck/out/r1-subset.json

### 1a. Erik's real document, copied, booted through the shipped entry

Source: `~/.dsh/storages/dsh-local-router/settings-pages.json` (sha256 `9573451e…199`, rev 15,
subset `[read, write, edit, bash, grep, glob, todo_write, working_directory, subagent, code_run, list_tools]`).

Boot output:

- exactly one warning:

      router: removed 2 unknown tool ids from the saved tool subset: "code_run", "list_tools" - the saved list
      predates the current DSH tool inventory, so the subset is now OFF (enabled:false) until it is re-chosen
      in the Context tab

- the persisted file on the booted copy, read back after boot:

      "toolSubset": { "enabled": false, "tools": [] }
      "rev": 15                       (source rev, unchanged)
      "prune": {enabled:true, mode:"reference", trigger:"auto", trimAbove:20000, keepHead:10000, keepTail:4000, spill:true}   (deep-equal to source)
      "roles": l1/l2/l3/advisor                                                                                                 (deep-equal to source)

- the real GET route serves `effective.subset = {supported:true, limitation:"inherited global tools only; scoped tools stay visible; run_code cannot be named", applied:false}`.
- two real `agent/created` dispatches with a subagent whose view holds the host's global tools
  (read…subagent, `skill`, `ask_user_question`, `mcp__paper__{get_basic_info,create_artboard,write_html}`,
  `mcp__effect-ui-devtools__{list_sessions,get_state}`, `team_task_{create,update,list}`, `agent_teams`):
  **0 `restrict()` calls**, and the warning count stays 1. Nothing is masked, so the child keeps
  `skill`, `ask_user_question`, every `mcp_*` tool and the agent-team tools.
- a second boot on the migrated copy: **0 warnings, byte-identical file** (idempotent).
- Erik's source file: sha256 and mtime identical after the run.

### 1b. An already-valid subset is still enforced (not disabled)

Copy at rev 15 with `context.toolSubset = {enabled:true, tools:["read","bash"]}` (no retired ids):

- boot warnings: **0**;
- one `restrict` call: `{allow:["read","bash"]}`;
- a second child whose view lacks `bash`: `{allow:["read"]}` plus exactly one
  `router: the tool subset ignores "bash" - no such inherited global tool`. So the allow list
  names only ids that exist for that child.

### 1c. Residual F-35-01 — a file already narrowed to the nine valid ids

Copy at rev 15 with `context.toolSubset = {enabled:true, tools:[read, write, edit, bash, grep, glob,
todo_write, working_directory, subagent]}` (the nine ids an earlier narrowing would leave):

- boot warnings: **0** — the migration is silent because every id is a real DSH/page tool; the file
  is left untouched;
- one `restrict` call: `{allow:[nine ids]}`;
- masked from that child: `skill`, `ask_user_question`, `mcp__paper__get_basic_info`,
  `mcp__paper__create_artboard`, `mcp__paper__write_html`, `mcp__effect-ui-devtools__list_sessions`,
  `mcp__effect-ui-devtools__get_state`, `team_task_create`, `team_task_update`, `team_task_list`,
  `agent_teams` (11 tools in this view).

**Judgement: needs a wider rule; do not accept it as-is.** Reasons, in order of weight:

1. `tools.restrict({allow})` is DSH's own "global-tool mask: `allow` (keep only)" (dsh-tools
   `lib/index.js`, doc comment on `restrict()`, read from the installed asar), and `view(scope)`
   makes every **inherited** global restrictable (own scoped registrations are added to
   `visible`/`knownNames` but not to `restrictableNames`). The agent/created payload is
   `{ agent }` (dsh-agent `lib/index.js`, `announce()`), and dsh-subagent's own child creation
   calls `childCtx.tools.restrict(...)` (`types/child-agent.js`), i.e. a real child agent does
   have a scoped tools service (the live observation is in "not proven"). An allow-list of page
   ids therefore hides every MCP/team tool, with no warning
   at boot or spawn and no field in the served effective block that names what is hidden.
   The Paper and Effect UI DevTools servers are declared as profile-level
   `@deepseek-ai/dsh-mcp-client` instances (`~/.dsh/profiles/desktop/cordis.patch.yml` lines
   193–208), and mcp-client registers its tools on `ctx.tools` (`lib/types/tools.js`); only
   agent-scoped MCP instances bind to an agent scope, so these are inherited globals eligible
   for the mask. Their `mcp__paper__*` / `mcp__effect-ui-devtools__*` names are exactly what
   this session (a subagent) can see today.
2. The page can only offer the 11 page ids (packages/ui/src/SettingsPages.ts `KNOWN_TOOLS`), so
   **any** re-chosen enabled subset from the UI hides `mcp_*` and the agent-team tools — the page
   never shows them, so the user cannot keep them. This is not limited to stale files.
3. The shipped default is the same shape: an empty dataDir boots `toolSubset {enabled:true,
   tools:[…11 page ids]}` and the first subagent gets `restrict({allow:[11]})`, masking all
   MCP/team tools (measured: `recheck/out/r1-subset.json`, section D). That means a fresh profile,
   or a reset document, reproduces finding D by default.
4. For Erik's actual file the repair removes the danger completely (the subset is now OFF), so
   this is not a blocker for *this* document — it is a rule that is only safe until someone
   re-enables the switch.

A wider rule that would actually be safe: make the subset a mask over the page's own vocabulary
only — `allow = (inherited global names) \ (pageTools \ selected)` — so deselecting a page tool
masks that tool, and tools the page never offered (MCP, team, `skill`/`ask_user_question` if not
selected) are never touched. If allow-list semantics are kept, then at minimum: default the
subset to `enabled:false`, refuse to persist an enabled subset that hides a non-page global tool,
and/or warn once per spawn naming the hidden set (and carry it in `effective.subset`). The
F-35-01 text itself proposes "disable when the saved subset excludes every mcp_*/team/skill
tool"; that heuristic would flag the nine-id case, but it is blunt: it would also disable a
deliberately narrow subset such as `[read,bash]` (verified in §1b as legitimately enforced), so
the feature would stop working precisely when a user narrows it on purpose. The mask-over-page-tools
rule is the version that cannot hide a tool the user was never shown.

---

## 2. DEC-35-05 — PASS

Command:

    node runs/35-context-wiring/recheck/r2-unknown-mode.mjs   # raw: recheck/out/r2-unknown-mode.json

Copy at rev 15 with a valid subset `[read,bash]` and `context.prune.mode = "bogus-mode"`
(a valid document otherwise, so no migration runs and the two repairs are not conflated). Boot:

- warning, exactly one (also still one after three 30,000-char subagent results):

      router: unknown prune mode "bogus-mode" - the tool-result pruner is OFF

- the document is kept: on disk `rev: 15`, `mode: "bogus-mode"`, and the file is **byte-identical**
  before and after boot (nothing was persisted, nothing fell back to defaults);
- served by the real GET route:

      "effective": { "prune": { "enabled": false, "mode": "off", "trigger": "auto",
                                "reason": "unknown mode bogus-mode" }, … }

  `reason` is exactly `unknown mode bogus-mode`; roles and `trimAbove`/lazySummary are the stored ones;
- three 30,000-char subagent results: **0 audit rows, 0 replacements** (pruning off), still one warning.

Unknown mode **plus** a genuinely invalid field (`prune.trigger:"sometimes"`, rev 9): the loader
falls back to defaults — 0 warnings, served `rev 1`, `mode "reference"`, `effective.prune =
{enabled:true, mode:"reference", trigger:"auto", reason:""}` — and the default reference pruner
then really runs on a 30,000-char result (1 row, mode `reference`). So the fallback is still the
whole-document fallback, exactly as the repair contract says.

---

## 3. DEC-35-06 — PASS

Command:

    node runs/35-context-wiring/recheck/r3-kept-smaller.mjs    # raw: recheck/out/r3-kept-smaller.json

### 3a. trigger `always`, 10-character body

Document copy: `mode reference, trigger always, trimAbove 20000`. One subagent result `"0123456789"`:

- decision `{"kind":"accept"}` with **no `content`** — the body is not replaced;
- the audit row:

      {"charsBefore":10, "charsAfter":10, "mode":"reference", "kind":"kept-smaller",
       "attemptedCharsAfter":337, "effectiveMode":"reference", "trigger":"always", "modeSource":"document", …}

  `charsAfter` equals the body length (10); `attemptedCharsAfter` records the 337-char pointer that
  was refused. (Nit: the 10-char body is still spilled to disk for the pointer that is then
  discarded, so the row carries a `spillPath` pointing at 10 bytes — harmless, slightly wasteful.)

### 3b. 4,000-character body, reference mode

Document copy: `mode reference, trigger auto, trimAbove 1000` (so a 4,000-char body is over the
threshold). One subagent result of 4,000 chars:

- replaced: the model-facing body is the 339-char reference pointer
  (`[tool result pruned: reference]` then "read produced a 4000-character result…"), and the
  spill file exists and is exactly 4,000 bytes;
- the row: `{"charsBefore":4000,"charsAfter":339,"mode":"reference", spillPath:…}` — **no `kind` key**.

---

## 4. GATES — PASS

All with the same PATH prefix; raw output in `recheck/out/gates.txt` and `recheck/out/suite.log`.

    node node_modules/typescript/bin/tsc -p tsconfig.json        # exit 0
    node node_modules/typescript/bin/tsc -p tsconfig.test.json   # exit 0

    node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)
    # exit 1
      tests 900
      suites 0
      pass 893
      fail 5
      cancelled 0
      skipped 2
      todo 0
      duration_ms 1235.78875

The 5 failures are all in `scripts/model-config.test.mjs` and are unrelated to Run 35:

1. the profile declares the tensorfold provider (:32)
2. every tensorfold model declares the fields DSH needs (:40)
3. the provider uses schema keys for reasoning, not thinking/reasoningEffort (:98)
4. every small-context model has a compaction policy that fits its window (:163)
5. flash-next maps schema LEVELs to values the endpoint supports (:190)

Cause: `~/.dsh/profiles/desktop/cordis.patch.yml` mentions `tensorfold` only as a model entry
under an allowedModels list (line 164), not as an `llm-pi-ai` providers-map entry, so the guard
cannot find the provider ("tensorfold provider missing"). 0c8aa3c touches no `scripts/` file
(`git show --name-only 0c8aa3c` = packages/plugin/** + run.json); the test file was last changed by
6fc4c2a on 2026-11-30 (Run 24). The 2 skips are the same file's endpoint-dependent tests:
"every model the endpoint serves is configured, including flash-next" and "declared input
modalities match what the endpoint enforces", both annotated "TensorFold is not reachable on
127.0.0.1:8090".

The 893/898 in the commit message matches: 893 pass of 898 executed (900 tests − 2 skipped).

---

## 5. LIVE SURFACE — NO, the running DSH cannot serve 0c8aa3c yet

Evidence: `recheck/out/live-surface.txt`.

- The GUI at http://127.0.0.1:58103 is served by **PID 15280, started Fri Dec 4 17:08:19 2026**
  (`lsof -nP -iTCP:58103` → DeepSeek 15280 LISTEN).
- `0c8aa3c` was committed 2026-12-04 23:13:56 +0800; the plugin files were written 23:12–23:13.
  The host is ~6h05m older than the code.
- The desktop profile loads the plugin through a symlink
  (`~/.dsh/profiles/desktop/node_modules/@dsh-local-router/plugin -> …/packages/plugin`), so the
  process holds the pre-35 ESM modules from start; nothing re-reads `lib/index.js` per request.
- Direct proof, not inference: my own tool calls were appended by the running host **after** the
  commit with the pre-35 row shape —
  `{"at":"2026-12-04T15:16:54.633Z","tool":"run_code","sessionId":"78691399-…","subagent":true,"charsBefore":1030,"charsAfter":1030,"mode":"off"}`
  (23:16:54 +0800). Post-35 code never writes `mode:"off"` here: the new hook returns before
  writing when the plan is disabled, and with this document it would write `effectiveMode
  "reference"`/`modeSource "document"`.
- I did not restart or stop any process and did not start a dsh instance.

What a restart would do (still derived, not observed): run the boot migration on Erik's real file
(one warning, subset `{enabled:false,tools:[]}`, rev 15 kept), start reference pruning with
`trimAbove 20000`, serve `effective` to the Context tab, and enforce no tool subset on children.
The repair cannot be observed live until then.

---

## What is still not proven

1. **The new code in a live DSH host.** That needs a restart (out of scope). All host-side claims
   above are the shipped `lib/index.js` booted in-process with a stub context; the real waterfall
   ordering, the real `agent/created` dispatch and the real masking effect are unobserved. I did
   read DSH's installed sources (asar) to confirm the contract the harness assumes: `agent/created`
   is emitted as `{ agent }`, `agent.ctx` has a scoped tools service, `restrict()` is an
   allow-list over inherited globals and throws on unknown names, and dsh-subagent itself uses
   `childCtx.tools.restrict`.
2. **The exact live restrictable set.** The harness supplies a realistic global view (the page's
   11 ids + Paper/DevTools MCP + team tools). My own subagent session does have `skill`,
   `ask_user_question`, `mcp__paper__*` and `team_task_*` today, which is why the mask matters,
   but the exact `restrictableNames` set on this install and in a child scope was not observed.
   The profile places the MCP clients at profile level (global instances), which is why the view
   treats their tools as inherited globals, but that scope resolution was read from DSH source,
   not observed in a live child.
3. **The browser rendering** of `reason:"unknown mode bogus-mode"`, of a disabled subset, and of
   the hidden-tools situation — no live page (401/restart).
4. **The rest of Run 35** (the lazy-summary inertness, F-35-01's UI surfacing, real summariser
   model calls) — this pass verified only the three repairs.
5. **Rev-safety under a concurrent write**: the migration persists only while the on-disk rev still
   matches; I did not race it with a live PUT.
6. **PUT/409 paths** for the new state — only GET and boot were used here (the first verifier
   exercised 200/400 PUTs).

## The single most important residual risk

The tool-subset rule is still an allow-list over **all** inherited globals. The repair is right
for the one document that names a retired id (Erik's file is now disabled), but a schema-valid
subset — including the shipped default `{enabled:true, tools:[11 page ids]}` on any fresh profile,
and any re-enabling from the Context tab — silently masks `skill`, `ask_user_question`, every
`mcp_*` tool (Paper included) and the agent-team tools from every child, with no warning and no
served field that names them. That is finding D / F-35-01 moving from "stale file" to "the feature
itself"; it needs the wider rule described in §1c before the subset is considered safe beyond
Erik's current document.
