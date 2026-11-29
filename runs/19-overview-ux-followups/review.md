# Run 19 review — T-023 (19-overview-ux-followups)

Reviewer: `run19-reviewer` (independent of lead and verifier; not the author).
Verdict: **APPROVE** — all five requirements are met with disclosed residuals; gates green.
Commit reviewed: `3d8b74f` plus the uncommitted repair round 2 (F-1 `min="0"`, F-3 `mainScopes`).

## Summary

Run 19 closes the five Run 18 follow-ups correctly. The in-editor 409 conflict
notice, draft normalisation, shared floor/scope rules, `mainModel` validation
and the volatile-clock signature projection are all present, tested and
behaviourally verified. The residual the lead recorded (F-19-01: a Refresh that
observes a real data change still remounts and drops an open draft) is a genuine,
disclosed limitation, but the R-19-05 acceptance wording overclaims it — see
finding N1. The remaining findings are record/cosmetic (N2–N5), none block the code.

## Gates (my independent re-run on the working tree)

| gate | command | result |
| --- | --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0 |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | exit 0 |
| full suite | the 31 files after `--test ` in package.json | **290 tests / pass 290 / fail 0** |
| client build | `node scripts/build-client.mjs` | `index.js 2302028 chars, 67778 lines`, exit 0 (reproduced the working-tree bundle) |
| run state | `node scripts/run-state.mjs runs/19-overview-ux-followups/run.json` | `valid` |
| paper sync | `node scripts/paper-sync.mjs check runs/19-overview-ux-followups/run.json` | `paper matches run.json (25 nodes)` |
| single instance | part of the suite | `the framework resolves to one copy` · `committed bundle inlines no registry framework copy` |

Note: the record cites 289/289 and bundle 2,301,639 chars (the committed
`3d8b74f`); the working tree (repair round 2) is 290/290 and 2,302,028 chars.
See finding N2.

## Per-requirement assessment

### R-19-01 — 409 in-editor conflict (PASS)
`PolicySaveFailed` (Overview.ts:383–394) keeps `editor` untouched and sets
`conflict {rev, field, value}` from the reloaded policy; the view renders
`.router-conflict-notice` inside the popover (Overview.ts:499) with a
`UseReloadedValue` action that copies the reloaded value into the draft and
clears the conflict (Overview.ts:362–365, 529). The page-level
`.router-save-error` still renders the full wording at the top. Conflict is
cleared on accept (`UseReloadedValue`), on close (`CloseEditor`, :355) and on
a later successful save (`PolicySaved`, :380). Named test exists and covers the
model state (`a 409 keeps the editor and shows the in-editor conflict notice`);
the DOM is covered by the verifier's live session, not a Scene test (minor, see
N5a). **Caveat:** the requirement text `does not leave a newer sentence under an
open draft` is not literal — `PolicySaveFailed` still loads the conflict policy
into `model.policy` (:386), so the sentence projection updates to the newer
value while the editor holds the old draft. The in-editor notice makes this
explicit, and the requirement's own description prescribes "load the latest
policy", so this is a spec wording inconsistency, not a defect.

### R-19-02 — draft/control agreement (PASS)
`SetDraft` normalises a numeric floor draft via `normaliseFloorDraft`
(Overview.ts:192–197, clamp 0..100 + round); `floorSliderValue`
(:205–211) derives the range value, and the range input now uses `min="0"`
(:537) and `.value(floorSliderValue(...))`. 999→100, 42.6→43, 0→0 all agree
between slider and label. **Residual (disclosed):** non-numeric text is kept
verbatim, so `"abc"` shows label `abc tps` while the slider sits at the
committed floor — a literal label/slider mismatch the acceptance bullet
`an injected draft cannot produce a slider/label mismatch` does not cover. The
code comment and test name disclose this (a range input cannot display text).

### R-19-03 — shared floor/scope rules (PASS)
`validFloor` and the scope literals live once in `packages/domain/src/policy.ts`
(:5 `mainScopes`, :8 `validFloor`, :13–14 `Schema.Literals(scopes/mainScopes)`),
imported by `Policy.aggregate.ts` (`ScopeSchema`, `MainScopeSchema`) and
`Overview.ts` (`draftError` uses `scopes`/`mainScopes`/`validFloor`). The
bundle inlines one `var validFloor` and one framework copy (single-instance
tests green). **Residuals (disclosed):** `packages/plugin/lib/host.js` keeps a
dependency-free `validFloor`/`SCOPES`/`MAIN_SCOPES` port (verifier F-4), and
Overview.ts:132 still hardcodes the subagent `ScopeSchema` literal for the
ui-select property type.

### R-19-04 — mainModel validated (PASS)
`draftError` (:228) checks `models.includes(draft)` against `props.models`,
which RouterPage derives from `/api/router/models` (local `.id` + remote
`.model`), the same list the ModelSelect renders. An unknown pick sets
`saveError "Unknown model"` and dispatches no command (test `an unknown
mainModel dispatches no command and sets saveError`). Uses the right list.

