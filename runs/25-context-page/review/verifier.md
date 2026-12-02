# Run 25 — independent verification (final pass, commit 153b4e5)

- Verifier: verifier (independent subagent; not the author)
- Tree verified: **153b4e5** "test(run25): harness pass on c13c3f5f — roles capture with L1 read-only"; tree clean except this pass's captures
- Live build id: **c13c3f5f33a480f63a74acc6404e6d781ac67cfb3e9d3805048c5f8828e1e291** (health route + committed build-id)
- Surface: DSH web GUI, fresh instance per probe (my own data dirs), headless Chrome/CDP; oMLX engine live on 127.0.0.1:8000
- Date: 2026-12-02 (Asia/Shanghai), fifth pass
- Method: every command, DOM assertion and capture below is mine.

**VERDICT: FAIL** — everything the previous pass flagged is fixed and verified, except the decisive catalogue check: the served catalogue is still missing **flash-next**, so **PUTting the served default document back unchanged is still 400 roles.l1.model**. The default document is therefore not saveable. The saving barrier, L3 maxDepth write, L1/Advisor read-only truthfulness, window/reserve, and layout all pass. Details below.

---

## 1. Gates (my run)

    $ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.json            exit=0
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json       exit=0
    $ FILES=$(find packages scripts -type f -name '*.test.*' | sort)    # 51 files
    $ $NODE --experimental-strip-types --test $FILES
    ℹ tests 627
    ℹ pass 625
    ℹ fail 0
    ℹ skipped 2        (unrelated TensorFold catalogue checks)

The settings suites are green, including "settings catalogue: GET reports the engine catalogue and refuses a model outside it", "settings window: a reserve above a quarter of the served window is refused", the role floors/models/roleReason tests, and the 41 settings tests the run reports.

## 2. THE KEY CHECK — the served default document did not pass

Fresh instance, oMLX up. Served document:

- windowTokens **1048576**
- catalogue (9 ids, engine first): Inkling-2-Mini-Uncensored-oQ8-mtp, Dory-4B-q8, LFM3-VL-2B-MLX-8bit, Qwen3.8-27B-oQ4e-mtp, TensorFold--Qwen3.8-Flash-Next-MLX-6bit-MTP, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-8bit, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw, **deepseek-flash**, **deepseek-v4-pro**
- default roles: l1 **deepseek-flash** (fallbacks deepseek-v4-pro, **flash-next**), l2 **flash-next**, l3 **flash-next**, advisor deepseek-v4-pro
- policy main model: null (so it adds nothing to the union)

**PUT of the served default document (context + roles unchanged, If-Match: 1) -> 400**
{"ok":false,"error":{"field":"roles.l1.model","message":"not in the catalogue"}}

The missing id is **flash-next** (l1 fallback 2, l2 primary, l3 primary). flash-next is neither an engine id nor a discovered remote provider id nor the policy main model, so the DEC-25-12 union does not contain it. The error field names roles.l1.model — the read-only L1 model row — even though the offending entries are the L1 fallback and the L2/L3 primaries; that is misleading but secondary.

Proof that the union/membership otherwise works, on the same instance:

| Request | Result |
|---|---|
| PUT the served doc **unchanged** (defaults) | **400 roles.l1.model** (the decisive check — FAIL) |
| PUT an unknown role model (roles.l2.model = unknown-model-xyz) | **400 roles.l2.model** "not in the catalogue" (refused, as required) |
| Seed the roles to catalogue ids (deepseek-flash / deepseek-v4-pro), then PUT that doc unchanged | **200, rev 2** (no-op, no rev bump — DEC-25-12 rule confirmed when the doc is valid) |
| PUT a real edit of that valid doc | 200, rev 3 |

Fix required: include the router's configured local model universe (the model-config known ids, which is where flash-next lives) in the catalogue union, or change the shipped default l2/l3 model and the l1 fallback to a catalogue id. Add the regression test "PUT the served default document back unchanged -> 200" so this exact check cannot regress. Also name the offending chain entry (roles.<role>.fallbacks.<n> / roles.l2.model) instead of always roles.<role>.model.

## 3. Live UI that passes

