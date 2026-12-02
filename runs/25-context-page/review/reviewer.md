# Run 25 — 25-context-page · FINAL independent review

Reviewer: **reviewer** (not the author, not the verifier). Frozen tree: HEAD
`153b4e5`, build id `c13c3f5f…`, clean working tree. Scope:
`git diff ae2d013..HEAD -- packages/` plus the tests, `run.json`,
`analysis/profile-write.md` and the committed captures. I did not run the UI
harness and did not modify implementation code.

Contract re-read this session: **14 · Context — spec** (`12L4-0`), **13 · Roles —
spec** (`12L3-0`), the run's acceptance, and the new DEC-25-12/13 + F-25-06.
The DSH harness source was read directly for the `maxDepth` semantics
(`~/.dsh`-extracted `@deepseek-ai/dsh-subagent`).

---

## Verdict: **CHANGES REQUESTED**

The catalogue fix, the truthful read-only L1/Advisor blocks, the save barrier and
the storage-issue surfacing are real and well tested. One blocking defect remains,
and it is in the central claim of DEC-25-13:

**The L3 "active" switch writes the wrong `maxDepth` values.** It writes 3 when
on and 2 when off. DSH enforces `maxDepth` as the absolute delegation depth of
the **child**: `resolveChildDepth = delegationDepthOf(parent) + 1`, refused when
`childDepth > maxDepth` (`dsh-subagent/src/child-agent.ts:49-56`). Depth 0=L1,
1=L2, 2=L3. So `maxDepth 2` still permits the depth-2 L3 child, and `maxDepth 3`
permits a depth-3 child (L3 spawning a fourth level) even though spec 13 card 02/03
says L3 spawns nothing. The correct mapping is **enabled → 2, disabled → 1** (the
design counts levels; DSH counts depth). As shipped, L3 off does **not** remove L3
from spawning, and the new tests assert the wrong numbers
(`settings-budget.test.js:556,583`), so the suite cannot catch it.

---

