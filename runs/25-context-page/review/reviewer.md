# Run 25 — 25-context-page · FINAL independent review

Reviewer: **reviewer** (not the author, not the verifier). Tree frozen at HEAD
`0b2394f`, build id `4a6f4856…`, scope `git diff ae2d013..HEAD -- packages/` plus
the tests, `run.json`, `analysis/profile-write.md` and the committed captures.
I did not run the UI harness (the verifier owns it) and did not modify
implementation code.

Paper contract re-read this session: **14 · Context — spec** (`12L4-0`) and
**13 · Roles — spec** (`12L3-0`). The binding columns and acceptance are
unchanged; the run's own record (DEC-25-09/10/11, F-25-06) and the analysis are
the proposed corrections, not yet the contract.

---

## Verdict: **CHANGES REQUESTED**

The wave-2 blockers are genuinely repaired and the gates are green. BLK-1 is
fixed: the served document carries the host window and catalogue, the client
passes the window at the production mount, and the committed acceptance capture
shows the prune block **enabled with real values** inside the dialog whose
background reports oMLX. The storage-500, disabled-switch, Cancel and L1-floor
items are fixed with tests.

Three things still block:

1. **The catalogue fix breaks every Save against the real engine catalogue.**
   The host validates role chains against the **engine-only** model list
   (`packages/plugin/lib/index.js:93,290-307`), while the document's own defaults
   and legitimate role models include remote/TensorFold ids and the live engine
   serves one local model. A Context-only PUT with the live catalogue returns
   **400 `roles.l1.model` "not in the catalogue"** (probe below), and the page
   cannot select the catalogue model because its options are still the hard-coded
   three. So on the shipped instance no Save succeeds; the final harness never
   clicked Save (its interaction is toggle → dirty → Reset only).
2. **Acceptance #2 is not met, and the corrected binding is not an approved
   contract.** The controls do not write the fields spec 13 names
   (`dsh.agents.<role>.*`, `policy.roles.<role>.floorTps`); `DEC-25-10` is
   recorded as "lead, pending Erik's approval", `F-25-06` says the spec
   correction "awaits Erik's approval", and `DEC-25-09` (Erik, 2026-12-02)
   explicitly orders "implement the DSH agent-profile write ... instead of
   recording a scope cut". The run's own `nextAction` still says "BLK-3:
   implement the DSH agent-profile write ... from DEC-25-09". _Plainly: the
   corrected binding does **not** meet acceptance #2 as written._
3. **Even under the corrected binding, three of the four role blocks are not
   fully effective.** `roles.l1.model`/`.fallbacks[]` are never applied
   (`rolePlanFor` returns null for L1); the whole Advisor block is stored only
   (`roleOf` is depth-based and the routing test explicitly asserts an advisor
   preset is `l2`); the L3 `active` switch only chooses the global model path,
   it does not "remove L3 from spawning" (spec 13 card 03) and no `maxDepth`
   write or `tools/pre-execute` gate exists, although DEC-25-10 describes it as
   "mapped to `subagent.maxDepth`". `docs/DSH-UI.md:178-181` claims the
   Advisor floor/active effects that the code does not implement.

---

