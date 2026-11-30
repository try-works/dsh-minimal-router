# Run 32 review — Activity table layout (T-037)

**Reviewer:** run32-reviewer (independent subagent; not the author, did not write the fix)
**Reviewed target:** commit `db1fafb` (with `781a04a`/`5c6f97c`, which touch run 24 only)
**Base:** `db1fafb^`
**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Verdict:** revise

I did not edit code, `run.json`, Paper, or any commit. This file is the only file I wrote.

---

## 1. What I inspected

- `/tmp/r32-review-brief.md`.
- `runs/32-activity-table-layout/run.json` (requirements, decisions, analysis, evidence, follow-ups).
- `git show db1fafb --stat` and the hunks in `packages/ui/src/PageFrame.ts`, `packages/ui/src/EvidencePages.ts`, `packages/plugin/client/RouterPage.ts`, `packages/ui/src/PageFrame.test.ts`, `scripts/verify-ui.mjs`.
- The pre-fix sources via `git show db1fafb^:...` (needed to test the "before" claims).
- `docs/assets/runs/32-activity-layout/layout-report.json` (25 probes).
- `docs/assets/runs/32-activity-table-layout/verify-ui/{report.json,layout.json,build-identity.json}`.
- The captures with an image-capable view: `activity-1440-before.png`, `activity-1440.png`, `activity-1180.png`, `activity-1024.png`, `activity-929.png`, `activity-390.png`.
- `docs/DSH-UI-CANONICAL.md` (Activity: "single full-width table + bottom record strip") and run 27's records.

I did **not** boot an independent DSH instance; the live evidence is the author's harness output. That is stated as a limitation in §7.

---

## 2. Commands and exact output

`node` is not on this session's PATH (`bash: node: command not found`). I used the DSH runtime Node v24.21.0 and prepended its bin to PATH; the required commands then run unchanged:

```
$ export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
$ node --version
v24.21.0

$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
✔ content CSS defines no page frame, gutter, width or rail layout (0.479958ms)
✔ the frame CSS lays out the rail by grid with no hard-coded rail width (0.11175ms)
✔ the frame footer wraps and shrinks at narrow widths (0.075417ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
✖ Paper matches run.json exactly: 24-tool-result-pruning (1.157417ms)
ℹ tests 431
ℹ pass 430
ℹ fail 1

(excerpt)
test at scripts/paper-sync.test.mjs:25:3
✖ Paper matches run.json exactly: 24-tool-result-pruning (1.157417ms)
  AssertionError [ERR_ASSERTION]: re-sync Paper with node scripts/paper-sync.mjs print and update the snapshot; never edit the json to match Paper
  + actual - expected
  + [
  +   { actual: 'S6 — live verification of the three arms on fresh instances (run24-verifier), then review', expected: "Blocked on Erik's scope decision (F-24-03): re-scope Run 24 to append-time pruning, or open a run for spawn-time compaction", kind: 'differs', node: 'THF-0' },
  +   { actual: '☐ S6 Verification', expected: '✓ S6 Verification', kind: 'differs', node: 'TH2-0' }
  + ]
  - []

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
32-activity-table-layout — Activity table layout: the railless frame never collapsed its grid
status: in_progress · paper: p-17-0
S1 done 1/1
S2A done 1/1
S2B done 1/1
S3 done 1/1
S4 done 1/1
S5 done 1/1
S6 done 1/1
S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)
```

The one suite failure is run 24, not run 32. `5c6f97c` changed `runs/24-tool-result-pruning/run.json` (nextAction and S6 status) without updating run 24's Paper snapshot, and `781a04a` also edited that file; the two failing node IDs correspond to the 5c6f97c edits. Support:

```
$ git show 5c6f97c -- runs/24-tool-result-pruning/run.json
@@ -270,12 +270,12 @@
     "S6": {
-      "status": "in_progress",
+      "status": "done",
...
-  "nextAction": "S6 — live verification of the three arms on fresh instances (run24-verifier), then review",
+  "nextAction": "Blocked on Erik's scope decision (F-24-03): re-scope Run 24 to append-time pruning, or open a run for spawn-time compaction",
```

Evidence provenance:

