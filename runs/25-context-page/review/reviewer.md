# Run 25 — 25-context-page · Independent re-review (wave 2)

Reviewer: **reviewer** (not the author, not the verifier). Re-reviewed at HEAD
`c111098` (commits `db80ac3` wave 1 and `c111098` wave 2), scope
`git diff ae2d013..HEAD -- packages/` plus the files it touches. I did **not**
run the UI harness (the verifier owns it) and did not modify implementation code.

Sources used:

- Paper file `01M886MM65ERCVH3JBN3RP81N8`: spec **14 · Context — spec** (`12L4-0`)
  and **13 · Roles — spec** (`12L3-0`), read in full earlier this session; the
  binding tables, states, validation and persistence cards are unchanged.
- The repaired tree, its new tests, `run.json`, and the committed live captures
  and harness report (`docs/assets/runs/25-context-page/verify-ui/report.json`)
  plus the verifier's committed captures in `runs/25-context-page/review/`.

---

## Verdict: **CHANGES REQUESTED**

The seven blocking findings from R6b-1 are resolved or materially repaired — the
pages mount, the document is durable and partially consumed, the runtime store is
strict, the 409/400 contract is aligned, the chips/editor and add-fallback work,
`none` splices, and Story + Scene tests exist. The gates are green.

But the shipped Context page is still not the contract: the prune block is
**permanently disabled** because the client never supplies the model window, and
with oMLX connected the acceptance capture itself shows "window unknown". The
catalogue validation/catalogue-stale state and the Roles field binding (the
spec names `dsh.agents.<role>.*`; nothing writes the profile) are still unmet
acceptance items. Three blocking findings, then should-fix and nits.

---