## Gates (re-run by me at `0b2394f`)

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0 errors** |
| `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | **606 tests, 604 pass, 0 fail, 2 skipped** |
| `node scripts/paper-sync.mjs check runs/25-context-page/run.json` | **paper matches run.json (45 nodes)** |
| `node scripts/run-state.mjs runs/25-context-page/run.json` | **valid** (S4 in progress, S6/S7 pending) |

Node: `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`.
The 2 skips are the unrelated `scripts/model-config.test.mjs` TensorFold checks.

---

## Confirmed fixed since wave 2

| Prior | Status | Evidence |
|---|---|---|
| BLK-1 prune permanently disabled | **fixed** | `client/index.ts:69-76` passes `windowTokens` from the served doc (bundle `index.js:68427`); the live acceptance capture shows prune enabled with reference/auto/20000/10000/4000/spill and no "window unknown" note; `windowTokens` is host-derived, read-only, stripped on load, and a PUT naming it is 400 (`settings-store.js:265-276`, `settings-route.js:15`; `settings-store.test.js`, `settings-route.test.js`) |
| BLK-2 catalogue rule absent | **partly fixed** (host rule exists; see BLK-1 above for the scope bug) | `validateRoles` receives the catalogue at write time (`settings-store.js:245-252,366-370`); tests `settings-store.test.js:302-343,399-408`, `settings-budget.test.js:281-334` |
| storage 200/Saved lie | **fixed** | persist-before-commit (`settings-store.js:376-392`); route 500 field `storage` (`settings-route.js:35-38`); tests `settings-budget.test.js:357-380`; document/rev stay put |
| disabled switch could toggle | **fixed** | `switchDisabled` used by both view and update (`SettingsPages.ts:264-265,296,358`); tests `SettingsPages.scene.test.ts:145-165` |
| Cancel erased an applied edit | **fixed** | open-time snapshot (`SettingsPages.ts:236-237,332-339`); test `SettingsPages.test.ts:148-166`, scene 167-182 |
| L1 floor editable / routing conflict | **fixed** per DEC-25-11 | `policyForRole` returns policy verbatim for l1 (`routing.js:148-156`); page row read-only with "set on Overview" and update refuses (`SettingsPages.ts:99,268,310,415-427`); tests `routing.test.js:676-711`, `SettingsPages.test.ts:226+`, scene 202+ |
| advisor copy, chips/editor, add fallback, none-splice, row errors, tokens, build id, docs links | **fixed** | previous evidence stands; build handshake `4a6f4856` matches host/client/committed (`build-identity.json`) |

---

## BLOCKING

### BLK-1 (new) — The engine-only catalogue rejects the page's own defaults: every Save 400s on the live instance

- The host builds the validation catalogue from the **engine adapter only**:
  `const engineModels = await engineAdapter.listModels(localSelectionProvider)`
  and `settingsCatalogue = ids.length > 0 ? [...new Set(ids)] : null`
  (`packages/plugin/lib/index.js:293-306`). The served engine has one local model
  (committed `engine-1440.png`: `Inkling-2-Mini-Uncensored-Q8-mtp`).
- The document's defaults are remote ids: l1 `deepseek-flash` with fallbacks
  `deepseek-v4-pro, flash-next`; l2/l3 `flash-next` (`settings-store.js:33-46`).
  The router's own resolver accepts remote models
  (`index.js:494-510` checks `remoteModels` and `runtime.get().mainModel`), so the
  validator is narrower than the resolver.
- Probe at this HEAD with the live catalogue (route handler + default document):
  - Context-only PUT (toggle `prune.enabled`): **400**
    `{"ok":false,"error":{"field":"roles.l1.model","message":"not in the catalogue"}}`
  - Roles PUT: **400** same field. A post-only Context edit sends both fragments
    (`SettingsPages.ts:203`), so **no Save can succeed**.
- The page cannot choose the catalogue model either: the model select options are
  the hard-coded three (`SettingsPages.ts:102`), the page ignores the served
  catalogue entirely (`SettingsDocSchema` is {context, roles, rev}, `:37`;
  `draftErrors` calls `validateRoles(draft.roles)` with no catalogue, `:153-157`),
  and no catalogue-stale/mismatch state is rendered (no `catalogue` reference in
  `SettingsPages.ts`). Acceptance #5's catalogue-stale state is therefore still
  absent from the UI.
- Why it was not caught: the final harness interaction is toggle → dirty → Reset
  (`report.json` settings.interaction) and never saves; the test catalogues all
  include the default models (`settings-store.test.js:303,401`,
  `settings-budget.test.js:281-322`), so the engine-only case is untested.
- Fix: build the validation catalogue from the same universe `resolveRoleModel`
  resolves (engine + discovered remote models + the policy main model), render
  those options in the page, and add the catalogue-stale/mismatch state; add a
  test with an engine-only catalogue and the default document, and one that
  saves the Context page against it.

### BLK-2 (governance/contract) — The corrected binding does not meet acceptance #2; the decision that would authorise it is not approved

- Acceptance #2 (run.json: "Every control on both pages is bound to the field
  named in the spec table (13/14)") names `dsh.agents.<role>.model`,
  `.fallbacks[]`, `.enabled`, `dsh.advisor.parent`, and
  `policy.roles.<role>.floorTps` (`12L3-0` binding table). The implementation
  writes `settings-pages.json` plus a derived policy view; it writes none of
  those fields.
- The analysis (`runs/25-context-page/analysis/profile-write.md`) is convincing
  that those DSH fields do not exist in 0.2.2-rc.5, so a spec re-binding is the
  right move — but the record does not show Erik approving it:
  - `DEC-25-09` (Erik, accepted 2026-12-02): "implement the DSH agent-profile
    write ... instead of recording a scope cut."
  - `DEC-25-10` (decidedBy "lead, pending Erik's approval"): the corrected
    no-profile binding.
  - `F-25-06`: the spec table "must be corrected ... once Erik approves."
  - run.json `nextAction`: "BLK-3: implement the DSH agent-profile write from the
    profile-analyst plan (DEC-25-09), then a final verifier + reviewer pass..."
  - E-25-35 simultaneously claims "no acceptance item parked" while `F-25-06`
    defers the acceptance #2 re-binding to Erik — the two statements cannot both
    hold.
- **Plain judgement:** the corrected binding does not meet acceptance #2 as
  written, and it cannot be approved on an unapproved decision. The run must
  either (a) get Erik to record approval of `DEC-25-10`, amend acceptance #2 and
  the `12L3-0` table (F-25-06 closed), or (b) implement `DEC-25-09`. A review
  that approved on the current record would be signing a decision Erik has not
  made.

### BLK-3 (code) — Three of the four role blocks are still inert under the corrected binding

- **L1 model and fallbacks do nothing.** `rolePlanFor` returns null for
  `l1` (`route-application.js:253-255`), so `roles.l1.model`/`.fallbacks[]` are
  never applied; the main session keeps `policy.mainModel`. The page still offers
  them as editable selects (`SettingsPages.ts:84,88-98`) with no read-only
  treatment or note (only the L1 floor is marked read-only).
- **The Advisor block does nothing.** `roleOf` is depth-only
  (`routing.js:133-140`), and the routing test deliberately asserts that an
  `agentPreset: "advisor"` at depth 1 is `l2` (`routing.test.js:286-292`). So
  `roles.advisor.{model,fallbacks,enabled,floorTps}` are stored and validated but
  never read by routing; the page renders the full Advisor block
  (`SettingsPages.ts:106`) and `docs/DSH-UI.md:179,181` claims "floor (L2, L3,
  Advisor)" and "active (L3, Advisor)" take effect. R-25-05's "its own fallbacks
  and floor" is therefore cosmetic for the Advisor.
- **The L3 `active` switch does not remove L3 from spawning.** spec 13 card 03:
  "Off removes L3 from spawning"; DEC-25-10: "the L3 switch mapped to
  `subagent.maxDepth`". The code only makes an L3 agent take the global model
  path with a `roleReason` (`route-application.js:266-271,274-300`); there is no
  `maxDepth` write and no `tools/pre-execute` deny (grep over `packages/` finds
  neither). The docs table's "a disabled role falls back to the global path" is
  accurate but weaker than the contract.
- Fix: implement the advisor marker (the analysis §4.3 name/identity), decide and
  wire L1 (policy-owned, rendered read-only, or applied), and implement the L3
  spawn gate (T4 in the analysis) — or amend spec 13 and the docs to what the
  page really controls. Until then acceptance #2 is unmet under any binding table.

---

## SHOULD-FIX

### SF-1 — Reset is a no-op after any 400/500
`SaveFailed` adopts the request fragments as `doc` when the payload has no
`current` (`SettingsPages.ts:215-220,350-351`); a 400/500 payload carries no
`current`, so `doc` becomes the draft, `ResetDraft` restores the draft, and the
page stays dirty with no way back except a tab switch. R-25-07 #3 ("Reset
restores the last saved values") fails on the error path. Keep the previous doc
when `current` is absent (or return `current` on the 500).

### SF-2 — A saved prune budget still applies only after a restart
`contextBudget`/`budget` are computed once at mount (`lib/index.js:1057-1070`)
and the pruner is built from it; the PUT persists the file (`:908-910`) and does
not rebuild. spec 14's persistence card: "new requests pick it up; running turns
keep theirs." The analysis notes the same defect (`profile-write.md:121-122`).

### SF-3 — `context.prune.enabled`, `mode`, `trigger` are stored but not consumed; the mode vocabulary still differs
The pruner takes `mode` from `config.prune.mode` and never reads the page's
`enabled` or `trigger`; the page enum is `reference · summary · off`
(`context-settings.ts:28`) while the pruner's is `off · reference · summarise ·
headTail` (`tool-result-pruner.js:23`). Needs a recorded decision and either
wiring or a spec change (F-25-02 only mentions toolSubset/lazySummary/roles).

### SF-4 — The "saving" state disables nothing and permits a double submit
`RequestedSave` (`SettingsPages.ts:341-348`) does not guard
`status === "saving"`; only the label changes (`:477-480`), no row reads the
status. spec cards 04/06: "every control is disabled."

### SF-5 — Save is still `aria-disabled`, not `disabled`
`SettingsPages.ts:477`: focusable and clickable; acceptance "Save disabled until
a control changes" is visual only.

### SF-6 — The typed mirror is still not the runtime, and there is no parity test
`packages/plugin/host/settings-api.ts` is unchanged: it does not accept the
catalogue or the window sources, does not pass a catalogue to `validateRoles`,
and (with `Schema.String`) still accepts empty fallbacks and unknown nested keys
that the runtime refuses. The runtime is stricter (safe direction), but the
"same rules" claim in `settings-store.js:1-12` is still only true in one
direction, and no test imports both. Add the parity test (it works under
`--experimental-strip-types`) and align the schema.

### SF-7 — The no-window note still does not name the last sample
`SettingsPages.ts:442` is the same generic sentence; R-25-03 #3 and spec 14 card
05 ("the block note names the engine's last sample") are unmet even though the
window is now known when the engine is healthy.

### SF-8 — The saved hint names the settings-document rev, not the policy rev
`SettingsPages.ts:465-472` renders "saved · rev N" from `docRev`; spec 14 and
R-25-07 #4 say "policy rev".

### SF-9 — The 620 px acceptance vs the fluid column decision
`SettingsPages.ts:482` is `width:100%; maxWidth:620px`; acceptance #1 still says
"one 620 px column" and the mounted surface is the ~588 px dialog. `DEC-25-08`
records the fluid ruling as "pending Erik's approval"; until approved, acceptance
#1 and the spec card 02 ("620 px at x 278") do not match the shipped page.

### SF-10 — The Save command's 200/400/409/500 parsing still has no test
`SaveSettings` (`SettingsPages.ts:192-222`) is never exercised; the 409 Story
test still injects `SaveFailed` by hand. The previous B4 would still not be
caught by the suite. Stub `globalThis.fetch` for 200, 400 and 500.

### SF-11 — run.json is internally contradictory and its per-requirement traceability is stale
- `nextAction` still says "implement the DSH agent-profile write ... DEC-25-09"
  while E-25-36/37 declare DEC-25-10/11 implemented — the file cannot say both.
- Requirement entries still describe old code: R-25-03 "the no-telemetry state is
  still open — review S1" (run.json:132), R-25-04 "three fallback slots" (:159),
  R-25-07 "under repair for review B1" (:245) and "red against the owner's
  in-flight route repair" (:250); test counts "7 passing" are stale (the settings
  tests are far larger).
- E-25-35's "no acceptance item parked" contradicts F-25-06.
Refresh the requirement implementation/test/review lists and the next action, or
the run page and run.json are not describing this tree.

### SF-12 — A semantically invalid stored document is silently reset
`loadSettingsOr` (`settings-store.js:265-276`) returns defaults on any invalid
document with no log; one bad field loses every other saved setting.

### SF-13 — The final tree has no independent verifier entry
R6b-4 (verifier) is at `c111098`; the final harness on `4a6f4856` is the author's
own (`report.json`), and S6 is still pending. The new catalogue/save path (BLK-1
above) is exactly what a verifier save would have caught. Run the verifier on
`0b2394f` before Review.

---

## NITS

- Context spec row 14 binds `context.lazySummary.identifierMode`; code uses
  `identifiers` (`context-settings.ts:53`, `SettingsPages.ts:74`).
- The lazy-summary model select still shows the raw token `agent` instead of the
  board's "the agent's own model" (`SettingsPages.ts:71`).
- Row-level error is duplicated in the footer alert (`:461-462` and `:487-488`).
- A disabled-but-pressed switch paints `--placeholder` (`:394`), so a truthful
  `aria-pressed="true"` reads as off.
- `HEAD` returns a JSON body (`index.js:891-894`); `parseInt` accepts "1junk"
  (`settings-route.js:22`, F-25-03); two blank lines in `index.js`.
- Test temp dirs are never removed (leaks per suite run).
- `--danger` is `#B4261A` while the canonical page/docs still say `#B42318`
  (F-25-04); `tool-set` etc. unchanged.