```
$ git status --porcelain=v1
?? .scratch/
?? docs/assets/runs/26-evidence-pages-broken/lead-check/
?? docs/assets/runs/32-activity-table-layout/

$ git ls-files 'docs/assets/runs/*/verify-ui/*' | sed 's#/[^/]*$##' | sort -u
docs/assets/runs/24-tool-result-pruning/verify-ui
docs/assets/runs/26-evidence-pages-broken/verify-ui
docs/assets/runs/27-one-page-skeleton/verify-ui
docs/assets/runs/28-design-tokens-scale/verify-ui
docs/assets/runs/29-states-spacing-hygiene/verify-ui
docs/assets/runs/30-build-id-handshake/verify-ui
```

`docs/assets/runs/32-activity-table-layout/` — the directory cited by E-32-02 — is untracked; every other run's verify-ui evidence is tracked.

Pre-fix CSS check:

```
$ git show db1fafb^:packages/ui/src/EvidencePages.ts | sed -n '126,140p'
.router-request { flex: 1 1 0%; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
...
$ git show db1fafb^:packages/ui/src/PageFrame.ts | sed -n '48,60p'
.page-body { display: grid; grid-template-columns: minmax(0, 8fr) minmax(0, 4fr); gap: 24px; ... }
```

There are no `@media (max-width: 1180px/1100px/900px)` rules and no `.router-table { overflow-x: auto }` in `db1fafb^`.

---

## 3. The six questions

### Q1. Is the root cause right, or is the fix papering over a different defect?

**Partly right, but the recorded root cause is misstated, and the fix is still correct.**

The failure Erik saw is explained by two real defects in the mounted page, not by the empty-grid story:

1. `ActivityPage` hard-coded `variant: "split"` (`db1fafb^:packages/ui/src/EvidencePages.ts`, now line 1082), while the canonical design is a full-width table. `RouterPage.frameFor()/variantFor()` only feed `EvidenceStatus`/`EvidenceNotice`; the ready page mounts its own `PageFrame` and ignored the shell's variant. That is the real cause of the split column in Erik's screenshot.
2. The six fixed cells are 52 + 150 + 150 + 90 + 90 + 80 = **612px**, and the split 8/12 column at 1024 is 437px. With `flex: 1 1 0%; min-width: 0`, the request cell got **0**, not 96: its sub-line wrapped one glyph per line and the row grew. There was no scroll container.

The railless CSS no-op ("declared in Run 27 but never applied") was a **latent** defect, not the cause of the reported failure: only Models, Routing and Activity render `.page-body` (`EvidencePages.ts:641,824,1108`); Overview and Engine render `.router-overview` / `.router-engine-grid` directly inside the frame and never had an empty 4/12 column. Activity itself was `split` before this commit, so the missing railless rule could not have caused Erik's screenshot. It is a prerequisite for the chosen fix (Activity becomes railless, which needs the rule), which is why both changes belong in the commit.

So: the mechanism is understood and the code changes match canonical `DSH-UI-CANONICAL.md:123` ("single full-width table + bottom record strip"); the write-up in S2A/DEC-32-02/PageFrame.ts overstates the blast radius and labels a latent defect "the root cause". Correct the record (see N1).

### Q2. Does the railless rule change any other tab in a way the run does not record?

**No other tab is affected by the railless rule.** Only Models/Routing/Activity render `.page-body`; Models/Routing stay split; Overview/Engine have no `.page-body` to collapse. The claim in `PageFrame.ts:56-60` and DEC-32-02 that Overview/Engine "still reserved an empty 4/12" is false.

There are two adjacent changes that do reach another tab, and they are recorded:

- `.router-table { min-width: 0; overflow-x: auto; }` (`EvidencePages.ts:129`) applies to the Models table too (`EvidencePages.ts:642`), turning Models overflow into an internal scroll. F-32-01 says "context cell dropped, table scrolls rather than stacking", so this is recorded, but only as a follow-up.
- `@media (max-width: 1100px)` hides `.router-context-cell` and sets `.router-model-cell { min-width: 0 }` for Models (`EvidencePages.ts:216-224`). DEC-32-04/S3 record this.

The new scroller would also hide table-level overflow from the gate (the table becomes "intentional"); the gate's current Models 0 result is the error-state blind spot in B1, not the scroller.

