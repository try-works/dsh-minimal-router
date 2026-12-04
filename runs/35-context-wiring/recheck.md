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
- **Second pass:** a later commit, `554f37f` (DEC-35-07 subtractive tool subset), was verified with
  the same harness and method; its findings are appended at the end ("Second pass — DEC-35-07").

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

---

# Second pass — DEC-35-07 subtractive tool subset (`554f37f`)

- Verified code: `554f37f` ("run 35: DEC-35-07 subtractive tool subset …", committed
  2026-12-04 23:26:41 +0800). HEAD; only `runs/35-context-wiring/recheck*` is new in the worktree.
- Verified at: 2026-12-04 23:26–23:30 +0800. Node v24.21.0. Same harness and method as the first
  pass: the shipped `packages/plugin/lib/index.js` booted in-process with a stub cordis context,
  every document a COPY of Erik's real `settings-pages.json` in a fresh temp dataDir. Erik's
  source file sha256 `9573451e…199` is identical before and after all runs.
- Command:

      node runs/35-context-wiring/recheck/r4-subtractive.mjs    # raw: recheck/out/r4-subtractive.json
      # 21/21 checks pass

- Gates: `recheck/out/gates-554f37f.txt` and `recheck/out/suite-554f37f.log`.

## Verdicts

| # | Item | Verdict |
|---|---|---|
| 1 | selection deselecting `bash` → exact allow set contains every mcp__paper__*/mcp__effect-ui-devtools__*/team_task_*/agent_teams name and not `bash` | **PASS** |
| 2 | selection listing all 11 page tools → 0 `restrict()` calls | **PASS** |
| 3 | Erik's real file → `{enabled:true, tools:[9]}` at rev 15, one warning; child keeps MCP/team, loses `skill` and `ask_user_question` | **PASS** (behavior exactly as stated); **judgement: not acceptable as the migrated live state** — see 3c |
| 4 | `enabled:false` → no call | **PASS** |
| 5 | both tsc configs + full suite | **PASS** — tsc 0+0; suite 908 tests / 901 pass / 5 fail / 2 skipped |

## 1. Selection that deselects `bash` — PASS

Copy at rev 15 with `toolSubset {enabled:true, tools:[all 11 page tools except bash]}`; boot
warnings 0; one child created against the harness's realistic inherited view (the 11 page tools +
Paper/DevTools MCP + the agent-team tools). The exact allow set passed to `restrict()`:

    ["read","write","edit","grep","glob","todo_write","working_directory","subagent",
     "skill","ask_user_question",
     "mcp__paper__get_basic_info","mcp__paper__create_artboard","mcp__paper__write_html",
     "mcp__effect-ui-devtools__list_sessions","mcp__effect-ui-devtools__get_state",
     "team_task_create","team_task_update","team_task_list","agent_teams"]

- contains every `mcp__paper__*`, `mcp__effect-ui-devtools__*`, `team_task_*` and `agent_teams`
  name of the inherited view;
- **does not contain `bash`**;
- equals the inherited view minus `bash` exactly — nothing else was removed.

## 2. All 11 page tools selected — PASS

Copy with `toolSubset {enabled:true, tools:[all 11 page tools]}`: **0 `restrict()` calls**, 0
warnings. The served `effective.subset` is `{supported:true, limitation:"…", applied:true}` —
"in force, removes nothing". The shipped default document (a fresh dataDir) is the same selection
and also makes **0** calls. So the old "default masks MCP/team" harm is gone.

## 3. Erik's real document — PASS on behavior, and the judgement

### 3a. Migration

Copy of the real file (rev 15, stored subset `[nine real + code_run, list_tools]`) booted:

- exactly one warning:

      router: removed 2 unknown tool ids from the saved tool subset: "code_run", "list_tools" -
      they name no DSH tool, so they are dropped and the rest of the saved selection is kept

- persisted document: `{"enabled": true, "tools": [read, write, edit, bash, grep, glob,
  todo_write, working_directory, subagent]}` at **rev 15** (unchanged); `prune` and `roles`
  deep-equal to the source; second boot 0 warnings and byte-identical (idempotent);
- served `effective.subset.applied: true`.

### 3b. The child (one `restrict` call)

    ["read","write","edit","bash","grep","glob","todo_write","working_directory","subagent",
     "mcp__paper__get_basic_info","mcp__paper__create_artboard","mcp__paper__write_html",
     "mcp__effect-ui-devtools__list_sessions","mcp__effect-ui-devtools__get_state",
     "team_task_create","team_task_update","team_task_list","agent_teams"]

