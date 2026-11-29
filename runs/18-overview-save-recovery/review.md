# Run 18 — independent review (18-overview-save-recovery)

- **Reviewer:** run18-reviewer (independent subagent; not the author, not the verifier)
- **Commits under review:** `d225111`, `427c864`, `7f2bd78` (HEAD `7f2bd78`)
- **Date:** 2026-11-29
- **Verdict:** **APPROVE** — no blocking findings; four non-blocking findings recorded below.

## 1. Verdict

All four audit fixes are correctly implemented, covered by tests, and independently
verified live in a separate DSH instance (the verifier's two rounds and my own
re-read agree). Gates are green when I run them myself. The only residual issues are
traceability/prose nits and two already-filed follow-ups — none blocks the behaviour
the run promised.

## 2. Gate outputs (run by me, at HEAD `7f2bd78`, clean working tree)

| Gate | Command | Result |
|---|---|---|
| Source typecheck | `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0**, clean |
| Test typecheck | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | **0**, clean |
| Full suite | `node --experimental-strip-types --test` + the 30 files in `scripts.test` | **tests 282 / pass 282 / fail 0** |
| Client build | `node scripts/build-client.mjs` | **0**, `index.js 2299259 chars, 67711 lines`; `git status` clean after (bundle byte-identical to committed) |
| Run state | `node scripts/run-state.mjs runs/18-overview-save-recovery/run.json` | **valid**; S1–S5 done, S6/S7 pending |
| Paper sync | `node scripts/paper-sync.mjs check runs/18-overview-save-recovery/run.json` | **paper matches run.json (23 nodes)** |

The build emits one pre-existing esbuild warning (`import.meta` under cjs, from
vendor/effect) — unrelated to this run.

## 3. Per-requirement assessment

### R-18-01 — failed save keeps the editor and its draft — PASS
`SaveEditor` (Overview.ts:336-349) no longer clears the editor; it evolves
`{saveError:null, pending:true}`. `PolicySaved` (:350) closes it and
`PolicySaveFailed` (:351-368) leaves `editor` untouched. Story
`"story: a failed save keeps the editor and its draft"` (Overview.test.ts:37) asserts
the draft survives the rejection and the server message lands. Verifier forced a real
409 and a control (successful save closes the editor), so "kept" is tied to failure.

### R-18-02 — API field/message reach the model and the UI — PASS
`PolicySaveFailed` gained `field`/`message` (Overview.ts:164-170); `saveResult`
(:224-244) parses `body.error.field/message`; the view prefers `message`, then
`field`, then the status fallback (:356-367). Covered by `"command mapping: a
rejected value carries the server field and message"` (unit) plus the 409 Story, and
verified live with a real 400 (renders "invalid policy value", not "(status 400)").

### R-18-03 — invalid draft dispatches no command, inline reason — PASS
`draftError` (:202-213) runs in both `SaveEditor` (:342-343) and `PickedOption`
(:327-328) before `SavePolicy` dispatches. `validFloorDraft` (:190-193) mirrors the
domain `validFloor` (Policy.aggregate.ts:92-93) exactly — **0..100, integer** — and
the scope mirrors match `scopes`/`MainScopeSchema` (policy.ts:3, aggregate:8-9).
Covered by `"story: an invalid draft dispatches no SavePolicy and sets saveError"`
and `"story: a picked option is validated before SavePolicy"`; verified live (no
CommandStarted, inline reason visible). The earlier 1..100 prose error is fixed.

### R-18-04 — tab switch does not discard an open editor — PASS
`tab-mounts.ts` (dependency-free planner) + `RouterPage.ts` keep one wrapper per
tab, hide instead of unmount, and remount only when the semantic signature changes.
`planTabs`/signature tests cover hide-without-dispose, activate-without-remount,
dispose+mount, and dispose-all-on-unmount (tab-mounts.test.ts, 9 tests). Verifier
reproduced in a real browser: same `.router-overview` node, one Overview DevTools
session across Overview → Models → Overview, editor and draft intact.

## 4. Blocking findings

None.

## 5. Non-blocking findings

1. **Residual phantom test name in the R-18-04 plan.** `7f2bd78` fixed the
   `requirements[3].tests` pointer, but `phases[0].tasks[0].verification`
   (run.json:210-212) still names `"RouterPage scene: editor survives a tab
   round-trip"` — a Scene test that does not exist. Fix that string to the actual
   planner test (`tab-mounts.test.ts`) so no reader chases a phantom.

2. **Acceptance item 5 overstates "Story test" for R-18-04.** "Every fix is covered by
   a Story test" is not literally true: R-18-04 is covered by a dependency-free
   planner node:test plus a live DevTools record, not a Story/Scene test. The run
   discloses this in `notes`, and the planner form is arguably more appropriate for a
   React-shell concern (the editor's owner, the Effect UI `Overview` component, *does*
   have Story coverage). Recommend amending the acceptance wording to acknowledge the
   planner-test form, or recording an explicit waiver.

3. **Mirrored validation is a real (low) drift risk — already followed up.** The
   floor/scope rules are duplicated client-side (DEC-18-03, F-18-03). I confirmed the
   rationale: `Policy.aggregate.ts` imports `@alchemy.run/domain` (not browser-safe),
   while `policy.ts` imports only `effect` and **is** browser-safe — so the
   `scopes` literal (policy.ts:3) could be shared *today*; only `validFloor` truly
   needs extraction. Fold "share `scopes`/scope literals now, extract `validFloor`
   later" into F-18-03.

4. **Refresh remounts the Overview and silently drops an open editor (verifier N3).**
   The overview signature ignores `revision`, but every refetch stamps `fetchedAt`,
   so Refresh → refetch → changed JSON → dispose+mount. Not a tab switch, so R-18-04 is
   not violated, and the "STALE" indicator covers data staleness — but an editing user
   who clicks Refresh loses their draft with no warning. Worth a design note/follow-up.

## 6. What to fix next

1. Update `run.json` R-18-04 `phases[0].tasks[0].verification` (and optionally
   `tdd.red`) to name the real planner test instead of the phantom Scene test.
2. Amend acceptance item 5 (or record a waiver) so "Story test" is accurate for
   R-18-04's planner-test form.
3. Fold scope-literal sharing into F-18-03 (share `scopes` from the browser-safe
   `policy.ts` now; extract `validFloor` into a shared module later).
4. Add a follow-up for the Refresh-while-editing loss (warn or preserve the editor on a
   revision-driven remount).

The record — run.json, verification.md (two rounds), the audit, and the live evidence
(screenshots + DevTools sessions) — is consistent with the code, and the R-18-04 test
pointer, PickedOption guard, and 0..100 prose were all correctly repaired in the two
follow-up commits.