### Q3. Is the guard refinement legitimate, or does it weaken the frame-ownership rule?

**Legitimate, not a meaningful weakening.**

The refinement in `PageFrame.test.ts:29` drops lines containing `"@media"` from the `FRAME_LAYOUT` literal check. That is necessary because `@media (max-width: 1180px)` contains `"max-width: 1180px"`, which is exactly what the literal list forbids. The other guards are unchanged: `FRAME_MARKERS` still rejects `.page-frame`/`.router-page`/`.page-frame-footer` in content CSS, `NON_CANONICAL_SPLIT` still checks the whole string, and `PageFrameCss` still asserts the frame owns `padding: 32px` / `max-width: 1180px`. A content declaration like `max-width: 1180px` on its own line is still caught.

The only gap is mechanical: a declaration that shares a line with `@media` would be exempt too. The file's style is one rule per line, so this is a hardening note (N3), not a blocker.

### Q4. Do the layout assertions actually fail on the failure Erik saw? Name a probe value that would have been red before the fix.

**Yes, the gate would have been red, but not for the reason the run states.**

The run's "MEASURED BEFORE" numbers (`analysis[0]`: "row children 480 in a 437 column", "request cell 96px") are **not** the `db1fafb^` state. They match the intermediate tree after the 1180/1100/900 rules were added but before the railless rule: 52 + 110 + 70 + 80 + 72 = 384 fixed (gate hidden) + 96 request = 480. On `db1fafb^`, fixed cells are 612, the request floor is 0, and there is no scroll container.

Probe values that would be red on the real pre-fix page at 1024:

- `Activity / 1024 / overflowCount`: `.router-table` has `scrollWidth >= 612` and `clientWidth = 437` with no `overflow-x`, so the probe (`.page-body *`, `scrollWidth > clientWidth + 2`, not intentional) counts at least one overflowing element. **Red.** This is the closest analogue to Erik's "painting over the rail".
- `Activity / 1024 / requestWidth`: the pre-fix flex item collapses to **0**, which is `< 80` — **red**.
- `Activity / 1024 / maxRow`: the 0-width `.router-request-sub` wraps one glyph per line, so the row is far taller than 48 — **red** (not measured in the run).

Caveat: if one takes the run's own quoted pre-fix value of 96 literally, the `requestWidth < 80` assertion would **pass** the broken state. The run should raise that threshold (N2) so the width check is not weaker than the narrative.

### Q5. Is the scope cut (gate column hidden <=1100) acceptable, or does it hide data a user needs at a common laptop width?

**Acceptable only as a written, explicitly approved cut; it does hide a core per-row field at 1024/929.**

At 1024 and 929 the visible Activity columns are Time/Request/Model/Policy/Outcome/Decision; Gate is gone (`EvidencePages.ts:217`). The selected row's gate remains available in the record strip ("Queue floor · local") and the Gate filter still works, so the data is not lost. But the table is the scan surface for a routing decision, and gate is one of the canonical Activity fields (`DSH-UI-CANONICAL.md:126`); scanning gate across rows is no longer possible at the widths where Erik saw the failure.

DEC-32-04 and `notes` record the cut, and S5 records it as a decision. What is missing is approver: per AGENTS every scope cut is written into S5 "with reason and approver", and the run is still awaiting Erik. The top-level acceptance also says "a real six-column table at 1440, 1180, 1024 and 929", which is imprecise: 1440/1180 show seven columns and 1024/929 show six because gate is hidden. Fix the acceptance wording and get the cut approved; I would not block the fix on the cut itself.

### Q6. F-32-01 (Models overflows at 1180/1024) — should it block this run?

**F-32-01 itself should not block this Activity run. The gate's false green on Models should.**

Models is a pre-existing, low-severity, explicitly recorded follow-up and outside this run's Activity scope. But the new layout gate claims five tabs and reports Models clean at 1024 (`layout.json`: `overflowCount: 0`) while the run's own raw probe reports 18 overflowing elements for Models at 1024 (`layout-report.json`) and 13 at 1180. The contradiction is explained by the harness: after the forced-failure sweep the Models view is left in the decode error state, and the layout pass never refreshes it, so it probes a card with no `.page-body`, not the Models table (`verify-ui.mjs:187-207` then `317-349`). That is a verification defect in the deliverable this run adds. If the gate were fixed to render Models, it would fail at 1024 and the run would need either a Models repair or an explicit, approved exemption. So: do not block on F-32-01; block on the gate claiming to cover Models when it does not.