- keeps every `mcp__paper__*`, `mcp__effect-ui-devtools__*`, `team_task_*` and `agent_teams`;
- loses exactly `skill` and `ask_user_question` — confirmed, and nothing else.

### 3c. Judgement: I do NOT consider this acceptable as the migrated live state

The subtractive mechanism is right and the critical Paper/MCP/team masking is fixed. The migration
outcome is a smaller version of the same class of problem:

1. **Erik never deselected `skill` or `ask_user_question`; they did not exist when the list was
   authored.** The page vocabulary before Run 35 S3 was exactly `[nine real, code_run, list_tools]`
   (git: `6e77c80:packages/domain/src/context-settings.ts`); `skill` and `ask_user_question` were
   added to the page in `db42e1c`. His rev-15 list (file written 18:31) selects every real page
   tool that existed. Reading "absent from a pre-existing list" as "deselected" turns "all tools
   that existed then" into "all tools that existed then, minus the two added since".
2. **The consequence is real**: every new subagent loses `skill` (the way a child loads a
   reference skill) and `ask_user_question`, while the only warning talks about
   `code_run`/`list_tools`. The page's effective block says `applied:true` and never names the
   removed page tools.
3. It is visible and reversible (the nine chips are on, `skill`/`ask_user_question` are off, a
   tick restores them), so it is not as dangerous as the old masking of MCP/team tools. But a
   silent capability loss on the first restart after the review is exactly the kind of thing this
   run exists to remove.

What I would do instead — any one of these closes it:

- **On migration, treat page tools that postdate the saved vocabulary as kept** (union the kept
  nine with the page tools that were not offered when the list was authored). Erik's file then
  migrates to all 11, which under subtraction is a no-op: **0 restrict calls**, and the user can
  still deselect deliberately on the page afterward. This also makes the migration honest: the
  shipped default is not silently overridden by a list that predates it.
- Or keep `disable on stale list` (the previous repair) for lists that predate the vocabulary, and
  use subtraction only for lists authored on the current page.
- Or, minimally, warn once at boot naming the page tools the migrated selection will now remove
  (`skill`, `ask_user_question`) and surface that list in `effective.subset`, so the loss is
  visible before a child is created.

None of these is a revert: the subtractive `resolveToolSubset` itself is correct and should stay.

## 4. `enabled:false` — PASS

Copy with `{enabled:false, tools:[nine]}`: **0 `restrict()` calls**, 0 warnings.

## 5. Gates — PASS

    node node_modules/typescript/bin/tsc -p tsconfig.json        # exit 0
    node node_modules/typescript/bin/tsc -p tsconfig.test.json   # exit 0

    node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)
    # exit 1
      tests 908
      suites 0
      pass 901
      fail 5
      cancelled 0
      skipped 2
      todo 0
      duration_ms 1258.542625

901 pass of 906 executed (908 − 2 skipped), matching the commit message's 901/906. The same five
external `scripts/model-config.test.mjs` tensorfold-provider failures as the first pass, same names
and cause; 554f37f touches no `scripts/` file (test file last changed by 6fc4c2a, Run 24).

## Extras measured (all pass)

- A stored list with no usable id (`[code_run, list_tools]`): migrates OFF with one "nothing else
  is left to select" warning and makes no call (the enabled-empty-list case).
- A hand-edited non-page id that is a live tool (`[read, mcp__paper__get_basic_info]`): one
  "not a page tool … it cannot select or remove anything" warning at spawn, and the id removes
  nothing (it stays in the allow set because it is inherited, not page).
- A deselected page tool the child does not inherit: 0 calls (nothing to remove — no borrowed
  names).

## Residuals after this pass

1. **The single residual: the migration drops `skill` and `ask_user_question` for Erik's file**
   (§3c). Everything else in DEC-35-07 verified cleanly. This is a one-line policy decision
   (widen the kept set on migration, or warn/name what the migrated selection removes) rather than
   a new mechanism.
2. **The running host still predates `554f37f`.** PID 15280 (started 17:08:19, ~6h18m before the
   commit) served this session's own tool calls 67 s after the commit as
   `{"mode":"off", …, "charsAfter":<same>}` with no `effectiveMode` — pre-35 code. Restart still
   required before any of this is live; `recheck/out/live-surface-554f37f.txt`.
3. **`applied:true` now means "the selection is in force", including "removes nothing".** The page
   must not read `applied` as "a restriction was applied"; worth one label check at UI review.
4. **The live restrictable set is still unobserved** (same as pass 1): the harness supplies the
   inherited view; DSH source and this session's own tool list agree that MCP/team/skill tools are
   inherited globals, but a live child's exact `restrictableNames` was not read.
