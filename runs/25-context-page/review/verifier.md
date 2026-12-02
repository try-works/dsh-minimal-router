# Run 25 — independent verification (FINAL, commit b48a26d)

- Verifier: verifier (independent subagent; not the author)
- Tree verified: **b48a26d** "docs(run25): DEC-25-14 catalogue-derived defaults; harness pass on 8d409e88"; tree clean except this pass's captures
- Live build id: **8d409e88afc384bc6658c999a77302544a905ad045f10955850f83f4e9b7699b**
- Surface: DSH web GUI, fresh instance (my own data dir), headless Chrome/CDP; oMLX engine live on 127.0.0.1:8000
- Date: 2026-12-02 (Asia/Shanghai), seventh pass
- Method: every command, DOM assertion and capture below is mine.

**VERDICT: PASS — the run is verifiable at commit b48a26d.** The check that failed three times now passes on my own fresh instance: the served default document PUT back unchanged is **200 with the rev unchanged**, and every default role model and fallback is a member of the served catalogue. All seven requirements are met in code; the remaining gates are Erik's approvals on DEC-25-08/10/13/14, not implementation.

---

## 1. Gates (my run)

    $ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.json            exit=0
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json       exit=0
    $ FILES=$(find packages scripts -type f -name '*.test.*' | sort)    # 51 files
    $ $NODE --experimental-strip-types --test $FILES
    ℹ tests 642
    ℹ pass 640
    ℹ fail 0
    ℹ skipped 2        (unrelated TensorFold catalogue checks)

The final commit's new tests are green, including "the served default document is born saveable on the live shape (no flash-next anywhere)" and "a save that does not change the L3 switch issues no settings update", plus the L3 maxDepth 1/2 consequence tests, the Reset-after-failure test and the issue tests. (My run shows 642/640 because the commit carries more than the 635/633 count quoted; all fail 0.)

## 2. THE DECISIVE CHECK — PASS

Fresh instance, oMLX up. Served document:

- windowTokens **1048576**
- catalogue (9 ids): Inkling-2-Mini-Uncensored-oQ8-mtp, Dory-4B-q8, LFM3-VL-2B-MLX-8bit, Qwen3.8-27B-oQ4e-mtp, TensorFold--Qwen3.8-Flash-Next-MLX-6bit-MTP, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-8bit, ddalcu--Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw, deepseek-flash, deepseek-v4-pro
- derived default roles (all catalogue ids, no flash-next anywhere):
  - l1 Inkling-2-Mini-Uncensored-oQ8-mtp, fallbacks Dory-4B-q8 / LFM3-VL-2B-MLX-8bit, floor 35
  - l2 Inkling-2-Mini-Uncensored-oQ8-mtp, fallback Dory-4B-q8, floor 45
  - l3 Inkling-2-Mini-Uncensored-oQ8-mtp, floor 40
  - advisor Inkling-2-Mini-Uncensored-oQ8-mtp, floor 30, parent l1, off
- Membership: every model and fallback is in the catalogue (7/7).

**PUT of the served document unchanged (context + roles copied from the GET, If-Match: 1) -> 200, rev 1 unchanged, no issue.**
The rev did not bump (no-op rule) and the profile was untouched.

Error naming on the same derived base:
- bad fallback (roles.l2.fallbacks = ["bad-fallback-id"]) -> **400 roles.l2.fallbacks.0**
- bad primary (roles.l2.model = "bad-primary-id", fallbacks []) -> **400 roles.l2.model**

## 3. L3 depth (PASS)

Using the derived valid document:

| Operation | Profile (~/.dsh/profiles/router-test/cordis.patch.yml) | Document |
|---|---|---|
| PUT unchanged (L3 unchanged) | **no maxDepth write** | 200, rev 1 |
| context-only save (roles unchanged) | **no maxDepth write** | 200, rev 2 |
| L3 off + save | **subagent.maxDepth: 1** | 200, rev 3 |
| L3 on + save | **subagent.maxDepth: 2** | 200, rev 4 |

So the off-by-one is correct (on -> 2, off -> 1), unrelated saves do not touch maxDepth, and the DSH depth-2 consequence is covered by the named tests (maxDepth 1 refuses the depth-2 child; 2 allows it and refuses depth 3). I restored the profile to its pre-test content afterwards (verified byte-for-byte).

## 4. Reset and saving barrier (PASS)