---

## 4. Blocking findings

**B1 — The layout-integrity gate never exercises the Models table, so R-32-03's five-tab acceptance is not met and the PASS overstates coverage.**
- `scripts/verify-ui.mjs` step 5b ends with the Models decode scenario (the last `FORCED_SCENARIOS` entry), leaving `views.models` in `error`. Step 6c-bis clicks the tabs only; nothing resets the Models view or refreshes. `fill()` mounts `EvidenceStatus` for an error view, and `EvidenceStatus` has no `.page-body` (`EvidencePages.ts:400-433`), so the Models probes find no table.
- Evidence in the run's own artifacts: `docs/assets/runs/32-activity-table-layout/verify-ui/layout.json` reports Models `overflowCount: 0` at 1024, while `docs/assets/runs/32-activity-layout/layout-report.json` reports Models `overflowCount: 18` at 1024 (13 at 1180). `report.json.results` contains Routing/Activity/Engine only; there is no Models capture.
- Consequence: the sentence "layout integrity: 20 probes across five tabs" is a count, not coverage; E-32-02's "layout integrity 20 probes at 1440/1024/929/390 across five tabs, PASS" is not evidence that Models is clean. R-32-03 says "five tabs at 1440/1024/929/390"; this fails.
- Repair: reset the Models view (Refresh/reload, or explicitly re-fetch after `Fetch.disable`) before 6c-bis, then reconcile the result with F-32-01, or scope the gate to Activity with an explicit waiver and narrow the acceptance.

**B2 — R-32-02 ("railless frame variant collapses the grid") has no named test.**
- The requirement's `tests` field says "layout-report: Activity probes show one-column body". `layout-report.json` contains overflow, row heights and request width — no page-body / grid-template-columns measurement. It cannot show one column.
- `PageFrame.test.ts` does not assert the railless rule either; it asserts the frame markers, the 8/4 split, and the footer, but not `.page-frame[data-variant="railless"] .page-body`.
- This is exactly the bug class the requirement exists to prevent ("declared but never applied"). Add a CSS-guard assertion in `PageFrame.test.ts` (matching the 8/4 test style), or a scene probe that reads computed `grid-template-columns`, and name it in R-32-02.

**B3 — The shipped gate does not meet the top-level acceptance it claims.**
- Top-level acceptance 3: "verify-ui fails on horizontal overflow, on a stacked cell, or on a row taller than 48px at any of the four desktop widths, for all five tabs." The implementation checks row height and request width only when `row.tab === "Activity"` (`verify-ui.mjs:342-346`). A stacked `.router-row` on Models/Routing, or a tall Overview/Engine cell, cannot fail the gate.
- The same acceptance names 1440, 1180, 1024 and 929; the gate probes 1440, 1024, 929, 390 (`verify-ui.mjs:323`). 1180 is covered only by the manual layout-report/capture.
- Either extend the gate (row-height assertions for other tables, add 1180) or narrow the acceptance with a recorded approval; today "acceptance met" is false.

**B4 — The verification evidence E-32-02 cites is untracked.**
- `git status` shows `?? docs/assets/runs/32-activity-table-layout/`: `report.json`, `layout.json`, `build-identity.json` and the captures are not in any commit, while every other run's verify-ui directory is tracked.
- E-32-02 has no commit ID and the evidence can change silently; a reviewer cannot freeze it. Commit the directory and cite the commit in E-32-02 before this run leaves Review.

---

## 5. Non-blocking findings

**N1 — The root-cause narrative overstates the railless blast radius.** Overview and Engine never render `.page-body`, so they never reserved an empty 4/12 column; and Activity was `split` before this commit, so the missing railless rule did not cause Erik's failure. Correct the comment at `PageFrame.ts:56-60`, the DEC-32-02 rationale, and S2A-1. The functional fix is still right.