## Gates (re-run by me at `c111098`)

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0 errors** |
| `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | **555 tests, 553 pass, 0 fail, 2 skipped** |

Node: `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`.
The 2 skips are the unrelated `scripts/model-config.test.mjs` TensorFold checks. The suite matches the
author's claim and is hermetic (no network, no clock, no live DSH; the host boot
test injects its own ctx and temp dataDir).

---

## Previous findings — current status

| Prior | Status | Evidence |
|---|---|---|
| B1 pages never mounted | **fixed** | `settings.section` registers `SettingsSection` (`packages/plugin/client/index.ts:534`); bundle registers it (`packages/plugin/client/index.js:68826-68831`); live captures show the pages in DSH Settings → Router |
| B2 document a dead end | **partly fixed** | boot load + persistence + pruner budget: `packages/plugin/lib/index.js:83-84,816-852,998-1030`, `settings-store.js:240-265`, `settings-budget.test.js:126-182`; roles/tool-subset/lazy-summary still unconsumed → BLK-3 |
| B3 validator drift (dangerous direction) | **fixed** | runtime now refuses unknown keys, partial roles, `advisor.parent != l1`, null/empty fallbacks, missing prune (`settings-store.js:52-179`; `settings-store.test.js:79-167`); probes confirm JS-accepted ⊆ TS-accepted |
| B4 409/400 unparseable | **fixed** | route shape pinned (`settings-route.test.js:31-45`); page reads `parsed.current` and `parsed.error?.field` (`packages/ui/src/SettingsPages.ts:211-219`); live conflict cycle in the verifier's re-verification |
| B5 inert Edit subset / add fallback | **fixed** | chips + inline editor + real add fallback (`SettingsPages.ts:57-58,284-308,426-442`); tests `SettingsPages.test.ts:109-173`, `SettingsPages.scene.test.ts:64-99`; live captures |
| B6 `none` corrupts the document | **fixed** | splice (`SettingsPages.ts:270-281`), empty-slot page rule (`:142-157`), runtime refuses null/empty (`settings-store.js:103-111`); tests |
| B7 no Scene / no Save coverage | **partly fixed** | 10 Scene tests + 11 unit settings tests; the `SaveSettings` command itself still has no test → SF-9 |
| S8 unauthenticated route | **fixed** | `authorize()` on GET and PUT (`index.js:817-823`) |
| S11 token gate omitted the page | **fixed** | `tokens.test.ts:22-28` includes SettingsPages.ts and asserts zero raw hexes; `--text-eyebrow`/`--text-note` added (`tokens.ts:19-21`) |
| S12 duplicate tab bar | **fixed** | the page view no longer renders its own tabs |
| S13 docs links | **fixed** | `docs/DSH-UI.md:152-155` |
| S14 build-id list | **fixed** | `scripts/build-id.mjs:21-41` (19 files), regenerated `b4d3eacf…`, bundle stamped |
| N3 Advisor copy | **fixed** | `SettingsPages.ts:84-85,176-185` |

---

## BLOCKING

### BLK-1 — The Context prune block is permanently disabled in the shipped page: the window is never supplied

- The only production mount is `client/index.ts:69`:
  `mountEffectPage(SettingsPage, { doc, page: tab }, container)` — no `windowTokens`.
  The committed bundle has the same call (`packages/plugin/client/index.js:68425`).
- The component maps the absent prop to `null` (`SettingsPages.ts:265`), then
  `noWindow = model.windowTokens === null` (`:324`) disables every
  `context.prune.*` row (`disabledFor`, `:341-349`) and inserts the
  "window unknown — prune stays disabled until the host reports the model window"
  note (`:423-425`). The GET payload is `{context, roles, rev}` and carries no
  window (`settings-route.js:20`), so the page can never leave this state.
- The evidence is in the repo, including the run's own acceptance capture:
  `docs/assets/runs/25-context-page/verify-ui/settings-context-1440.png` shows the
  note and greyed mode/trigger/trim above/keep head/keep tail/spill **while the
  Engine page behind it says "CURRENT · oMLX 0.8.3" and "1 resident loaded"**.
  The verifier's `verifier3-context-1440.png` is byte-identical to its explicit
  `verifier3-context-no-window-1440.png` (same checksum `8629ad1a…`), i.e. the
  default live state *is* the no-window state.
- Consequences: R-25-02's six controls cannot be used; R-25-03's reserve cap can
  never run (it needs the window); the no-telemetry state is always on (the
  opposite of acceptance #5's "rather than silently disabling"); R-25-07's
  "off keeps the values and disables the rows" is not exercisable. The Scene
test that covers no-window (`SettingsPages.scene.test.ts:115-123`) mounts the
  component with `windowTokens: null` explicitly, and the off-section test
  (`:106`) supplies `windowTokens: 200000`, so neither catches the production
  default.
- Fix: expose the window to the page (the host already has it in
  `engineModelInfo.contextWindow`, `lib/index.js:249-265`; include it in the
  settings GET or fetch the engine/provider payload) and pass it at the mount;
  then assert the production mount (a Section/Scene test that mounts
  `SettingsSection`, or a client-contract test of the GET payload).

### BLK-2 — Catalogue validation and the catalogue-stale state are still absent (acceptance #4/#5; spec 13 cards 06 and 08)

- The run's acceptance #4 requires validation of a "missing catalogue model" and
  #5 requires the "catalogue-stale" state. Spec 13 card 08: "Every assigned model
  must be present and healthy"; card 06: "A model missing from the catalogue
  blocks Save and the row explains why."
- `validateRoles(roles, catalogue?)` supports the rule (`packages/domain/src/roles.ts:65,83-90`;
  `settings-store.js:220-227`) but **no caller ever supplies a catalogue**:
  `settings-api.ts:81`, `settings-store.js:99` and `SettingsPages.ts:116` all omit
  it. The UI's model list is a hard-coded literal,
  `SettingsPages.ts:102` (`["deepseek-flash","deepseek-v4-pro","flash-next"]`),
  and nothing fetches the host catalogue even though
  `/api/router/engine-provider` (`lib/index.js:842-890`) already serves it.
- Consequence: a saved chain can name a retired model, `Save` succeeds, and the
  page shows no catalogue state; acceptance #4 and #5 fail. This is not in
  `followUps` and was not claimed by the wave.
- Fix: pass the host catalogue to the page and the store (and to the typed
  mirror), render the catalogue-stale state, and add a test for the 400 naming
  `roles.<role>.model`.

### BLK-3 — The Roles controls are not bound to the fields the spec names, and no DSH profile is written (acceptance #2, spec 13 binding table)

- The binding table on `12L3-0` declares the targets: `dsh.agents.<role>.model`,
  `dsh.agents.<role>.fallbacks[]`, `dsh.agents.<role>.enabled`,
  `dsh.advisor.parent`, `policy.roles.<role>.floorTps`, and Save = "profile +
  policy rev".
- The implementation writes a third document: `settings-pages.json` with
  `roles.<role>.{model,fallbacks,enabled,floorTps}`
  (`lib/index.js:83-84,844`, `settings-store.js:33-46`). There is no DSH profile
  writer anywhere (`grep maxDepth|agents.yaml|dsh.agents` finds none), and the
  Policy has one global `floorTps`, no `roles` at all
  (`packages/domain/src/policy.ts:26-30`).
- Consequence: the Roles page's model, fallback and floor choices change nothing
  in routing, and the L3 toggle cannot do what spec 13 says ("Off removes L3 from
  spawning"; card 02: depth "set in DSH"). Acceptance #2 ("bound to the field
  named in the spec table") is not met for Roles.
- `F-25-02` records that wiring roles needs a profile write that does not exist.
  That is honest, but it is an **acceptance item parked in followUps**. AGENTS.md
  is explicit: "acceptance items cannot be parked, and every scope cut is written
  into S5 with reason and approver." No S5 entry or approval exists.
- Disposition: this stays blocking unless Erik records an explicit S5 scope cut
  amending acceptance #2 and spec 13 (e.g. "the Roles page is a policy/settings
  editor; the profile write is follow-up"). The Context `toolSubset`/`lazySummary`
  half of F-25-02 is a scope cut of the same kind — acceptable only once it is
  approved and recorded in S5, not while it sits in `followUps` only.

---

## SHOULD-FIX

### SF-1 — A Save does not reach the running pruner; the budget is read once at boot

`contextBudget`/`budget` are computed at mount (`lib/index.js:998-1010`) and the
pruner is constructed from them (`:1026-1036`). The PUT handler persists the file
(`:844`) and returns, without rebuilding the budget or re-reading the store. So a
saved trim/head/tail/spill applies only after a host restart, while spec 14
(Persistence card) says "effect: New requests pick it up; running turns keep
theirs". Rebuild the budget/pruner on a successful write, or read the store in
the `tools/post-execute` hook.

### SF-2 — `context.prune.enabled`, `mode` and `trigger` are stored but not consumed; the mode vocabulary also differs

The pruner gets only `maxChars/headChars/tailChars` (`lib/index.js:999-1010`) and
`mode` from `config.prune.mode` (`:1015-1018`) — not the page's
`context.prune.enabled` or `trigger`, and not its `mode`. The page's enum is
`reference · summary · off` (`context-settings.ts:28`) while the pruner's is
`off · reference · summarise · headTail` (`tool-result-pruner.js:23`), so wiring
them as-is would reject `summary` as an invalid mode. This is a contract conflict
between spec 14 (the page owns mode/trigger/enabled) and DEC-24-04 (mode is
config-owned); it needs a recorded decision and either wiring or a spec change.
Note `F-25-02` says "only the prune budget drives new requests" but does not
mention these three fields or the vocabulary mismatch.

### SF-3 — The "saving" state disables nothing and allows a double submit

Spec cards 04/06: "Save reads Saving… and every control is disabled." Only the
label changes (`SettingsPages.ts:459-462`); `RequestedSave` (`:310-317`) does not
guard `status === "saving"`, and no row reads the status. A second click while
saving fires a second PUT with the same If-Match (the second 409s and would show
a conflict for a save that succeeded).

### SF-4 — Save is still `aria-disabled`, not `disabled`

`SettingsPages.ts:459`: the button stays focusable and clickable; the acceptance
"Save disabled until a control changes" is only visual and a keyboard user gets a
silent no-op. Use `disabled` (and keep the no-op guard).

### SF-5 — Residual typed/runtime divergence; no parity test

After the repair the shipped runtime is *stricter* than the typed mirror, which
is the safe direction (every stored document is loadable), but the two are still
not identical. Probes at this HEAD:

```
empty string fallback => TS true | JS false
unknown nested key    => TS true | JS false
negative floor        => TS false | JS false
```

(`settings-api.ts:21-24` uses a permissive `Schema.Struct` with excess properties
ignored; `roles.ts:17-22` allows empty strings; `settings-store.js:56-111`
refuses both.) The `settings-store.js:1-18` header claims the runtime "refuses
everything the typed schema refuses", which is now true, but not the reverse, and
there is no parity test. Add a parity test that imports both modules under
`--experimental-strip-types` (it works — this probe did) and align the TS schema
with the closed record and non-empty strings.

### SF-6 — The no-window note does not name the last sample

R-25-03 #3: "the note names the last sample". The note is only "window unknown —
prune stays disabled until the host reports the model window"
(`SettingsPages.ts:424`). There is no last-sample data in the model or the GET
payload. Spec 14 card 05 also says "trigger shows window unknown"; the trigger
select is simply disabled and keeps showing `auto`.

### SF-7 — The saved hint names the settings-document rev, not the policy rev

`SettingsPages.ts:447-451` renders "saved · rev N" from `docRev`, the rev of
`settings-pages.json`. Spec 14 says "saved · policy rev N" and R-25-07 #4 says
"the saved state names the policy rev". Either link the settings rev to the policy
rev or amend the wording with Erik.

### SF-8 — "One 620 px column" vs the mounted 588 px Settings dialog; the design decision is not recorded as an acceptance update

Spec 14 card 02: "Single column, 620 px wide, at x 278." The page now uses
`width: 100%; maxWidth: 620px` (`SettingsPages.ts:464`) and fills the DSH Settings
dialog's ~588 px content area; the live 1440 capture measures 588 and there is no
x 278. The change is the right host adaptation (and fixes the previous clipping),
but the spec/acceptance text was not amended and no decision is recorded. Record
the ruling (width and surface) in S5/spec 14.

### SF-9 — The Save command's 200/400/409/network parsing still has no test

The route payloads are pinned and the client code now reads them correctly, but
`SaveSettings` (`SettingsPages.ts:192-222`) is never exercised — the 409 Story
test still injects `SaveFailed` by hand (`SettingsPages.test.ts:98-107`). A
regression of the payload key (the previous B4) would not be caught by the suite;
it was caught by reading. Add a test that stubs `globalThis.fetch` for 200, 400
and 409.

### SF-10 — `run.json` requirement traceability is still stale and contradicts HEAD

E-25-31/E-25-32, S3/S4 and `paperSync` were refreshed, but the requirement entries
still describe the pre-repair tree: R-25-03 says "the no-telemetry state is still
open — review S1" (`run.json:130`), R-25-04 says "three fallback slots" (`:157`),
R-25-07 says "under repair for review B1" (`:243`) and "route contract tests ...
red against the owner's in-flight route repair" (`:248-249`); the test counts are
"7 passing" where the file now has 11 unit + 10 Scene. The requirement → code →
test map must match the reviewed tree.

### SF-11 — A semantically invalid stored document is silently reset to defaults

`loadSettingsOr` (`settings-store.js:240-247`) treats a document that fails any
rule exactly like corrupt bytes and returns `defaultSettings()`. A user with one
bad field (e.g. a stale chain) loses every other saved setting without a log line.
At minimum log a warning; ideally keep the loadable parts.

---

## NITS

- **Spec field name**: Context spec row 14 binds `context.lazySummary.identifierMode`;
  the code uses `identifiers` (`context-settings.ts:53`, `SettingsPages.ts:74`).
- **Model select** shows the raw token `agent` (`SettingsPages.ts:71`) where the
  board says "the agent's own model".
- **Row-level error is duplicated** in the footer alert (`SettingsPages.ts:443-445`
  and `:467-471`); the spec asks for the row message, not both.
- **Cancel in the subset editor** restores the *last saved* tools
  (`SettingsPages.ts:305-308`), silently discarding any unsaved tool edits made
  before opening it.
- **Tab switch discards unsaved edits**: the client refetches and remounts on tab
  change (`client/index.ts:47-73`); there is no dirty warning.
- **Disabled-but-pressed switch reads as off**: a disabled true switch paints the
  track `--placeholder` (`SettingsPages.ts:381`) — e.g. spill with prune off — so
  the visual state contradicts `aria-pressed="true"`.
- **`--danger` moved to `#B4261A`** while the canonical page/DSH-UI-CANONICAL still
  prints `#B42318` (`F-25-04`); that is a design-system change awaiting Erik.