- **Failed save then Reset**: external bump (200) while the page was loaded, then a page edit + Save -> 409, hint "conflict — changed elsewhere, rev 5", alert "rev — settings changed elsewhere", typed draft kept (summary switch stayed false). Clicking Reset -> "no changes", switch returned to the committed state (true), no row error.
- **Reset after a save with an issue**: covered by the settings story test (the issue branch was not forced live because the settings service was available and the L3 writes succeeded); the code commits the document and keeps the issue as a row error, and Reset returns to the committed document.
- **Saving barrier**: paused the PUT via CDP Fetch. While paused the button was disabled=true, text "Saving…", aria-label still "Save changes", and a second click returned disabled-noop; exactly one request was sent; after continuing, rev 5 -> 6 and the page read "saved · rev 6" with no conflict.

## 5. Remaining live checks (PASS)

- Prune block enabled with the real window; mode/trigger/trim/head/tail live; reserve cap refuses reserve = window with the row error "reserve exceeds a quarter of the window" (#B4261A) and no write. (verifier7-context-1440.png)
- L1 read-only: model/floor disabled, subs "edited on Overview" / "set on Overview"; L2/L3 editable; Advisor read-only planned with the "planned — the router has no advisor spawn path yet" note; the Advisor switch is aria-disabled and the L3 switch is live. (verifier7-roles-1440.png)
- 390: column 353 px (right 369), no overflow. (verifier7-context-390.png, verifier7-roles-390.png)
- Connection: S5 panel (Router defaults / Endpoint / Ledger directory / Poll interval / Advisory / Save / Reset), no Context rows.
- Console errors: none.

## 6. Requirement verdicts (this commit)

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block | **PASS** | 11 chips, inline editor, Apply, Cancel preserves an earlier Apply. |
| **R-25-02** Prune-at-append rows + validation | **PASS** | Rows live with the window and h26; row errors under the named row + footer (#B4261A); invalid drafts block Save. |
| **R-25-03** Lazy local summary + no-telemetry state | **PASS** | windowTokens 1048576 served and used; reserve cap enforced; no-window state/tests remain. |
| **R-25-04** Roles L1/L2/L3, fallbacks, floor | **PASS (pending DEC-25-10/13/14)** | Derived catalogue defaults saveable; L1 read-only; Advisor planned; L2/L3 live; orders/floors correct. |
| **R-25-05** Advisor outside the levels | **PASS (pending DEC-25-10/13/14)** | Read-only planned block; "strong — the best you have"; "spawned on demand"; no L4. |
| **R-25-06** 08-Settings tokens, column, no header band | **PASS (pending DEC-25-08)** | Tokens, h26, switches as rows, no header band; 559/353 fluid column, no clipping. |
| **R-25-07** States and persistence; Save with If-Match | **PASS (pending DEC-25-13/14)** | Default PUT unchanged 200 (rev unchanged); 409/Reset; saved-rev; If-Match; saving barrier; L3 maxDepth 1/2; no silent success. |

## 7. Verdict

    VERDICT: PASS

The run is **verifiable at commit b48a26d**. The three-time blocker is closed at the root: first-boot roles derive from the live catalogue, the served document is saveable as served, and the tests now assert exactly that on the live shape. All seven requirements are met; the remaining step is Erik's approval of the decisions, not code.

## 8. Requirements that depend on Erik's pending approvals (not code)

- **DEC-25-08** — fluid 620 max column instead of fixed 620 at x278: **R-25-06**.
- **DEC-25-10** — corrected binding (role from delegationDepth, router-applied models/floors, no dsh.agents.*): **R-25-04, R-25-05**.
- **DEC-25-13** — truthful Roles controls (L1/Advisor read-only, L3 writes subagent.maxDepth): **R-25-04, R-25-05, R-25-07**.
- **DEC-25-14** — first-boot role defaults derive from the live catalogue (the spec-board model names are illustrative): **R-25-04, R-25-05, R-25-07**.
- **R-25-01/02/03** are code only.

## 9. Captures (mine, in this folder)

- verifier7-context-1440.png, verifier7-roles-1440.png
- verifier7-context-390.png, verifier7-roles-390.png

## 10. Cleanup

- My probe instance (52370) and its Chrome (9500) are stopped; no listener remains on those ports.
- The L3 depth test wrote subagent.maxDepth into ~/.dsh/profiles/router-test/cordis.patch.yml; I restored the file to its pre-test content afterwards (verified byte-for-byte).
- Port 4774 still has the devtools server PID 63555 started 07:54 (not mine; reused, not killed).
- No commits made; this report and the verifier7-* captures are uncommitted.