## Gates (re-run by me at `153b4e5`)

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0 errors** |
| `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | **627 tests, 625 pass, 0 fail, 2 skipped** |
| `node scripts/paper-sync.mjs check runs/25-context-page/run.json` | **paper matches run.json (45 nodes)** |
| `node scripts/run-state.mjs runs/25-context-page/run.json` | **valid** |

The 2 skips are the unrelated `scripts/model-config.test.mjs` TensorFold checks.
Build handshake: committed `build-id.js` = client stamp = `c13c3f5f…`; the
committed bundle contains the new UI (catalogue note, read-only L1/Advisor,
maxDepth issue) — no stale-bundle problem here.

---

## Previous blockers — status

### BLK-1 (catalogue) — **FIXED and verified**
The served catalogue is now the live union `settingsCatalogueNow`:
engine ids, then discovered remote ids, then the policy main model, de-duplicated,
null only when every source fails (`lib/index.js:93-116,290-330`). The page drives
the model/fallback options from `doc.catalogue` and shows
"catalogue unreachable — showing current values" when null
(`SettingsPages.ts:95-140,355,434`). Tests cover the default document PUT 200, an
unknown id 400, the remote-only source and the null state
(`settings-budget.test.js:413-514`); the live instance's earlier 7-id catalogue
includes the remote defaults, so the blocker is gone.

### BLK-2 (governance) — **now honestly recorded; still an open approval gate, not a hidden defect**
DEC-25-10 and DEC-25-13 are recorded with `needsApproval: true`, DEC-25-08 is
explicitly pending Erik, and `docs/DSH-UI.md:168-192` states what each control
does and that F-25-06 (the spec board re-binding) awaits Erik. That is the right
mechanism: the deviation is no longer parked or hidden. Two caveats keep it from
being a settled contract:
- Acceptance #1 (620 px) and #2 (fields named in the spec table) are **unchanged**
  in run.json; both are met only under DEC-25-08/10/13, which Erik has not
  approved. The run must stay in Review and cannot move to Done on a reviewer
  approval; DEC-25-09 (Erik, accepted) still names the profile write that
  DEC-25-10/13 replace, so his explicit approval of the replacement is required.
- The binding table is not fully accurate: line 179 still says "floor (L2, L3,
  Advisor) | `policyForRole`", although `policyForRole` excludes the advisor
  (`routing.js:148-156` `ROLE_IDS = ["l1","l2","l3"]`) and line 183 correctly says
  the Advisor is read-only planned; line 182 says the L1 model/fallbacks are
  "edited on Overview", but Overview has no fallback list and the row displays
  `roles.l1.model`, not the policy main model (see SF-2). The recording is honest
  in intent; the table needs one correction pass.

### BLK-3 (inert blocks) — **mostly fixed, one mechanism wrong**
- L1 model/fallbacks/floor are read-only with "edited on Overview" / "set on
  Overview" and the update handlers refuse them (`SettingsPages.ts:105-131,321-330,
  359-374`); tests and the live capture show the disabled rows.
- The Advisor block is read-only with "strong — the best you have",
  "called by Controller / spawned on demand" and "planned — the router has no
  advisor spawn path yet" (`SettingsPages.ts:108-111`); no claim of effect.
- L3 "active" is wired to `ctx.settings.update` with `describe()` revision,
  `SETTINGS_CONFLICT` handling, and an `issue{field:"roles.l3.enabled"}` on the
  200 payload when the depth write fails while the document still saves
  (`lib/index.js:898-1010`); tests cover on/off/conflict/missing/failure
  (`settings-budget.test.js:540-647`) and the page renders the issue on the L3
  row while staying saved (`SettingsPages.ts:223-228,417-431`;
  `SettingsPages.test.ts:354+`, scene 281+). **But the values are wrong (BLK-1
  above), so the switch does not do what it claims.**

---

## BLOCKING

### BLK-1 — The L3 switch writes levels, not DSH depth: L3 is still spawnable when "off", and L3 can spawn when "on"

- Code: `lib/index.js:908-910` — `const maxDepth = enabled ? 3 : 2`.
- DSH semantics (read from the installed harness):
  `resolveChildDepth(parent, maxDepth)` computes `childDepth =
  delegationDepthOf(parent) + 1` and throws when `childDepth > maxDepth`
  (`/tmp/dshx/dsh/node_modules/@deepseek-ai/dsh-subagent/src/child-agent.ts:49-56`);
  the `subagent` row `maxDepth` defaults to 1 and is the absolute cap
  (`dsh-subagent/src/index.ts:186-198,239-245`). With L1=0, L2=1, L3=2:
  - "off" writes 2 → a depth-1 (L2) parent gets child depth 2 ≤ 2 → **L3 is
    allowed**; the switch removes nothing.
  - "on" writes 3 → a depth-2 (L3) parent gets child depth 3 ≤ 3 → **a fourth
    level is allowed**, contradicting spec 13 "L3 spawns nothing" and DEC-25-13
    "so it really removes L3 from spawning".
- The correct mapping is `enabled ? 2 : 1`. The design's "3 with L3 on, 2 with L3
  off" counts levels; DSH counts delegation depth. The spec card, DEC-25-13, the
  docs table (`docs/DSH-UI.md:181`) and the code all repeat the level numbers as
  depth, so they agree with each other and disagree with the mechanism.
- The tests encode the bug: `settings-budget.test.js:556` asserts
  `{ maxDepth: 2 }` for "off" and `:583` `{ maxDepth: 3 }` for "on"; no test
  checks that a depth-2 child is actually refused with L3 off.
- The live path was never exercised: the final harness's settings interaction is
  only a Context toggle/dirty/reset (`report.json`), and the verifier's latest
  pass is at `0b2394f` (R6b-6), before this change.
- Fix: write `enabled ? 2 : 1`, correct the docs/DEC text (or state the
  levels→depth mapping), and add a test that derives the DSH arithmetic (a
  `maxDepthForL3(enabled)` helper tested against depth 1/2, or an integration
  test through `resolveChildDepth`). Then verify live: L3 off refuses a depth-2
  spawn.

---

## SHOULD-FIX

### SF-1 — Reset is still a no-op after any 400/500
The route's 400/500 payloads carry no `current` (`settings-route.js:35-50`), and
`SettingsPages.ts:269-274` falls back to the request fragments with
`rev: expectedRev`; `SaveFailed` then sets `doc` to that draft
(`:430-431`). Probe at this HEAD: after a 400, `doc` equals the draft and
`Reset` leaves the toggled value in place. R-25-07 #3 ("Reset restores the last
saved values") fails on the error path. Keep the previous doc when `current` is
absent (or return `current` on the 400/500).

### SF-2 — The read-only L1 rows show values that are not the policy's and that no code uses
The L1 model select displays `roles.l1.model` and the L1 fallbacks display the
stored (unused) chain, both with "edited on Overview"
(`SettingsPages.ts:109,114-129`). The applied main model is `policy.mainModel`
and Overview has no fallback list, so after any Overview edit the L1 rows show a
different model and a fallback list that exists nowhere. The docs line 182 says
"the main session's model comes from the policy", which the row does not show.
Either pass the policy main model and render it (read-only), or label the rows
"not applied — policy owns this" and drop the unused fallbacks.

### SF-3 — The maxDepth write runs on every successful Save, not only when L3 changes
`applyL3Depth` is called for every 200 (`lib/index.js:985-1010`), so a Context-only
save writes `subagent.maxDepth` (3 with the default L3 on). This can overwrite a
manual depth setting the user made elsewhere, and a failure surfaces a
`roles.l3.enabled` issue on the Context page (where the row does not exist, so it
only appears in the footer). Apply the depth only when the stored L3 value
changed, or record the broader behaviour as intended.

### SF-4 — The L3 depth path has no live verification
`ctx.get("settings")` is the same idiom the harness uses elsewhere, so the path is
plausible, but the only proof is a fake service in `settings-budget.test.js`; the
final harness never saves Roles and the verifier's pass predates this commit. The
final verifier should toggle L3 off, save, and observe `subagent.maxDepth`
(and, ideally, that a depth-2 spawn is refused).

### SF-5 — The typed mirror is still not the runtime, and there is no parity test
`packages/plugin/host/settings-api.ts` is unchanged: it has no catalogue/window
sources and (with `Schema.String`) still accepts empty fallbacks and unknown
nested keys that the runtime refuses. The runtime is the stricter, shipped side,
so this is safe, but the "same rules" claim in `settings-store.js:1-12` remains
one-directional. Add a parity test that imports both and assert the catalogue
rule there too.

### SF-6 — The saved hint still names the settings-document rev, not the policy rev
`SettingsPages.ts:549-556` renders "saved · rev N" from `docRev`; spec 14 and
R-25-07 #4 say "policy rev". Either link the revs or correct the wording with
Erik.

### SF-7 — run.json traceability and next action are stale and contradict the tree
- Requirement entries still say "7 passing", "three fallback slots", "the
  no-telemetry state is still open — review S1" and "under repair for review B1"
  (`run.json:132,159,245`), although those items shipped.
- `nextAction` (`run.json:989`) still asks to "make the inert Roles controls
  truthful ... L3 switch writes subagent.maxDepth", which is exactly what
  `153b4e5` implemented.
- S4-3's todo text still describes the wave-2 re-verification.
  Refresh the per-requirement implementation/test/review lists, the next action
  and S4-3; a requirement is covered only when code + named test + review exist.

### SF-8 — No independent verifier pass at `153b4e5`; S6 is pending
R6b-6 is at `0b2394f`; the `c13c3f5f` harness is the author's own and its
settings interaction never saves. The L3/maxDepth defect is exactly what a
verifier save would have caught. Run the verifier on this commit before Review.

### SF-9 — Acceptance #1/#2 remain unchanged while the amendments are pending
DEC-25-08/10/13 are `needsApproval`, F-25-06 is pending, and acceptance #1
("one 620 px column") and #2 ("fields named in the spec table") are unmet as
written. This is honest now, but the run must not be marked Done and the review
register/next action must say Erik's approval is the remaining gate. If Erik
approves DEC-25-13, acceptance #2 should be re-worded to the corrected binding in
the same step, otherwise the run is claiming an acceptance it does not meet.

### SF-10 — Smaller carried items
`loadSettingsOr` silently resets an invalid stored document
(`settings-store.js:265-276`); the test temp dirs are never removed; the
no-window note still has no last sample; `--danger` remains #B4261A vs the
canonical page (F-25-04).

---

## NITS

- Context spec row 14 binds `context.lazySummary.identifierMode`; code uses
  `identifiers`.
- The lazy-summary model select still shows the raw token `agent`.
- Row-level error is duplicated in the footer alert.
- A disabled-but-pressed switch paints `--placeholder`, reading as off.
- `HEAD` returns a JSON body; `parseInt` accepts "1junk" (F-25-03); two blank
  lines in `index.js`.
- The Advisor "called by" value is hard-coded rather than read from
  `roles.advisor.parent`.
- `docs/DSH-UI.md:179` should say "floor (L2, L3)" (the Advisor floor is the
  row below).

---

## Requirement coverage

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **PASS** | labelled switch, chips, working editor with Apply/Cancel; note keeps the measured 9-tool figures |
| R-25-02 prune at append | **PASS (with SF-2/SF-3 carry-overs)** | controls render enabled with the real window; reserve cap enforced; the pruner budget still applies at boot only (existing SF), and enabled/mode/trigger are stored but not consumed |
| R-25-03 lazy summary + states | **PASS (with the no-last-sample nit)** | no-window state real and tested; catalogue-stale state now rendered |
| R-25-04 L1/L2/L3, fallbacks, floor | **PASS (with SF-2)** | L1/L2 no switch; per-entry fallbacks; add fallback/empty-slot; floors 35/45/40; L1 read-only (but displays the unused roles value) |
| R-25-05 Advisor | **PASS (rendering, read-only planned)** | no L4, strong, called by Controller/spawned on demand, planned note; no effect claimed |
| R-25-06 tokens / column / no header | **PASS (pending DEC-25-08)** | no header band, row grammar, token gate covers the page, both spec greys; fluid column needs Erik |
| R-25-07 states + If-Match | **PARTIAL** | dirty/saved/409/If-Match/save barrier/storage issue verified; Reset after 400/500 still broken (SF-1); hint rev wording |
| DEC-25-13 L3 depth | **FAIL** | BLK-1: writes 2/3, DSH needs 1/2 |

---

## TDD honesty

- **Honest and behavioural:** the catalogue union (default PUT 200, unknown 400,
  remote-only, null), the maxDepth on/off/conflict/missing/failure matrix, the
  save barrier (double RequestedSave dropped), the L1 read-only guard, the
  catalogue options/stale note, the storage-500 and 409 payloads, and the
  role-floor/model/fallback routing tests are written against observable
  behaviour. The save-issue path is tested on both the host and the page.
- **Gap:** the L3 tests assert the implementation's 2/3 instead of the DSH
  semantics, so they certify the blocker; no test derives the depth arithmetic,
  and no live save exercises the settings service. The typed mirror has no
  parity test. Reset after a 400/500 is untested.
- **No gate weakened:** the exact route list, build-id list and token/Scene gates
  grew; the tree is clean at the reviewed commit.

## Test hygiene / CI

No new test touches the network, the clock or a live DSH instance; the host boot
tests inject `fetchImpl`, telemetry, llm, the settings fake and a temp
`dataDir`. Both typechecks and 627/625/0 pass on a clean run in this checkout.
The maxDepth tests are hermetic but assert the wrong mapping (BLK-1).

## What I verified and what I did not

- **Mine:** the full diff since `0b2394f`, every changed module and test, both
  typechecks, the full suite, paper-sync and run-state, the build handshake and
  bundle content, the Reset-after-400 probe, and the DSH `maxDepth` source
  (`resolveChildDepth`) for the blocker.
- **Not mine:** the UI harness (verifier owns it; I did not run it) and a live
  verifier pass on `153b4e5` (none exists; SF-8).

---

VERDICT: CHANGES REQUESTED
