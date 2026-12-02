# Run 25 — 25-context-page · FINAL independent review

Reviewer: **reviewer** (not the author, not the verifier). Reviewed commit
`153b4e5` (build `c13c3f5f…`), as requested. The working tree moved again during
this review; see the addendum. Scope: `git diff ae2d013..HEAD -- packages/` plus
the tests, `run.json`, `analysis/profile-write.md`, the committed captures and the
verifier's fifth-pass report. I did not run the UI harness and did not modify
implementation code.

Contract re-read: **14 · Context — spec** (`12L4-0`), **13 · Roles — spec**
(`12L3-0`), the run acceptance, and DEC-25-12/13 + F-25-06. The DSH harness source
was read directly for the delegation-depth semantics.

---

## Verdict: **CHANGES REQUESTED**

Two blocking findings at `153b4e5`:

1. **The catalogue union is still incomplete.** The served catalogue has 9 ids
   (engine first, then `deepseek-flash`, `deepseek-v4-pro`) but **not
   `flash-next`**, which is the shipped default L1 fallback and the L2/L3 model.
   PUTting the served default document back unchanged is still **400
   `roles.l1.model`** — the default document is not saveable. The verifier's fifth
   pass found exactly this (R6b-8, `review/verifier.md:10,33-51`); the lead's
   "a default document PUTs back 200" is false at this commit.
2. **The L3 "active" switch writes the wrong `maxDepth` values.** It writes 3
   when on and 2 when off. DSH caps the *child's delegation depth*
   (`childDepth = parentDepth + 1`, refused when `childDepth > maxDepth`;
   `dsh-subagent/src/child-agent.ts:49-56`), so `maxDepth 2` still permits the
   depth-2 L3 child and `maxDepth 3` permits an L3 agent to spawn a fourth level.
   Spec 13 says L3 spawns nothing; DEC-25-13 says the switch "really removes L3
   from spawning". The correct mapping is **on → 2, off → 1**. The tests assert
   2/3 (`settings-budget.test.js:556,583`), so they certify the bug. The
   verifier's live test confirmed the write values (2/3), not the spawn outcome.

The wave-2/3 fixes are otherwise real: saving barrier, storage 500, read-only
L1/Advisor blocks, the issue-on-save path, window/reserve, catalogue-driven
selects and the stale note, layout and Connection all pass.

---