- `roles.advisor.parent` is validated/read-only but the page hard-codes
  "Controller" rather than reading it; harmless today, would hide drift.

---

## Requirement coverage (against the spec boards)

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **PASS** | labelled switch, 11 chips, working editor with Apply/Cancel; note keeps 6,814 → 2,970 (9-tool basis); live capture + Scene tests |
| R-25-02 prune at append | **PARTIAL** | controls render and are enabled with the window; the budget reaches the pruner at boot only (SF-2), and enabled/mode/trigger are not consumed (SF-3); a save 400s on the live catalogue (BLK-1) |
| R-25-03 lazy summary + states | **PARTIAL** | window/no-window states now real and tested; last-sample note missing (SF-7); the catalogue-stale state is not rendered (BLK-1) |
| R-25-04 L1/L2/L3, fallbacks, floor | **PARTIAL** | L1/L2 no switch, per-entry fallbacks, add fallback + empty-slot block, floors 35/45/40 with L1 read-only all work; **+ add fallback/empty slot okay**, but L1 model/fallbacks and the L3 spawn semantics are not real (BLK-3); catalogue rejects the defaults (BLK-1) |
| R-25-05 Advisor | **RENDERING PASS / EFFECT FAIL** | no L4, off by default, strong + "spawned on demand", own rows; the whole block is inert in routing (BLK-3) |
| R-25-06 tokens / column / no header | **PASS (with recorded deviation)** | no header band, row grammar, tokens-only gate covers the page, both spec greys and `--danger` pinned; fluid column needs DEC-25-08 approval (SF-9) |
| R-25-07 states + If-Match | **PARTIAL** | dirty/409/Reset/saved/If-Match verified; missing saving-disables (SF-4), Save disabled (SF-5), policy-rev wording (SF-8), Reset after 400/500 (SF-1) |