- **HEAD returns a JSON body** (`index.js:817-820`); **`parseInt` accepts "1junk"**
  (`settings-route.js:22`, `F-25-03`); **two blank lines** at `index.js:860-861`.
- **Test temp dirs are never removed** (`settings-store.test.js:201-206`,
  `settings-budget.test.js:127,147,175`) — 4 leaked dirs per suite run.

---

## Requirement coverage (my assessment against the spec boards)

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **PASS** | labelled switch row, chips, working editor with Apply/Cancel; note keeps 6,814 → 2,970 and the 9-tool basis; unit + Scene tests; live capture |
| R-25-02 prune at append | **FAIL** | rows exist and validate, but in the shipped page they are permanently disabled (BLK-1); enabled/mode/trigger are not consumed (SF-2) |
| R-25-03 lazy summary + no-telemetry | **FAIL** | the no-telemetry state is always on (BLK-1), so the reserve cap and the normal state never run; the last-sample note is missing (SF-6) |
| R-25-04 L1/L2/L3, fallbacks, floor | **PARTIAL** | L1/L2 no switch, per-entry fallbacks, add fallback + empty-slot block, floor sliders with value — all work; the catalogue rule and catalogue-stale state are absent (BLK-2) and the chain is not consumed (BLK-3) |
| R-25-05 Advisor | **PASS (rendering)** | no L4, off by default, `strong — the best you have`, `called by` Controller / spawned on demand, own fallbacks and floor; the toggle has no spawn effect (BLK-3) |
| R-25-06 tokens / column / no header | **PARTIAL** | no header band; row grammar; tokens only (gate covers the page, spec greys tokenised, `--danger` #B4261A); column is 588 in the dialog, not 620 at x 278 (SF-8); labels are Inter 10.5, the spec says Geist 11/500 |
| R-25-07 states + If-Match | **PARTIAL** | dirty/Save/409/Reset/saved/If-Match verified live after wave 1; off disables rows in the UI; missing: saving disables nothing (SF-3), Save aria-disabled only (SF-4), policy-rev wording (SF-7), and the prune block is never editable (BLK-1) |

---

## TDD honesty

- **Honest and behavioural**: the new store tests are written against the
  dangerous shapes one per defect (`settings-store.test.js:79-167`), the route
  tests assert the 409 payload **exactly** and explicitly assert the document is
  not at the top level (`settings-route.test.js:31-45`), the budget tests boot the
  real plugin, prune a 30,000-char result and assert the saved 6,000-char head,
  then restart and assert the persisted rev (`settings-budget.test.js:126-173`),
  and the Scene tests click the real controls (toggle, chips, checkboxes, add
  fallback, disabled rows, row error) rather than restating the row table.
- **Still weak**: the `SaveSettings` command has no test (SF-9); the 409 Story
  test is still a hand-built message; no test mounts the client
  `SettingsSection` (so BLK-1 and the production default are invisible); no
  parity test for the two implementations (SF-5).
- **No gate weakened**: `evidence.test.js:612-629` extends the exact route list;
  `tokens.test.ts` adds the page and a stronger raw-hex rule; `build-id.test.mjs`
  updates the exact 19-file list. The E-25-27 "wrong assertion corrected" note
  remains honest (the current boundary case is 15000+9000 > 20000).

## Test hygiene / CI

No test in the new suites touches the network, the clock or a live DSH instance.
The host boot test injects `telemetry`, `llm`, `now` and a temp `dataDir`
(`settings-budget.test.js:64-99`); the store/route tests are pure; the Scene test
uses happy-dom in-process. `tsc` both configs and 555/553/0 pass on a clean run in
this checkout with Node 24. The only hygiene issue is the leaked temp dirs (nit).

## What I verified myself, and what is inherited

- **Mine:** the diff, every changed module, the new tests, both typechecks, the
  full suite, the bundles (registration, build-id stamp, no `windowTokens` in the
  mount), the TS/JS parity probes, the field-consumption grep, and the committed
  live captures and harness report (read, not run).
- **Inherited:** the harness result (`report.json`: settings opened, toggle/dirty/
  reset asserted) and the verifier's live state cycle and 409 (its report,
  committed pre-wave-2). I did not run the harness, per instruction.
