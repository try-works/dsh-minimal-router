# Run 25 — independent verification (definitive pass, commit a3c6bf3)

- Verifier: verifier (independent subagent; not the author)
- Tree verified: **a3c6bf3** "test(run25): harness pass on 94f3493d"; tree clean except this pass's captures
- Live build id: **94f3493d84fc180ca2e95d99a829007171509e3383979476b3868c217330de27**
- Surface: DSH web GUI, fresh instance per probe (my own data dirs), headless Chrome/CDP; oMLX engine live on 127.0.0.1:8000
- Date: 2026-12-02 (Asia/Shanghai), sixth pass
- Method: every command, DOM assertion and capture below is mine.

**VERDICT: FAIL — the run is not verifiable at this commit.** The decisive check still fails: on my own fresh instance the served catalogue does **not** contain **flash-next**, so **PUTting the served default document back unchanged is 400 roles.l1.fallbacks.1**. Everything else the wave touched passes and is listed below (L3 maxDepth 2/1, context-only saves, Reset after a failed save, the saving barrier, L1/Advisor read-only, 390, Connection).

---

## 1. Gates (my run)

    $ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.json            exit=0
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json       exit=0
    $ FILES=$(find packages scripts -type f -name '*.test.*' | sort)    # 51 files
    $ $NODE --experimental-strip-types --test $FILES
    ℹ tests 635
    ℹ pass 633
    ℹ fail 0
    ℹ skipped 2        (unrelated TensorFold catalogue checks)

The settings suites are green, including the new tests: "a fresh default document is saveable with a live engine and a remote provider", "the union keeps serving when only the remote source answers", "null only when every source fails", "disabling L3 writes a maxDepth that refuses the depth-2 child (exactly once)", "enabling L3 writes a maxDepth that allows the depth-2 child but not depth 3", the conflict/missing-service issue tests, and "a served default document saves when the configured local id is only in the local catalog".

## 2. THE DECISIVE CHECK — FAIL (flash-next is still absent)

On a fresh instance (oMLX up, default URL), the served document:

- windowTokens **1048576**
- catalogue (9 ids, engine first): Inkling-2-Mini-Uncensored-oQ8-mtp, Dory-4B-q8, LFM3-VL-2B-MLX-8bit, Qwen3.8-27B-oQ4e-mtp, TensorFold--Qwen3.8-Flash-Next-MLX-6bit-MTP, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-8bit, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw, **deepseek-flash**, **deepseek-v4-pro**
- **flash-next: NOT in the catalogue.** Default roles: l1 deepseek-flash (fallback 2 flash-next), l2 **flash-next**, l3 **flash-next**, advisor deepseek-v4-pro.
- Membership: l1 in, advisor in, **l2/l3 not in**, l1 fallback flash-next not in.

**PUT of the served default document unchanged (context + roles copied from the GET, If-Match: 1) -> 400**
{"ok":false,"error":{"field":"roles.l1.fallbacks.1","message":"not in the catalogue"}}

The improved error naming works (it now points at the fallback slot, not the read-only primary row), but the default document still cannot be saved. The fourth source, ctx.llm.listModels(localSelectionProvider), returned deepseek-flash and deepseek-v4-pro on this host, not flash-next; the engine supplied the seven engine ids. The unit test that mocks the configured local id as flash-next passes, but the live host's configured local catalog does not advertise it.

Fix: add the router's own configured model ids (the plugin's model-config/defaults, which is where flash-next lives) to the served union, or change the shipped defaults (l2/l3 model and the l1 fallback) to an id the union actually contains. Add the regression test **"PUT the served default document back unchanged -> 200"** (the current test mocks the sources and does not cover the live mismatch).

## 3. Error naming on a valid base (PASS)

Seeded a catalogue-valid document (l1 deepseek-flash [deepseek-v4-pro], l2/l3 deepseek-flash, advisor deepseek-v4-pro), then:

| Request | Result |
|---|---|
| bad fallback: roles.l2.fallbacks = ["bad-fallback-id"] | **400 roles.l2.fallbacks.0** "not in the catalogue" |
| bad primary: roles.l2.model = "bad-primary-id", fallbacks [] | **400 roles.l2.model** "not in the catalogue" |
| PUT the valid document unchanged | **200, rev unchanged** (no-op rule) |

## 4. L3 depth (PASS, mapping verified; consequence at test level)

With the catalogue-valid document:

| Operation | Profile (~/.dsh/profiles/router-test/cordis.patch.yml) | Document |
|---|---|---|
| context-only save (roles unchanged) | **no maxDepth write** (file unchanged) | 200, rev 3 |
| L3 off + save | **subagent.maxDepth: 1** | 200, rev 4 |
| L3 on + save | **subagent.maxDepth: 2** | 200, rev 5 |

So the off-by-one is corrected: on -> 2, off -> 1, and a Context-only save does not touch maxDepth. The DSH consequence is covered by the named unit tests (maxDepth 1 refuses the depth-2 child; 2 allows it and refuses depth 3); I did not run a live spawn chain (the verifier is at its delegation limit), so the profile value plus the tests are the evidence.

## 5. Reset and saving barrier (PASS)