5. The earlier F-35-01 harm is now bounded: a nine-valid-id file under subtraction removes only
   the page tools it does not select (here `skill`, `ask_user_question`) — MCP/team are safe. So
   the "feature itself" critical risk is resolved in direction; only the intent question in (1)
   remains.

---

# Final confirmation — DEC-35-09 migration widening (v35-final)

- Verified code: `42eefb3` ("run 35: DEC-35-09 - a pre-vocabulary saved selection is widened to
  every page tool on migration …", committed 2026-12-04 23:31:25 +0800). HEAD is `8bdc2bc`
  (2026-12-04 23:31:35, T1 card move only). `git diff HEAD -- packages scripts` is empty; the
  worktree is clean apart from this pass's untracked `recheck/final-*.mjs` and `recheck/out-final/`.
  `packages/plugin/lib/index.js` mtime 23:30:20, `build-id.js` 23:31.
- Verified at: 2026-12-04 23:31–23:35 +0800. Node v24.21.0
  (`/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`).
- Independence: I did not write Run 35, its repairs or DEC-35-09, and I did not edit
  `packages/**`, `scripts/**`, `docs/**` or `run.json`. I read both passes of this file and
  DEC-35-07/DEC-35-09 in `run.json`, then wrote my own harness
  (`recheck/final-harness.mjs`, `recheck/final-confirm.mjs`); I did not use the author's tests or
  the earlier verifiers' scripts as evidence. 27/27 harness checks pass
  (`recheck/out-final/final-confirm.json`).
- Method: the SHIPPED entry `packages/plugin/lib/index.js` (import of `apply`) is booted in-process
  against a stub cordis context (`tools`, `agents`, `llm`, `on`, `effect`, `inject` + stub
  `webServer`; no network). Every document under test is a COPY of Erik's real
  `~/.dsh/storages/dsh-local-router/settings-pages.json` in a fresh temp dataDir and the real
  GET route is driven. The real file was only read: sha256
  `9573451e34bd03a834ad442adb238bdf19ddbf711fe6487b908aeae49a2ab199`, 1374 bytes, mtime
  `2026-12-04 18:31:13 +0800` — identical before and after every run (harness checks S1/S2).
  No DSH process was started, stopped or restarted.

## Verdicts

| # | Item | Verdict |
|---|---|---|
| 1 | Erik's real shape (9 valid + `code_run` + `list_tools`, rev 15) → exactly the 11 `DEFAULT_TOOLS` on disk, rev 15, one warning naming both retired ids **and** the widening, 0 `restrict()`, child keeps every inherited global | **PASS** |
| 2 | Nine-id subset with no retired ids → not widened, file byte-identical, exactly one `restrict()` whose allow set drops only the unselected page tools and keeps every `mcp_*`/team name | **PASS** |
| 3 | Subset of only retired ids → `enabled:false`, `tools:[]`, 0 `restrict()` | **PASS** |
| 4 | Both tsc configs + full suite | **PASS** — tsc 0+0; suite 911 tests / 904 pass / 5 fail / 2 skipped |
| 5 | Can the running DSH serve this commit? | **NO — restart required** (PID 15280 started 17:08:19, 6 h 23 m before the 23:31:25 code commit) |

## 1. Erik's real shape — PASS

Command (PATH prefix on the node binary for every command):

    node runs/35-context-wiring/recheck/final-confirm.mjs
    # final-confirm.json: checks A1–A12, B1–B8, C1–C4, D1, S1–S2 = 27/27 pass

Copy at rev 15 with `context.toolSubset = {enabled:true, tools:[read, write, edit, bash, grep,
glob, todo_write, working_directory, subagent, code_run, list_tools]}` booted through the shipped
`apply()`:

- **On disk after boot** (read back, harness A1/A2/A3/A12):

      "toolSubset": { "enabled": true,
                      "tools": ["read","write","edit","bash","grep","glob","todo_write",
                                "working_directory","subagent","skill","ask_user_question"] }
      "rev": 15

  That is exactly `DEFAULT_TOOLS`, in the page's own order, with `enabled:true`; both retired ids
  are gone; `rev` is unchanged. A12 compares the whole persisted document with the original: the
  only difference is the toolSubset (prune, lazySummary, roles and rev are identical), so the
  widening did not disturb context/roles.
- **Warnings: exactly one** (A4–A6), and it names both retired ids and the widening:

      router: removed 2 unknown tool ids from the saved tool subset: "code_run", "list_tools" -
      they name no DSH tool, so they are dropped, and because the saved list predates the current
      page tools the selection was widened to every page tool instead of reading the missing ids
      as deselected

- **`agent/created`: 0 `restrict()` calls** (A7). A synthetic child whose inherited view is the
  20-name realistic global set was fired through the real handler; `restrictCalls` stayed empty,
  so nothing is masked. The child's inherited view contains every required name (A8):
  `skill`, `ask_user_question`, `mcp__paper__{get_basic_info,create_artboard,write_html}`,
  `mcp__effect-ui-devtools__{list_sessions,get_state}`, `team_task_{create,update,list}`,
  `agent_teams`, plus the nine real page tools. **No allow set was applied** (there is no
  `restrict` call to have one); the child keeps its full inherited set.
- **Served `effective.subset`** (A10): `{supported:true, limitation:"inherited global tools only;
  scoped tools stay visible; run_code cannot be named", applied:true}` — the selection is in force
  and removes nothing.
- **Idempotent** (A11): a second boot on the migrated copy emits **0 warnings** and leaves the file
  byte-identical (it is already valid, so no migration repeats). The widened document is stable.

## 2. Nine ids, no retired ids — PASS

Copy at rev 15 with `context.toolSubset = {enabled:true, tools:[read, write, edit, bash, grep,
glob, todo_write, working_directory, subagent]}`. Boot:

- **0 warnings** (B1), the stored selection is still exactly the nine ids (B3), and the file is
  **byte-identical** (B2: sha256 before = after, no rewrite, so no widening happened).
- **Exactly one `restrict()` call** (B4). The allow set passed to it is the inherited 20-name view
  minus exactly the two page tools the selection does not name — `skill` and
  `ask_user_question` — and nothing else (B5/B6):

      ["read","write","edit","bash","grep","glob","todo_write","working_directory","subagent",
       "mcp__paper__get_basic_info","mcp__paper__create_artboard","mcp__paper__write_html",
       "mcp__effect-ui-devtools__list_sessions","mcp__effect-ui-devtools__get_state",
       "team_task_create","team_task_update","team_task_list","agent_teams"]

  It still contains every `mcp__*` / `team_task_*` / `agent_teams` name (B7) and all nine selected
  page tools (B8). A deliberate narrowing over the current page vocabulary is therefore preserved
  exactly: only unselected page tools are dropped, MCP/team tools are never touched.

## 3. Only retired ids — PASS

Copy at rev 15 with `context.toolSubset = {enabled:true, tools:["code_run","list_tools"]}`:

- on disk: `{"enabled": false, "tools": []}` with `rev` still 15 (C1/C2);
- exactly one warning, ending "… nothing else is left to select, so the subset is now OFF
  (enabled:false); re-choose it in the Context tab" (C4);
- **0 `restrict()` calls** (C3). The disabled subset never reaches the mask.

## 4. Gates — PASS

Raw output: `recheck/out-final/gates.txt`.

    node node_modules/typescript/bin/tsc -p tsconfig.json        # exit 0
    node node_modules/typescript/bin/tsc -p tsconfig.test.json   # exit 0

    node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)
    # exit 1
      tests 911
      suites 0
      pass 904
      fail 5
      cancelled 0
      skipped 2
      todo 0
      duration_ms 1256.831875   (this run)