---

## TDD honesty

- **Honest and behavioural:** the window/catalogue, storage, boot/restart, role
  floor/model/fallback, disabled-switch, Cancel and L1 read-only tests are written
  against observable behaviour; the route tests assert exact payloads; the Scene
  tests click real controls. The previous "hand-built 409" is now backed by the
  route payload tests, though the command itself is still untested (SF-10).
- **Gap:** the catalogue tests all use catalogues that contain the default
  models, so the engine-only case and the live save are untested (BLK-1). No
  test mounts the client `SettingsSection`, so the production mount can still
  drift from the component contract. No parity test for the typed mirror (SF-6).
- **No gate weakened:** `evidence.test.js` extends the exact route list,
  `build-id.test.mjs` the exact 19-file list, token/Scene tests grew; the
  worktree was committed frozen at `0b2394f`.

## Test hygiene / CI

No new test touches the network, the clock or a live DSH instance; the host boot
tests inject `fetchImpl`, telemetry, llm and a temp `dataDir`. `tsc` both
configs and 606/604/0 pass on a clean run in this checkout. The catalogue tests
are hermetic but use a fabricated catalogue that hides the live mismatch.

## What I verified and what I did not

- **Mine:** the full diff, every changed module, all new/changed tests, both
  typechecks, the full suite, the paper-sync and run-state gates, the live-like
  catalogue probe, the build handshake (committed/host/client `4a6f4856`), and
  the committed live captures and harness report (read, not run).