- **Failed save then Reset**: external bump while the page was loaded, then a page edit + Save -> 409, hint "conflict — changed elsewhere, rev 6", typed draft kept (the summary switch stayed false). Clicking Reset -> "no changes", the switch returned to the committed state (true), no row error.
- **Reset after a save with an issue**: covered by the settings story test ("Reset after a successful save with an issue returns to the committed document"); the issue branch was not forced live (the settings service was available and the L3 writes succeeded). The code sets doc/draft/docRev from the success and keeps the issue as a row error, so Reset returns to the committed document.
- **Saving barrier**: I paused the PUT via CDP Fetch. While paused the button was disabled=true, text "Saving…", aria-label still "Save changes", and a second click returned disabled-noop; exactly one request went out; after continuing, rev 6 -> 7 and the page read "saved · rev 7" with no conflict.

## 6. Remaining live checks

- Prune block enabled with the real window (no "window unknown"); mode/trigger/trim/head/tail live; reserve cap refuses reserve = window with the row error and no write. (verifier6-context-1440.png)
- L1 read-only: model/fallbacks disabled, sub "edited on Overview"; L1 floor disabled, sub "set on Overview"; L2/L3 editable. Advisor: model/fallbacks/floor disabled, switch aria-disabled=true and a click leaves it unchanged, note "planned — the router has no advisor spawn path yet". (verifier6-roles-1440.png)
- 390: column 353 px (right 369), no overflow. (verifier6-context-390.png, verifier6-roles-390.png)
- Connection: S5 panel (Router defaults / Endpoint / Ledger directory / Poll interval / Advisory / Save / Reset), no Context rows. No regression.
- Catalogue-stale note: not reachable live in this profile — with the engine URL pointed at a dead port the catalogue still had ["deepseek-flash","deepseek-v4-pro"] from the configured local source, so the null state did not trigger. The note ("catalogue unreachable — showing current values") exists in the page and the null-union test covers the state; the live stale state is simply not reachable while a source answers.
- Console errors: none.

## 7. Requirement verdicts (this commit)

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block | **PASS** | 11 chips, editor, Apply, Cancel preserves an earlier Apply. |
| **R-25-02** Prune-at-append rows + validation | **PASS** | Rows live with the real window and h26; row errors under the named row + footer (#B4261A); invalid drafts block Save. |
| **R-25-03** Lazy local summary + no-telemetry state | **PASS** | windowTokens 1048576 served and used; reserve cap enforced; no-window state/tests remain. |
| **R-25-04** Roles L1/L2/L3, fallbacks, floor | **PASS (pending DEC-25-10/13)** | L1 read-only "edited on Overview"/"set on Overview"; Advisor read-only planned; L2/L3 live; fallbacks/floor correct; error field naming correct. |
| **R-25-05** Advisor outside the levels | **PASS (pending DEC-25-10/13)** | Read-only planned block; "strong — the best you have"; "spawned on demand"; no L4. |
| **R-25-06** 08-Settings tokens, column, no header band | **PASS (pending DEC-25-08)** | Tokens, h26, switches as rows, no header band; 559/353 fluid column, no clipping. |
| **R-25-07** States and persistence; Save with If-Match | **FAIL** | Dirty/409/Reset/saved-rev/If-Match, the saving barrier and the L3 maxDepth 2/1 write pass, **but the served default document still cannot be saved**: PUT unchanged -> 400 roles.l1.fallbacks.1 because flash-next is missing from the live union. |

## 8. Verdict

    VERDICT: FAIL

The run is **not verifiable at commit a3c6bf3** on a fresh instance with a live engine: the shipped default Roles document references flash-next, and the served catalogue (engine + configured local + remote + policy main) does not contain it here, so Save on the untouched default is a 400. Every other checked item is green (error naming, L3 maxDepth 2/1, no depth write on unrelated saves, Reset after failure, saving barrier, L1/Advisor read-only, 390, Connection).

Required before Erik's review:
1. Make the served default document saveable: include the router's configured model ids (flash-next) in the union, or change the defaults to a served id. Add the regression test "PUT the served default document back unchanged -> 200" on the live host shape (not mock-only).

## 9. Requirements that depend on Erik's pending approvals (not code)

These are implemented and verified as code, but are decision-gated:

- **R-25-04** — **DEC-25-10** (corrected binding: role from delegationDepth, router-applied models/floors) and **DEC-25-13** (L1/Advisor read-only, L3 maxDepth). Both pending Erik's approval.
- **R-25-05** — **DEC-25-10 + DEC-25-13** (Advisor shown read-only/planned).
- **R-25-06** — **DEC-25-08** (fluid 620 max column instead of fixed 620 at x278).
- **R-25-07**'s L3 depth application — **DEC-25-13/10**; its current FAIL is DEC-25-12 (catalogue union), which needs no approval.
- **R-25-01/02/03** — code only.

## 10. Captures (mine, in this folder)

- verifier6-context-1440.png, verifier6-roles-1440.png
- verifier6-context-390.png, verifier6-roles-390.png
- verifier6-failed-save-1440.png, verifier6-saving-1440.png
- verifier6-catalogue-stale-1440.png (dead-engine attempt; the catalogue stayed non-null, so no stale note)

## 11. Cleanup

- My probe instances (52360-52362) and their Chrome (9490-9492) are stopped; no listener remains on those ports.
- The L3 depth test wrote subagent.maxDepth into ~/.dsh/profiles/router-test/cordis.patch.yml; I restored the file to its pre-test content afterwards (verified byte-for-byte).
- Port 4774 still has the devtools server PID 63555 started 07:54 (not mine; reused, not killed).
- No commits made; this report and the verifier6-* captures are uncommitted.