904 pass of 909 executed (911 tests − 2 skipped); 906 of 911 are not failing (904 pass + 2 skipped)
— the commit message's "906/911 (5 external)". The 5 failures are the same known external
`scripts/model-config.test.mjs` tensorfold-provider failures, all unrelated to this commit:

1. `the profile declares the tensorfold provider` (:32)
2. `every tensorfold model declares the fields DSH needs` (:40)
3. `the provider uses schema keys for reasoning, not thinking/reasoningEffort` (:98)
4. `every small-context model has a compaction policy that fits its window` (:163)
5. `flash-next maps schema LEVELs to values the endpoint supports` (:190)

Cause (unchanged): the desktop profile names `tensorfold` only as one model under an
`allowedModels` list (`~/.dsh/profiles/desktop/cordis.patch.yml:164`), not as an `llm-pi-ai`
providers-map entry, so the guard cannot resolve the provider ("tensorfold provider missing" /
"the llm-pi-ai providers map must contain a tensorfold entry"). `42eefb3` changes **0** files under
`scripts/` (`git show --name-only 42eefb3`); `model-config.test.mjs` was last changed by
`6fc4c2a` on 2026-11-30 (Run 24). The 2 skips are the same file's endpoint-dependent tests
("TensorFold is not reachable on 127.0.0.1:8090"). The commit does change
`packages/plugin/{lib/index.js,lib/settings-store.js,lib/index.test.js,lib/settings-store.test.js,
lib/build-id.js,client/index.js}` — all inside `packages/`, none in `scripts/`.