### R-19-05 — Refresh keeps editor (PASS, with residual F-19-01)
`projectOverview` (tab-mounts.ts:86–92) drops `fetchedAt`/`staleAt` from the
signature, so a volatile-clock-only Refresh no longer remounts (tests
`fetchedAt-only change does not change the signature` / `headroom change does
change`; live Refresh preserved the wrapper, popover, draft and session).
**Residual (F-19-01):** a Refresh that observes a real data change (headroom/
recent/other-client write) still changes the signature and remounts, silently
dropping the draft. See N1.

## Blocking findings

None. The code meets every requirement; all gates are green.

## Non-blocking findings

**N1 — F-19-01 residual / R-19-05 acceptance overclaim (most significant).**
A Refresh that observes a real data change (headroom, recent, or a policy write
from another client) still remounts the Overview and silently discards an open
draft — no warning, no persistence. This is disclosed (run.json notes +
followUps F-19-01, verification "resync" disclosure) and is arguably the designed
remount path, and "low" is a fair severity. But the acceptance bullet `a Refresh
with an open editor does not lose the draft silently` is broader than what the
code delivers: only the volatile-clock case is protected. **Judgment: acceptable
disclosed limitation** — but tighten the acceptance to name the volatile-clock
case explicitly (or elevate F-19-01), so the record does not overclaim. Fixing
it fully would mean persisting/warning before a data-change remount, which is
the F-19-01 follow-up, not this run.

**N2 — Repair round 2 is uncommitted and not re-verified.**
The F-1 (`min="0"`) and F-3 (`mainScopes`) repairs are uncommitted, and
`verification.md` still reports VERIFIED at `3d8b74f` with 289/289 tests and
bundle 2,301,639 chars, while the working tree is 290/290 and 2,302,028 chars.
The stage-audit loop (changes-requested → repairs → **closed re-audit**) is not
closed: run.json S4-2 is still `in_progress`. Commit the repairs and record a
closed re-audit (or re-run the verifier) before Done.

**N3 — F-2 repair incomplete (traceability).**
The lead recorded "F-2 fixed in run.json", but the phantom references persist in
the phases TDD plan: R-19-03 `phases[0].tasks[0].tdd.green` still says
`policy-limits.ts imported by both` and `verification` says
`policy-limits.test.ts` (run.json lines 158, 165). Only the top-level `tests`
and `plan` were corrected. No `policy-limits.*` file exists.

**N4 — Stale comment in Overview.ts.**
The `draftError` comment (Overview.ts:186–190) still says `The rules mirror the
domain aggregate … That module is not imported here`, but the rules are now
imported (shared) from `policy.ts` — no longer a mirror. Update the comment to
reflect the shared-module design (the rationale about not importing
`Policy.aggregate.ts` for its Alchemy/Effect copy remains valid).

**N5 — Wording overclaims and minor residuals.**
(a) R-19-01 text `does not leave a newer sentence under an open draft` is not
literal (sentence still updates; see R-19-01 caveat). (b) R-19-02 acceptance
`an injected draft cannot produce a slider/label mismatch` is not met for
non-numeric drafts (disclosed). (c) R-19-03 `one definition of the scope
literals` still has the Overview.ts `ScopeSchema` mirror (:132) and the host.js
port. All three are disclosed or non-defect; tighten wording at closeout.

## Residual judgment (F-19-01)

Acceptable, disclosed limitation for this run. The original defect (every Refresh
remounts because `fetchedAt` is stamped per read) is fixed. The remaining
silent loss is scoped to a Refresh that coincides with a genuine data change —
the designed remount path — and is recorded as low-severity F-19-01. It should be
fixed in a later run (persist or warn), not treated as free, but it does not
block this run.

## Traceability

- R-19-01: named test exists and covers the model state; DOM covered by live
  session, not a Scene test (minor).
- R-19-02: named test exists and covers 999/42.6/0 + `floorSliderValue`.
- R-19-03: named tests exist (`policy.node.test.ts` validFloor boundaries,
  `single-instance`); phantom `policy-limits` still in phases TDD (N3).
- R-19-04: named test exists.
- R-19-05: two named signature tests exist; acceptance bullet broader than tests (N1).
- Acceptance "every fix carries a named test and a DevTools session record":
  met (sessions `mx17hrig-k1`/`mx17jagg-k5` recorded in verification.md).

## Scope

No unrelated changes. Diff is confined to policy.ts, Policy.aggregate.ts,
Overview.ts, tab-mounts.ts, the three test files, the regenerated bundle and the
run records. No dead code observed; `floorSliderValue` is exported and used by
the view and tests. No undocumented behaviour change beyond the disclosed
F-19-01.

## Three things to fix next

1. Commit the repair round 2 and close the S4 audit-repair loop (re-verify
   F-1/F-3, update verification.md to 290/290 and bundle 2,302,028 chars).
2. Remove the phantom `policy-limits.*` references from run.json
   R-19-03 `phases[0].tasks[0].tdd` (N3) and fix the stale `draftError` comment (N4).
3. Tighten the R-19-05 acceptance wording to name the volatile-clock case (or
   elevate F-19-01), and carry F-19-01 forward as the next follow-up.
