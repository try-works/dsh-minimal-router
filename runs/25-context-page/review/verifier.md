# Run 25 — independent verification (final pass, commit 0b2394f)

- Verifier: verifier (independent subagent; not the author)
- Tree verified: **0b2394f** "test(run25): final harness pass on 4a6f4856 — settings captures, layout, build handshake"; working tree clean except this report's captures
- Live build id: **4a6f4856588ac83e7b679eec3e107966d36cd3ad8d4abf213df7c7d76de5bc95** (health route + committed build-id)
- Surface: DSH web GUI, fresh instance per probe (my own data dirs), headless Chrome/CDP; oMLX engine live on 127.0.0.1:8000 during these probes
- Date: 2026-12-02 (Asia/Shanghai), fourth pass
- Method: every command, DOM assertion and capture below is mine.

**VERDICT: FAIL** — the wave-3 fixes (window, reserve cap, disabled spill, Cancel, persist 500, L1 floor, per-role routing) are real and verified. One **new blocking regression** was introduced by serving the engine catalogue: the default role models (deepseek-flash / deepseek-v4-pro / flash-next) are not in the engine-local catalogue, so **every Settings Save is rejected with 400 roles.l1.model**: the page's model selects are hardcoded to those three ids and offer no catalogue model, so a user cannot make the document valid. A second defect: double-clicking Save produces a **false 409 conflict** after the first save succeeded (the saving state does not disable the control). Details in sections 4-6.

---

## 1. Gates (my run)

    $ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.json            exit=0
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json       exit=0
    $ FILES=$(find packages scripts -type f -name '*.test.*' | sort)    # 51 files
    $ $NODE --experimental-strip-types --test $FILES
    ℹ tests 606
    ℹ pass 604
    ℹ fail 0
    ℹ skipped 2        (unrelated TensorFold catalogue checks)

The new role/window tests are present and green: role application (depth 1 = L2, depth 2 = L3, depth 0 keeps the global floor), depth 0 ignores roles.l1.floorTps, disabled role keeps the global floor, live chain re-read, role model selection/fallbacks/roleReason, and "context: reserve caps at a quarter of the model window". **PASS.**

## 2. API contract — window, catalogue, caps, persistence

Fresh instance, cookie bootstrapped from /?token=...; oMLX up:

| Request | Result |
|---|---|
| GET /api/router/settings/pages | 200; **windowTokens 1048576**, **catalogue 7 engine ids** (Inkling-2-Mini..., Dory-4B..., LFM3..., Qwen3.8..., TensorFold..., ddalcu...), rev 1 |
| PUT body naming windowTokens | **400** {"field":"windowTokens","message":"unknown field"} |
| PUT body naming catalogue | **400** {"field":"catalogue","message":"unknown field"} |
| PUT reserve = window (over window/4) | **400** {"field":"context.lazySummary.reserve","message":"reserve exceeds a quarter of the window"} |
| PUT **default roles** (deepseek-flash / deepseek-v4-pro / flash-next) | **400** {"field":"roles.l1.model","message":"not in the catalogue"} |
| PUT all roles set to catalogue[0] | 200, rev 2 |
| Persist failure (settings-pages.json replaced by a directory) | **500** {"field":"storage","message":"settings could not be written: EISDIR ..."}; rev unchanged |
| GET without cookie | 401 unauthorized |

The window/catalogue read-only contract and the reserve cap pass. **The catalogue membership rule fails the default document** (next section).

## 3. Live UI — Context (window now present)

- The prune block is **ENABLED** in a fresh capture: no "window unknown" note; mode/trigger selects and trim/head/tail number inputs have disabled=false; "prune at append" and "spill to disk" are live. (verifier4-context-1440.png)
- **Reserve cap live**: setting reserve to the window value (1048576) shows the row error "reserve exceeds a quarter of the window" under the reserve row and in the footer alert, both #B4261A (#B4261A verified in computed style), and Save does not write (rev stays 1). (verifier4-context-reserve-cap-1440.png)
- 11 chips and the inline subset editor still work. **Cancel fixed**: Apply removing bash leaves 10 tools + unsaved; reopening and cancelling a second edit keeps the 10 tools and the unsaved hint (no revert to the saved 11).
- At 390 the column is 353 px (right 369 < 390), no overflow, controls visible. (verifier4-context-390.png)