## 5. Live surface — NO, the running DSH cannot serve this commit

Evidence: `recheck/out-final/live-surface.txt`.

- http://127.0.0.1:58103 is served by **PID 15280, started Fri Dec 4 17:08:19 2026**
  (`lsof -nP -iTCP:58103 -sTCP:LISTEN`). Code commit `42eefb3` is 23:31:25 — the process is
  **6 h 23 m older** than the code. The desktop profile loads the plugin through a symlink
  (`~/.dsh/profiles/desktop/node_modules/@dsh-local-router/plugin -> …/packages/plugin`), so the
  process holds the pre-35 ESM modules loaded at start; nothing re-reads `lib/index.js` per request.
- Direct proof from the host's own writing: rows appended **after** the commit still carry the
  pre-35 shape — `{"at":"2026-12-04T15:34:05.331Z","tool":"run_code","sessionId":"3a317893-…",
  "subagent":true,"charsBefore":1319,"charsAfter":1319,"mode":"off"}` (23:34:05 +0800). The whole
  `tool-results.jsonl` has **0** rows with `effectiveMode` and **0** with `modeSource`. Post-35 code
  writes every row with `effectiveMode`+`trigger`+`modeSource`, and writes **no row at all** when
  the plan is disabled; so an existing row without those keys can only be the pre-35 hook.
- I did not restart or stop any process and did not start a dsh instance.

Consequence (derived, not observed): the first restart after this review will boot `42eefb3`, run
the migration on Erik's real file (one warning, subset becomes all 11, rev 15 kept), and from then
on enforce no mask for children. Until that restart none of this is live.

## Residuals

1. **The widening trigger is "any id the boot view does not know", not only the two retired page
   ids.** `migrationKnownTools` = live globals ∪ DEFAULT_TOOLS, and `migrateToolSubset` widens for
   *any* id it drops. I probed it (harness D1): a hand-edited copy with
   `["read","bash","tool_that_is_not_live_or_page"]` is migrated to
   `["read","bash",…all 11 page tools]` with one warning, i.e. the deliberate
   `read`+`bash` narrowing in that list is lost (fail-open: more tools, never fewer). This is
   consistent with DEC-35-09's "retired id ⇒ pre-vocabulary list" reading and with the code's own
   comment that a tool registered after the router applies is not in the boot view; it is bounded
   because the Context page can only save the 11 page ids, so it needs a hand-edited/other-client
   document. It is the one place where the new rule can discard an intentional selection rather
   than only adding tools.
2. **Live behavior is still unobserved.** The harness supplies the inherited view; the real
   `agent/created` dispatch, the real `restrict()` masking and the exact per-child
   `restrictableNames` were not read from a live child (same caveat as both earlier passes). Nor was
   it observed that a real boot's `ctx.tools.view()` returns a non-empty restrictable set at the
   moment `apply()` runs (the plugin declares `inject = ["tools", "agents", "llm"]`, so it should;
   if the view were empty, `migrationKnownTools` returns null and the old file would be left
   untouched with no warning). The restart in item 5 is what would make all of this observable.
3. **The migration rewrites the real file at next boot with no backup taken by the plugin** (the
   existing `settings-pages.json.bak-2026-12-03` predates it). It is deterministic and rev-safe,
   but the pre-migration list is not retained in the document.
4. **`effective.subset.applied:true` still means "the saved selection is in force"** (including
   "removes nothing"), not "a mask was applied" — carried over from the second pass; one label
   check at UI review.

**Single most important residual:** the widening is keyed on "unknown to the boot view" rather
than "retired page id", so a hand-edited narrow selection that happens to name a tool the boot
view has not registered yet is silently widened to all 11 page tools (harness D1) — the new rule
can still discard an intentional narrowing, though it fails toward more tools and cannot be
produced by the Context page itself. Everything the task asked for (items 1–4) passes; item 5 is
a restart condition, not a code defect.

## Evidence

- Harness: `runs/35-context-wiring/recheck/final-harness.mjs`, `final-confirm.mjs`.
- Raw: `runs/35-context-wiring/recheck/out-final/final-confirm.json` (27 checks + observed
  allow sets), `gates.txt`, `tsc-main.txt`, `tsc-test.txt`, `suite.log`, `live-surface.txt`.