**N2 — The "MEASURED BEFORE" values in `analysis[0]` are from an intermediate build, not `db1fafb^`.** 480 = 384 fixed (gate hidden) + 96 request matches the post-breakpoint column set; `db1fafb^` has 612 fixed and a 0 request. The Q4 conclusion (red pre-fix) still holds, but the record should use the real pre-fix values. Also correct the "six fixed cells (612px)" vs "row children 480" contradiction.

**N3 — The request-width assertion is weaker than the narrative.** The gate fails only at `requestWidth < 80`; the run calls 96px the broken state, and the <=900 CSS floor is itself 80px (`EvidencePages.ts:227`). Raise the threshold to at least the 96px floor, and preferably to the acceptance's 284px for >=929, so a near-collapse is red. The line filter in `PageFrame.test.ts:29` is also worth hardening to `line.trim().startsWith("@media")` rather than `line.includes("@media")`.

**N4 — F-27-01 is closed only in prose.** Run 27's `run.json` still lists F-27-01 with no `status`/`closedBy`; run 32 has no F-27-01 entry at all (only `sourceFollowUps`), while its Paper content says "F-27-01 closed by DEC-32-01". Record the closure machine-readably before Done.

**N5 — The full suite is red, for run 24.** 430/431; the one failure is `Paper matches run.json exactly: 24-tool-result-pruning`, caused by `5c6f97c` changing run 24's nextAction/S6 without its paper snapshot (`781a04a` also edited that file). E-32-02's "Suite 429/429" is stale. Attribute the failure in E-32-02 rather than claiming a green suite.

**N6 — S6's "five tabs captured" is not what the harness does.** `verify-ui.mjs` captures Routing/Activity/Engine at 1440 and 390 only; Overview and Models are probed but not captured. The 20 layout probes are not captures. Correct the summary.

**N7 — `gap: 0` on the railless page-body is an unrecorded spacing consequence.** It removes the 24px split gap (and the 16px <=760 gap) between Activity's table and record strip. The 1440 capture is acceptable, but the rule should probably keep a row gap; at minimum record it.

**N8 — Commit scope is mixed.** `db1fafb` also adds run 24's paper-content/coverage/map/snapshot and nine run-24 DevTools captures under a run-32 message, and the later run-24 commits are what leave the suite red. This is commit hygiene, not a run-32 defect.

---

## 6. What the fix gets right

- `ActivityPage` now mounts railless and `.page-frame[data-variant="railless"] .page-body` is a single `minmax(0, 1fr)` column (`PageFrame.ts:61-64`), so the table is full width and the record strip sits below it, matching `DSH-UI-CANONICAL.md:123`.
- The request cell has a floor (`min-width: 96px`), the sub-line is `nowrap + ellipsis`, and the breakpoints reduce fixed cells and hide gate/policy instead of squeezing the request column (`EvidencePages.ts:129-136, 206-228`).
- The finished captures show the reported failure gone: 1440 full width with rows 45px; 1180 7 columns; 1024/929 6 columns with gate hidden and rows 45px, request 284/413px; 390 mobile with 61px rows. No capture paints over the rail; the 1440-before capture shows the old split layout and the collapsed request cell for comparison.
- `PageFrame.test.ts` 3/3 passes, the layout probes are coherent where the page is actually rendered, `run-state` is valid, and Paper matches run.json (24 nodes).

---

## 7. Limitations

- I could view the PNG captures (image tool available) and did so at 1440-before, 1440, 1180, 1024, 929 and 390.
- I did not boot my own DSH instance, so I did not independently reproduce the forced-decode Models state or the live layout probes; B1 is established from the harness code path and the contradiction between the two committed/untracked evidence files, not from my own live session.
- I did not edit or re-run the run 32 Paper page; `paper-sync check` is the only Paper assertion I executed.

---

## 8. Verdict

**Verdict: revise**

The code fix is directionally correct and matches the canonical full-width Activity design, and the regression captures are credible. What is not ready is the run's verification contract: the new gate's Models probes are vacuous while the run's own raw evidence shows Models still overflowing, R-32-02 has no test, the stated acceptance (all five tabs, 1180, stacked cells) is broader than the gate, and the cited verify-ui evidence is untracked. Correct B1-B4 and the N1-N4 record items, commit the evidence, and re-request review. This is not Erik approval; the approval gate remains with Erik.