- The decisive BLK-1 evidence is in both the acceptance capture and the two
  verifier captures; the capture proves the window is absent even when oMLX is
  connected and resident.

## Addendum: the working tree moved during this review

At 08:41-08:42 (after my gates) the working tree acquired **uncommitted** edits to
`packages/ui/src/SettingsPages.ts` and `SettingsPages.scene.test.ts` (the
ui-implementer's wave 3): the subset editor's Cancel now restores an open-time
snapshot instead of the last saved tools (fixes the Cancel nit), switch updates
are guarded by `switchDisabled` so a click on a disabled switch cannot change the
draft, and four more Scene tests cover known/no window and the spill switch.

This report judges **HEAD `c111098`**, which is what the lead asked for; the
gates above were run against it. Two points for the lead:

- The uncommitted edits do not address BLK-1: the production mount is still
  `mountEffectPage(SettingsPage, { doc, page: tab }, container)`
  (`client/index.ts:69`, unchanged) and the host still never sends a window, so
  the prune block is disabled no matter which component version is served.
- BLK-2, BLK-3, SF-1..SF-11 stand unless the wave-3 commit also changes the mount,
  the catalogue path and the roles/profile wiring. Re-run the gates and this
  review against the commit that is actually proposed for Review.

---

VERDICT: CHANGES REQUESTED