## 4. Live UI — Roles

- **L1 floor is read-only**: slider disabled=true, value 35, sub-line "set on Overview"; a forced input event sets the DOM value to 77 and the model ignores it (re-render value 35, unchanged draft). **L2 floor is editable** (disabled=false, 45 tps), L3 40 tps; Advisor floor disabled with its role off. (verifier4-roles-1440.png)
- L1/L2 no switch; L3/Advisor switches; one select per existing fallback; Advisor "strong — the best you have" and "called by ... spawned on demand"; no L4.
- **Empty fallback slot** on L3: adds a "choose" select; row error roles.l3.fallbacks.0 "choose a model"; Save writes nothing (rev unchanged). Choosing none removes it.
- **Disabled switch adversarial**: turn prune off, then click "spill to disk" (aria-disabled=true) -> aria-pressed stays true; the shared helper now blocks update and view. **Fixed.**
- 1440 column 559; **390 column 353**, all controls visible. (verifier4-roles-390.png)

## 5. The blocking regression: catalogue vs the router's model universe

The served catalogue is the **engine's local model list only** (packages/plugin/lib/index.js builds it from engineAdapter.listModels). The router's role models are the provider/model ids the page and policy use (deepseek-flash, deepseek-v4-pro, flash-next). They are disjoint:

- Direct PUT with the default roles -> **400 roles.l1.model "not in the catalogue"**.
- The page's role model selects are **hardcoded** to those same three ids (packages/ui/src/SettingsPages.ts line 102), so there is **no UI choice that satisfies the catalogue**: every Save from a fresh document fails, including a Context-only save (the PUT always carries roles).
- A save only succeeds when the roles are seeded to an **engine** id via the API (I did that: all roles = Inkling-2-Mini..., 200, rev 2) — which the UI cannot do.
- The page ignores the catalogue entirely (no catalogue prop or stale state), so the catalogue-stale state required by the run's acceptance line 5 does not exist; the rule instead blocks with a per-row model error.

This is a hard blocker for the Settings pages on any host with a local engine whose ids differ from the router's model ids (the normal case: remote provider models are not engine models).

## 6. Second defect: double-click Save produces a false conflict

With a saveable document (roles seeded to a catalogue id, rev 2), I changed a control and clicked Save twice in quick succession:

- rev 2 -> **3** (the first write succeeded), but the page ends in **"conflict — changed elsewhere, rev 3"** with alert "rev — settings changed elsewhere" (the second PUT carried the now-stale If-Match and its 409 overwrote the success state).
- The saving state does not disable the Save control or the rows (spec 13/14: "Save reads Saving… and every control is disabled"), so a double click can always do this. A single Save afterwards works ("saved · rev 4").

## 7. Persist failure (verified fixed)

With the settings file poisoned (settings-pages.json made a directory), a valid draft Save returns **500 field storage** and the page shows "storage — settings could not be written: EISDIR ..." while staying dirty ("unsaved changes") and not bumping the rev. (verifier4-storage-error-1440.png)

## 8. Connection tab regression check

Connection still shows the S5 panel: "Router defaults", Endpoint, Ledger directory, Poll interval, Advisory, Save/Reset, read-only policy; no Context rows; tabs intact. No regression.

## 9. Per-role routing for children (code + tests, not a live spawn)

Verified in code and by named tests (not by spawning a real child): roleOf maps delegationDepth 0/1/2 to l1/l2/l3; policyForRole returns the policy verbatim for l1 and missing/disabled roles, otherwise applies the role floor; rolePlanFor builds model + ordered fallbacks for l2/l3 only; withRoleModel keeps the gate's target, tries fallbacks in order, records role/roleReason, and falls back to the global path when the role is off; the ledger row writes role and roleReason. Tests passing: "role application: a depth-1 child decides on L2, a depth-2 child on L3, depth 0 keeps the global floor"; "depth 0 ignores roles.l1.floorTps, enabled or disabled"; "a missing or disabled role keeps the global floor"; "the roles document is read live"; "a depth-1 child selects roles.l2.model"; "a disabled L2 uses the global main model and the ledger records why"; "fallbacks are tried in order when the primary is unavailable"; "depth 0 keeps the policy mainModel path untouched". I did not exercise a live spawn (out of scope for a UI verifier and heavy); this is the one area I can only attest at code/test level.