- **Window**: prune block ENABLED (no "window unknown" note); mode/trigger/trim/head/tail enabled; column 559 at 1440, 353 at 390, no overflow. (verifier5-context-1440.png, verifier5-context-390.png)
- **Reserve cap**: reserve = window is refused by the page and by the API (field context.lazySummary.reserve, #B4261A row error + footer, no write).
- **Subset editor**: 11 chips; editor; Apply; Cancel preserves an earlier Apply (verified in the previous pass; unchanged code).
- **L1 read-only (DEC-25-13)**: L1 model select disabled + "edited on Overview"; both L1 fallback selects disabled; "+ add fallback l1" disabled; L1 floor disabled + "set on Overview"; forced events ignored.
- **Advisor read-only (DEC-25-13)**: the Advisor block is disabled for model, fallbacks and floor; the active switch has aria-disabled=true and a click leaves aria-pressed unchanged (no mutation); note "planned — the router has no advisor spawn path yet"; the model row still reads "strong — the best you have". (verifier5-roles-1440.png)
- **L2/L3 editable**: model, fallbacks and floors are live; L3 "active" is live.
- **L3 writes subagent.maxDepth (live, verified through the profile)**: with a catalogue-valid document, toggling L3 off + Save returned 200, the page said "saved · rev 3" with no row error, and ~/.dsh/profiles/router-test/cordis.patch.yml gained/changed the subagent patch maxDepth 3 -> 2; toggling L3 on + Save returned "saved · rev 4" and maxDepth -> 3. The settings service is present in this profile, so the write is real; the issue branch (service absent) was not triggered live but is code/test covered. No save claimed success silently: with an invalid document the page shows the row error and stays dirty; with a valid one the depth write is applied. (verifier5-roles-l3-save-1440.png)
- **Saving barrier (live, with a paused PUT)**: after clicking Save, the request paused; while paused the Save button had disabled=true, text "Saving…", aria-label "Save changes"; a second click returned "disabled-noop"; exactly one request was sent; after continuing, rev 4 -> 5 and the page read "saved · rev 5" with no conflict. RequestedSave also no-ops while saving. (verifier5-context-saving-1440.png)
- **Connection**: still the S5 panel (Router defaults / Endpoint / Ledger directory / Poll interval / Advisory / Save / Reset / policy), no Context rows. No regression.
- Console errors: none.

## 4. Requirements that depend on pending decisions, not code

These are implemented in code but only final once Erik approves the decisions; the report must show them explicitly:

- **R-25-04 (Roles controls)** depends on **DEC-25-10** (corrected binding: role from delegationDepth, router-applied models/floors, no dsh.agents.*) and **DEC-25-13** (L1 model/fallbacks read-only; Advisor read-only planned; L3 writes maxDepth). Both are "pending Erik's approval".
- **R-25-05 (Advisor)** depends on **DEC-25-10 + DEC-25-13** (the Advisor is shown read-only as planned because no spawn path exists).
- **R-25-06 (column)** depends on **DEC-25-08** (fluid width 100% / 620 max instead of fixed 620 at x278; the spec boards still say fixed 620).
- **R-25-07's L3 depth application** depends on **DEC-25-13/10**; its current FAIL is unrelated to approval: it is the **DEC-25-12** catalogue union missing flash-next.
- **R-25-01/02/03** are code-only (no pending decision).

## 5. Requirement verdicts (this commit)

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block | **PASS** | 11 chips; editor; Apply; Cancel preserves an earlier Apply. |
| **R-25-02** Prune-at-append rows + validation | **PASS** | Rows enabled with the real window and h26; row errors under the named row + footer (#B4261A); invalid drafts block Save. |
| **R-25-03** Lazy local summary + no-telemetry state | **PASS** | Window 1048576 served and used; reserve cap enforced; no-window state/tests remain. (Catalogue union gap is the R-25-07 fail.) |
| **R-25-04** Roles L1/L2/L3, fallbacks, floor | **PASS (pending DEC-25-10/13 approval)** | L1 read-only with "edited on Overview"/"set on Overview"; Advisor read-only planned; L2/L3 live; fallbacks one per entry; floors 35/45/40/30. |
| **R-25-05** Advisor outside the levels | **PASS (pending DEC-25-10/13)** | Read-only block; "strong — the best you have"; "spawned on demand"; "planned — the router has no advisor spawn path yet"; no L4. |
| **R-25-06** 08-Settings tokens, column, no header band | **PASS (pending DEC-25-08)** | Tokens, h26, switches as rows, no header band; 559/353 fluid column, no clipping. |
| **R-25-07** States and persistence; Save with If-Match | **FAIL** | Dirty/409/Reset/saved-rev/If-Match and the saving barrier pass, and the L3 depth write works, but **the served default document cannot be saved**: PUT unchanged -> 400 roles.l1.model because flash-next is missing from the catalogue union. |

## 6. Verdict and the one fix

    VERDICT: FAIL

The previous blockers are genuinely closed (catalogue was one of them, but the union is still incomplete; saving barrier, L3 maxDepth, L1/Advisor truthfulness, window/reserve, layout, Connection all pass). The single remaining blocker is the decisive check:

1. **Add flash-next to the catalogue union** (it is the router's configured local model, not an engine or discovered remote id) or change the shipped defaults (l2/l3 model and the l1 fallback) to a catalogue id; make the error point at the actual offending chain entry; and add the regression test **"PUT the served default document back unchanged -> 200"**.

Once that passes, the run is reviewable pending Erik's approvals on DEC-25-08 (fluid column), DEC-25-10 (corrected binding) and DEC-25-13 (truthful Roles controls), which are code-complete but decision-gated.

## 7. Captures (mine, in this folder)

- verifier5-context-1440.png, verifier5-roles-1440.png
- verifier5-context-390.png, verifier5-roles-390.png
- verifier5-roles-l3-save-1440.png
- verifier5-context-saving-1440.png

## 8. Cleanup

- My probe instances (52350, 52351) and their Chrome (9480, 9481) are stopped; no listener remains on those ports.
- The L3 depth test wrote subagent.maxDepth into ~/.dsh/profiles/router-test/cordis.patch.yml; I restored the file to its pre-test content afterwards (verified byte-for-byte).
- Port 4774 still has the devtools server PID 63555 started 07:54 (not mine; reused, not killed).
- No commits made; this report and the verifier5-* captures are uncommitted.