- **Not mine:** the live harness (verifier owns it; I did not run it) and the
  verifier's final pass on `0b2394f` (not in the record; SF-13).
- **Decisive BLK-1 evidence:** probe output with the live engine catalogue
  `Inkling-2-Mini-Uncensored-Q8-mtp` gives 400 `roles.l1.model` for a Context-only
  save; the Engine capture lists that as the only resident model while the page's
  only options are `deepseek-flash, deepseek-v4-pro, flash-next`.

## Addendum: the working tree is not frozen

While this review ran (09:21-09:25 Asia/Shanghai) the working tree acquired
**uncommitted** changes beyond `0b2394f`:

- `packages/plugin/lib/index.js` now builds the served catalogue as a union
  (`engineCatalogue` + discovered remote ids via `settingsCatalogueNow`) — the
  BLK-1 fix in progress; `settings-budget.test.js` adds the union/stale tests
  (they pass in isolation).
- `packages/ui/src/SettingsPages.ts` adds catalogue-driven model/fallback options
  and the "catalogue unreachable — showing current values" note; the new unit and
  Scene tests pass in isolation; the client bundle and build id were regenerated.
- Save is disabled while a write is in flight and a second `RequestedSave` is
  dropped (SF-4/SF-3 in progress).

This report judges **`0b2394f`** as instructed; the gates above were run against
it. BLK-2 (governance) and BLK-3 (L1/Advisor/L3 spawn) are untouched by these
edits (`routing.js`/`route-application.js` unchanged), and the in-flight work is
uncommitted and not full-suite tested here. Before Review: commit it, re-run both
typechecks and the full suite, and request a review of the committed commit. The
BLK-1 finding below is exactly what the in-flight work is closing.

---

VERDICT: CHANGES REQUESTED