## 10. Requirement verdicts (this commit)

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block (switch, Edit subset, live chips) | **PASS** | 11 chips; editor 11 checkboxes; Apply -> 10 chips + dirty; **Cancel now preserves an earlier Apply** (live); note correct. |
| **R-25-02** Prune-at-append rows + validation | **PASS** | With the real window the rows are enabled and h26; row errors are under the named row + footer (#B4261A); invalid drafts block Save. Head+tail rule is covered by the store/domain tests and the same validation path (the reserve cap was exercised live). Caveat: the whole Save path is blocked by the catalogue defect below, so no valid save could be observed from the UI. |
| **R-25-03** Lazy local summary + no-telemetry state | **PASS** | windowTokens 1048576 served and used (prune enabled live); reserve cap refuses over-window/4 in UI and API; the no-window state and tests remain. Catalogue-stale state is absent (see 11.1). |
| **R-25-04** Roles L1/L2/L3, ordered fallbacks, + add fallback, floors | **PASS** | L1/L2 no switch; one select per fallback; + add fallback appends choose and blocks Save; floors 35/45/40/30; L1 floor read-only "set on Overview", L2 editable. |
| **R-25-05** Advisor outside the levels | **PASS** | No L4; "strong — the best you have"; "spawned on demand"; off by default; own fallbacks/floor. |
| **R-25-06** 08-Settings tokens, one column, no header band | **PASS (with deviation)** | Tokens (#B4B4B4/#A3A3A3 computed), h26, switches as rows, no header band, no clipping; column 559 at 1440 / 353 at 390 (max-width ruling still needs an S5/decision record). |
| **R-25-07** States and persistence; Save with If-Match | **FAIL** | Dirty/409/Reset/saved-rev/If-Match all work, but **the catalogue rejects the default roles on every Save (400 roles.l1.model)** and the UI offers no catalogue-valid model; and a **double-click Save produces a false conflict** (rev 3 written, page shows conflict). The saving state is not enforced. |

## 11. Verdict and required fixes

    VERDICT: FAIL

Everything from the previous FAIL list is genuinely fixed (window + cap, disabled spill, Cancel, persist 500, L1 floor read-only, per-role routing in code/tests), but the final wave introduced one blocker and left one state defect:

1. **Catalogue model universe (blocker)**: the catalogue must be the router's full model universe (local engine ids + remote provider ids such as deepseek-flash/deepseek-v4-pro/flash-next), or mapped to them. Today it is the engine-local list, so the default document is invalid and every Save is 400 roles.l1.model. Also make the role model selects offer the catalogue (they are hardcoded to three ids) and implement the catalogue-stale state the run's acceptance line 5 asks for.
2. **Saving state**: disable Save and the controls while status is "saving" (or guard against a second submit), and add a test that two rapid clicks cannot turn a successful save into a conflict.

Both are small, but (1) means the settings pages cannot save at all on a host with a local engine, so the run cannot be considered Done.

## 12. Captures (mine, in this folder)

- verifier4-context-1440.png, verifier4-roles-1440.png
- verifier4-context-390.png, verifier4-roles-390.png
- verifier4-context-reserve-cap-1440.png
- verifier4-roles-empty-fallback-1440.png
- verifier4-storage-error-1440.png

## 13. Cleanup

- My probe instances (52340-52343) and their Chrome (9470-9472) are stopped; the API/catalogue instance (52341) is stopped by its script. No listener remains on those ports.
- Port 4774 still has the devtools server PID 63555 started 07:54 (not mine; reused, not killed).
- No commits made; this report and the verifier4-* captures are uncommitted.