## Gates (re-run by me at the frozen `153b4e5`)

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0 errors** |
| `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | **627 tests, 625 pass, 0 fail, 2 skipped** |
| `node scripts/paper-sync.mjs check runs/25-context-page/run.json` | **paper matches run.json (45 nodes)** |
| `node scripts/run-state.mjs runs/25-context-page/run.json` | **valid** |

Build handshake: committed `build-id.js` = client stamp = `c13c3f5f…`; the
bundled UI contains the catalogue note, read-only L1/Advisor and the save-issue
handling. The 2 skips are the unrelated model-config TensorFold checks.

---

## Previous blockers — status at `153b4e5`

### BLK-1 (catalogue) — **not fully fixed**
The union is `engineCatalogue + remoteModels + policy main` — but at this commit
the **configured local catalog is not a source yet** (that change landed after
this commit in `61cc3a5`; see the addendum). The live profile's local model
`flash-next` is not engine-advertised and the remote discovery does not return
it, so the served catalogue misses it. The verifier's fifth pass: catalogue = 9
ids, `flash-next` absent; PUT of the served default document → **400
`roles.l1.model`**; the offending entries are the L1 fallback and the L2/L3
primaries, but `validateRoles` reports the primary
(`settings-store.js:243-256` at this commit). Primary blocker.

### BLK-2 (governance) — **honestly recorded; still Erik's approval gate**
DEC-25-10/13 are recorded with `needsApproval: true`, DEC-25-08 is pending Erik,
and `docs/DSH-UI.md:168-192` states what each control does and that F-25-06 (the
spec re-binding) awaits Erik. That is the right mechanism and I do **not** treat
the existence of a pending approval as a hidden defect. Two caveats:
- Acceptance #1 (620 px) and #2 (fields named in the spec table) are unchanged;
  they hold only under DEC-25-08/10/13, which Erik has not approved. The run must
  stay in Review and cannot move to Done; DEC-25-09 (Erik, accepted) still names
  the profile write that DEC-25-10/13 replace, so his explicit approval of the
  replacement is the remaining contract gate.
- The table is not fully accurate: line 179 says "floor (L2, L3, Advisor) |
  `policyForRole`" although `policyForRole` excludes the advisor
  (`routing.js:148-156`), and line 182 says the L1 model/fallbacks are "edited on
  Overview" while Overview has no fallback list and the row shows the unused
  `roles.l1.model` (see SF-2).

### BLK-3 (inert blocks) — **mostly fixed; the L3 mechanism is wrong (new blocker)**
L1 model/fallbacks/floor are read-only with the "edited on Overview"/"set on
Overview" sub-line and the update handlers refuse them; the Advisor block is
read-only "planned — the router has no advisor spawn path yet"; the L3 switch is
wired to `ctx.settings.update` with `describe()` revision, `SETTINGS_CONFLICT`
handling and an `issue{field:"roles.l3.enabled"}` on a successful save when the
depth write fails (tests + the verifier's live save confirm the write path). The
values are wrong (BLK-2 above), so the switch still does not do what it claims.

---

## BLOCKING

### BLK-1 — The default document is still unsaveable: `flash-next` is not in the served catalogue

- Served catalogue (verifier, fifth pass): `Inkling-2-Mini-Uncensored-oQ8-mtp,
  Dory-4B-q8, LFM3-VL-2B-MLX-8bit, Qwen3.8-27B-oQ4e-mtp, TensorFold--Qwen3.8-
  Flash-Next-MLX-6bit-MTP, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-8bit,
  ddalcu--Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw, deepseek-flash,
  deepseek-v4-pro` — no `flash-next`.
- Default roles: L1 `deepseek-flash` with fallbacks `deepseek-v4-pro, flash-next`;
  L2/L3 `flash-next` (`settings-store.js:33-46`).
- PUT the served default document unchanged → **400
  `{"error":{"field":"roles.l1.model","message":"not in the catalogue"}}`**
  (verifier `review/verifier.md:33-40`).
- `settingsCatalogueNow` at this commit (`lib/index.js:92-116`) does **not**
  include the DSH catalog for the local selection provider, which is where
  `flash-next` lives (`ctx.llm.listModels(localSelectionProvider)`). The later `61cc3a5` fix
  adds exactly that source; it is not in `153b4e5`.
- The catalogue error also names the primary even when the missing id is a
  fallback (`settings-store.js:243-256` at this commit), so the page marks the
  read-only L1 model row instead of the offending fallback/L2 row. The later `61cc3a5` fix corrects this too.
- Fix (as the verifier says): add the configured local model universe to the
  union (or change the shipped defaults to a catalogue id), name the actual
  offending chain entry, and add the named regression test "PUT the served
  default document back unchanged → 200".

### BLK-2 — The L3 switch writes levels, not DSH depth: L3 stays spawnable when "off"; L3 can spawn when "on"

- Code: `lib/index.js:909` — `const maxDepth = enabled ? 3 : 2`; written via
  `ctx.settings.update("subagent", { maxDepth }, revision)` at `:946`.
- DSH semantics: `resolveChildDepth(parent, maxDepth)` = `delegationDepthOf(parent)
  + 1`, refused when `childDepth > maxDepth`
  (`dsh-subagent/src/child-agent.ts:49-56`); the `subagent` row `maxDepth`
  defaults to 1 and is the absolute child-depth cap
  (`dsh-subagent/src/index.ts:186-198,239-245`); the tool's own doc says
  "`0` forbids delegation" (`dsh-tool-subagent/src/index.ts:70-80`). L1=0,
  L2=1, L3=2.
  - "off" writes 2 → a depth-1 (L2) parent resolves child depth 2 ≤ 2 → **L3 is
    allowed**; the switch removes nothing.
  - "on" writes 3 → a depth-2 (L3) parent resolves child depth 3 ≤ 3 → **a fourth
    level is allowed**, contradicting spec 13 "L3 spawns nothing" and DEC-25-13.
- The correct mapping is `enabled ? 2 : 1`. The design/spec numbers (3/2) count
  levels; DSH counts delegation depth. The docs `docs/DSH-UI.md:181` repeat the
  level numbers as depth, so docs, DEC and code agree with each other and
  disagree with the mechanism.
- Tests encode the bug: `settings-budget.test.js:556` asserts
  `{ maxDepth: 2 }` for "off" and `:583` `{ maxDepth: 3 }` for "on"; nothing
  checks that a depth-2 spawn is refused when L3 is off.
- The verifier's live test confirmed the write path and the 2/3 values
  (`review/verifier.md:61`), not the spawn outcome. Fix: `enabled ? 2 : 1`,
  correct docs/DEC text (state the levels→depth mapping), add a test derived from
  the DSH arithmetic (or a live depth-2 spawn refusal), and re-verify.

---

## SHOULD-FIX

### SF-1 — Reset is still a no-op after any 400/500
The route's 400/500 payloads carry no `current` (`settings-route.js:35-50`), the
page falls back to the request draft (`SettingsPages.ts:269-274`) and
`SaveFailed` adopts it as `doc` (`:430-431`). Probe at this HEAD: after a 400,
`doc` equals the draft and `Reset` leaves the toggled value in place. R-25-07 #3
fails on the error path.

### SF-2 — The read-only L1 rows show unused values, not the policy's
The L1 model displays `roles.l1.model` and the L1 fallbacks the stored (unused)
chain, both "edited on Overview" (`SettingsPages.ts:109,114-129`). The applied
main model is `policy.mainModel`, and Overview has no fallback list, so after an
Overview edit the page shows a different model and a fallback list that exists
nowhere; docs line 182 claims the policy value. Pass and render the policy main
model (read-only) or label the rows "not applied — policy owns this".

### SF-3 — The maxDepth write runs on every successful Save
`applyL3Depth` runs for every 200 (`lib/index.js:985-1010`), so a Context-only
save writes `subagent.maxDepth` (3 with the default L3 on) and can overwrite a
manual depth setting; a failure surfaces a `roles.l3.enabled` issue on the
Context page. Apply it only when the stored L3 value changed (or record the
broader behaviour as intended).

### SF-4 — The typed mirror is still not the runtime, and there is no parity test
`packages/plugin/host/settings-api.ts` is unchanged: no catalogue/window sources
and (with `Schema.String`) it still accepts empty fallbacks and unknown nested
keys the runtime refuses. The runtime is the stricter, shipped side, so this is
safe, but the "same rules" claim in `settings-store.js:1-12` remains
one-directional. Add a parity test (imports both) and align the schema.

### SF-5 — The saved hint still names the settings-document rev, not the policy rev
`SettingsPages.ts:549-556` renders "saved · rev N" from `docRev`; spec 14 and
R-25-07 #4 say "policy rev".

### SF-6 — `run.json` traceability and next action are stale and contradict the tree
- Requirement entries still say "7 passing", "three fallback slots", "the
  no-telemetry state is still open — review S1" and "under repair for review B1"
  (`run.json:132,159,245`) although those items shipped.
- `nextAction` (`run.json:989`) still asks to "make the inert Roles controls
  truthful ... L3 switch writes subagent.maxDepth", which `153b4e5` implemented.
- S4-3's todo text still describes the wave-2 re-verification.
  Refresh the per-requirement implementation/test/review lists, the next action
  and S4-3.

### SF-7 — Acceptance #1/#2 remain unchanged while the amendments are pending
DEC-25-08/10/13 are `needsApproval`, F-25-06 is pending, and acceptance #1
("one 620 px column") and #2 ("fields named in the spec table") are unmet as
written. This is honest now, but the run must not be marked Done; when Erik
approves DEC-25-13, reword acceptance #2 to the corrected binding in the same
step.

### SF-8 — Smaller carried items
`loadSettingsOr` silently resets an invalid stored document
(`settings-store.js:265-276`); the no-window note has no last sample; the test
temp dirs are never removed; `--danger` remains #B4261A vs the canonical page
(F-25-04); `parseInt` accepts "1junk" (F-25-03).

---

## NITS

- Context spec row 14 binds `context.lazySummary.identifierMode`; code uses
  `identifiers`.
- The lazy-summary model select still shows the raw token `agent`.
- Row-level error is duplicated in the footer alert.
- A disabled-but-pressed switch paints `--placeholder`, reading as off.
- `HEAD` returns a JSON body; two blank lines in `index.js`.
- The Advisor "called by" value is hard-coded rather than read from
  `roles.advisor.parent`.
- `docs/DSH-UI.md:179` should say "floor (L2, L3)".

---

## Requirement coverage

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **PASS** | labelled switch, 11 chips, working editor with Apply/Cancel; note keeps the measured 9-tool figures |
| R-25-02 prune at append | **PASS (carry-overs)** | controls render enabled with the real window; reserve cap enforced; the pruner budget still applies at boot only, and enabled/mode/trigger are stored but not consumed |
| R-25-03 lazy summary + states | **PASS (nit)** | no-window and catalogue-stale states real and tested; last-sample note missing |
| R-25-04 L1/L2/L3, fallbacks, floor | **PASS (SF-2)** | L1/L2 no switch; per-entry fallbacks; add fallback/empty slot; floors; L1 read-only but displays the unused roles value |
| R-25-05 Advisor | **PASS (rendering, read-only planned)** | no L4, strong, called by Controller/spawned on demand, planned note; no effect claimed |
| R-25-06 tokens / column / no header | **PASS (pending DEC-25-08)** | no header band, row grammar, token gate covers the page, both spec greys; fluid column needs Erik |
| R-25-07 states + If-Match | **FAIL** | dirty/409/saved/If-Match/save barrier/storage issue pass, but the served default document cannot be saved (BLK-1) and Reset after 400/500 is broken (SF-1) |
| DEC-25-13 L3 depth | **FAIL** | BLK-2: writes 2/3, DSH needs 1/2 |

---

## TDD honesty

- **Honest and behavioural:** the window/catalogue matrix, the saving barrier, the
  storage-500, the 409 payload, the maxDepth issue matrix (with a fake settings
  service), the L1/Advisor read-only guards, the catalogue options/stale note and
  the role floor/model/fallback routing tests are written against observable
  behaviour. The save-issue path is tested on both host and page.
- **Gap:** the maxDepth tests assert the implementation's 2/3 rather than the DSH
  depth arithmetic, so they certify BLK-2; no test checks a depth-2 spawn
  refusal. The served-default PUT regression was missing (the verifier's fifth
  pass found the 400 live); the typed mirror has no parity test; Reset after a
  400/500 is untested.
- **No gate weakened:** the exact route/build-id lists and token/Scene gates
  grew; the reviewed commit is clean.

## Test hygiene / CI

No new test touches the network, the clock or a live DSH instance; the host boot
tests inject `fetchImpl`, telemetry, llm, the settings fake and a temp
`dataDir`. Both typechecks and 627/625/0 pass on a clean run at the frozen
commit. The maxDepth tests are hermetic but assert the wrong mapping.

## Addendum: HEAD moved during this review

While this review ran, two commits landed after the requested `153b4e5`:
`ab6b7bd` (docs: R6b-8, the default document still unsaveable) and `61cc3a5`
("catalogue union includes configured local ids; validation names the offending
entry"). I re-ran the gates at `61cc3a5`: both typechecks **0 errors**, suite
**630 tests / 628 pass / 0 fail / 2 skipped**. `61cc3a5` adds
`configuredLocalCatalogue` (`ctx.llm.listModels(localSelectionProvider)`) to the
union and to `resolveRoleModel`, names the offending fallback entry, and adds
the live-shape regression tests — **BLK-1 (the catalogue) is closed at
`61cc3a5`**.

The L3 mapping is **unchanged** at `61cc3a5` (`lib/index.js:924`, `enabled ? 3 :
2`), so **BLK-2 survives**. This report's verdict applies to the requested
`153b4e5`; fix the L3 mapping (and consider the maxDepth-on-every-save side
effect) and freeze again for the closing review.

---

VERDICT: CHANGES REQUESTED
