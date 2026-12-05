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
$ export PATH="~/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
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
  +   { actual: 'S6 — live verification of the three arms on fresh instances (run24-verifier), then review', expected: "Blocked on Owner's scope decision (F-24-03): re-scope Run 24 to append-time pruning, or open a run for spawn-time compaction", kind: 'differs', node: 'THF-0' },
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
+  "nextAction": "Blocked on Owner's scope decision (F-24-03): re-scope Run 24 to append-time pruning, or open a run for spawn-time compaction",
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

The failure Owner'saw is explained by two real defects in the mounted page, not by the empty-grid story:

1. `ActivityPage` hard-coded `variant: "split"` (`db1fafb^:packages/ui/src/EvidencePages.ts`, now line 1082), while the canonical design is a full-width table. `RouterPage.frameFor()/variantFor()` only feed `EvidenceStatus`/`EvidenceNotice`; the ready page mounts its own `PageFrame` and ignored the shell's variant. That is the real cause of the split column in Owner's screenshot.
2. The six fixed cells are 52 + 150 + 150 + 90 + 90 + 80 = **612px**, and the split 8/12 column at 1024 is 437px. With `flex: 1 1 0%; min-width: 0`, the request cell got **0**, not 96: its sub-line wrapped one glyph per line and the row grew. There was no scroll container.

The railless CSS no-op ("declared in Run 27 but never applied") was a **latent** defect, not the cause of the reported failure: only Models, Routing and Activity render `.page-body` (`EvidencePages.ts:641,824,1108`); Overview and Engine render `.router-overview` / `.router-engine-grid` directly inside the frame and never had an empty 4/12 column. Activity itself was `split` before this commit, so the missing railless rule could not have caused Owner's screenshot. It is a prerequisite for the chosen fix (Activity becomes railless, which needs the rule), which is why both changes belong in the commit.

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

### Q4. Do the layout assertions actually fail on the failure Owner'saw? Name a probe value that would have been red before the fix.

**Yes, the gate would have been red, but not for the reason the run states.**

The run's "MEASURED BEFORE" numbers (`analysis[0]`: "row children 480 in a 437 column", "request cell 96px") are **not** the `db1fafb^` state. They match the intermediate tree after the 1180/1100/900 rules were added but before the railless rule: 52 + 110 + 70 + 80 + 72 = 384 fixed (gate hidden) + 96 request = 480. On `db1fafb^`, fixed cells are 612, the request floor is 0, and there is no scroll container.

Probe values that would be red on the real pre-fix page at 1024:

- `Activity / 1024 / overflowCount`: `.router-table` has `scrollWidth >= 612` and `clientWidth = 437` with no `overflow-x`, so the probe (`.page-body *`, `scrollWidth > clientWidth + 2`, not intentional) counts at least one overflowing element. **Red.** This is the closest analogue to Owner's "painting over the rail".
- `Activity / 1024 / requestWidth`: the pre-fix flex item collapses to **0**, which is `< 80` — **red**.
- `Activity / 1024 / maxRow`: the 0-width `.router-request-sub` wraps one glyph per line, so the row is far taller than 48 — **red** (not measured in the run).

Caveat: if one takes the run's own quoted pre-fix value of 96 literally, the `requestWidth < 80` assertion would **pass** the broken state. The run should raise that threshold (N2) so the width check is not weaker than the narrative.

### Q5. Is the scope cut (gate column hidden <=1100) acceptable, or does it hide data a user needs at a common laptop width?

**Acceptable only as a written, explicitly approved cut; it does hide a core per-row field at 1024/929.**

At 1024 and 929 the visible Activity columns are Time/Request/Model/Policy/Outcome/Decision; Gate is gone (`EvidencePages.ts:217`). The selected row's gate remains available in the record strip ("Queue floor · local") and the Gate filter still works, so the data is not lost. But the table is the scan surface for a routing decision, and gate is one of the canonical Activity fields (`DSH-UI-CANONICAL.md:126`); scanning gate across rows is no longer possible at the widths where Owner'saw the failure.

DEC-32-04 and `notes` record the cut, and S5 records it as a decision. What is missing is approver: per AGENTS every scope cut is written into S5 "with reason and approver", and the run is still awaiting Owner. The top-level acceptance also says "a real six-column table at 1440, 1180, 1024 and 929", which is imprecise: 1440/1180 show seven columns and 1024/929 show six because gate is hidden. Fix the acceptance wording and get the cut approved; I would not block the fix on the cut itself.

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

**N1 — The root-cause narrative overstates the railless blast radius.** Overview and Engine never render `.page-body`, so they never reserved an empty 4/12 column; and Activity was `split` before this commit, so the missing railless rule did not cause Owner's failure. Correct the comment at `PageFrame.ts:56-60`, the DEC-32-02 rationale, and S2A-1. The functional fix is still right.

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

The code fix is directionally correct and matches the canonical full-width Activity design, and the regression captures are credible. What is not ready is the run's verification contract: the new gate's Models probes are vacuous while the run's own raw evidence shows Models still overflowing, R-32-02 has no test, the stated acceptance (all five tabs, 1180, stacked cells) is broader than the gate, and the cited verify-ui evidence is untracked. Correct B1-B4 and the N1-N4 record items, commit the evidence, and re-request review. This is not Owner approval; the approval gate remains with Owner.

---

## Round 2

**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Target:** `1c85d30` (repairs) and `09601b6` (sync)
**Verdict:** revise

The Activity fix and the railless guard test are now real, the Models work is a genuine readability improvement, and the suite/typecheck are green. The verification gate is still not honest, however: its `.page-body` probe is unscoped, so four of the five tabs are not actually measured; Models is not guarded and at 1180px still does not fit; and the Paper page still carries the old 429/429 and a04715cf evidence.

### Round 2 commands and output

`node` is not on PATH; the DSH runtime Node v24.21.0 was prepended as in round 1.

```
$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
✔ content CSS defines no page frame, gutter, width or rail layout (0.545708ms)
✔ the railless variant actually collapses the page body to one column (0.104625ms)
✔ the frame CSS lays out the rail by grid with no hard-coded rail width (0.086761ms)
✔ the frame footer wraps and shrinks at narrow widths (0.062913ms)
ℹ tests 4 / pass 4 / fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
ℹ tests 432 / pass 432 / fail 0

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
... S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)

$ node_modules/.bin/tsc -p tsconfig.json && node_modules/.bin/tsc -p tsconfig.test.json
TSC_EXIT=0
```

Paper reads via the Paper MCP (file `01M886MM65ERCVH3JBN3RP81N8`):

```
XA1-0 (run32 S4 evidence) => "scripts/verify-ui.mjs --run runs/32-activity-table-layout/run.json — ... build id === served client build id (a04715cf...) ... layout integrity 20 probes at 1440/1024/929/390 ... Suite 429/429, tsc 0/0 both configs. · ... 3/3 that file, 429/429 whole suite."
X8W-0 (run32 S6) => "tsc 0/0 both configs; host build id === served client build id (a04715cf...) — E-32-02."
X8T-0 (run32 S6) => "Suite 429/429 (E-32-02) · packages/ui/src/PageFrame.test.ts guard 3/3 and 429/429 whole suite (E-32-03, DEC-32-06)."
X9G-0 (run32 S5) => "Activity is a real six-column table again ... E-32-02: new instance 52285, build ids equal, layout integrity 20 probes PASS, suite 429/429 ... F-32-01 stays open for Models."
THF-0 (run24) => "Blocked on Owner's scope decision (F-24-03): ..."
TH2-0 (run24) => "✓ S6 Verification"
```

The run24 Paper nodes do match the edited run24 snapshot, so the run24 sync in `1c85d30` is a legitimate read-back, not a silenced mismatch. The run32 Paper nodes do not.

### The four checks

**1. Does the fixed gate now fail on the pre-fix state?**

**Partly: yes for the Activity failure, no for the overflow assertion or for the Models per-glyph bug.**

- The Activity-specific checks would be red on `db1fafb^`: the request cell was 0 (or 96 by the run's quote) and the gate now fails `requestWidth < 140` (verify-ui.mjs:378); the request sub-line wrapped per glyph, so `maxRow > 48` fails (line 377). Those two queries are global but only Activity owns `.router-request` / `.router-activity-row`, and the Activity tab is active during its probe, so they are correctly scoped.
- The overflow probe is not red on the Activity pre-fix failure: at line 349 it queries `document.querySelector(".page-body")`, which after Models has mounted returns the **hidden Models page-body**, not Activity's. Activity's overflow is not measured.
- The pre-fix Models bug (model cell 10px, per-glyph wrap) would not fail the committed gate: with model min-width 0 the table fits at 1180 (530px fixed < ~540px column), the row grows but there is no Models row-height assertion, and every overflow element inside `.router-table` is excluded by the ancestor-scroller rule. The round-1 raw report's 13/18 elements live inside that scroller. No failing `layout.json` is committed; the "gate failed Models 13/17" claim is not reproducible from the committed artifacts.

**2. Is the Models fix real or does it just move the squeeze?**

**Real text fix, partial layout fix; at 1180px it moves the squeeze into a horizontal scroll, and the gate now defines that as a pass.**

- Fixed cells: state 88 + role 170 + Tps 66 + Kv 66 + Ttft 66 + Context 74 = 530. The model cell has `min-width: 120px` (EvidencePages.ts:64). With the row's 10px padding the table's minimum is ~660px.
- From the measured Activity 1180 request width 320 and the <=1180 Activity cells (514 including padding), the page content is 834px; the Models split main track is `(834 - 24) * 8/12 = 540px`. So at 1180 the Models table is ~660px in a 540px column: it scrolls horizontally by ~120px. At 1440 the main track is ~713px and it fits; at 1024 and 929 the role/context (and at 900 the num) cells are dropped, so it fits (~416px in 436/522px).
- This is a real improvement over per-glyph wrapping (the name/sub ellipsise, the model cell is readable), but it is not a fit at 1180; it is a contained scroll. The gate reports `overflow 0` only because `.router-table { overflow-x: auto }` and the new ancestor-scroller rule (verify-ui.mjs:343-346) exclude the table and all its cells. The harness records no Models cell width, table `scrollWidth`, or Models capture, so "Models overflow 0" cannot distinguish "fits" from "scrolls".
- F-32-01 is marked closed while the 1180 width it names still scrolls. Either drop role/context at <=1180 so the table fits, or record the 1180 horizontal scroll as accepted and reword F-32-01; either way add a Models row-height / table-scroll assertion.

**3. Is Overview's exemption honest?**

**The rationale is honest; the implementation is not. Overview and Engine are both measured against a hidden tab.**

- Overview is shell-mounted (`mountRouter`, root `.router-overview`, Overview.ts:717) and genuinely has no `.page-body`; exempting it from the page-body requirement is reasonable. Engine also has no `.page-body` (its content root is `.router-engine-grid`, EvidencePages.ts:1376) but it is **not** exempt.
- The probe is unscoped: `document.querySelector(".page-body")` (line 349) returns the first page-body in document order. Inactive tabs stay mounted (RouterPage keeps the wrapper and hides it; "a tab switch hides the inactive tab; its page stays mounted"), and Models is the first evidence tab mounted, so its hidden page-body is returned for every later probe.
- The committed `layout.json` proves it: `Overview.hasPageBody` is `false` at 1440 and `true` at 1180/1024/929/390, although Overview never renders a page-body; `Engine.hasPageBody` is `true` at every width, although Engine never renders one either.
- Consequences: (a) Engine passes the "page body" requirement on a hidden Models body and is not verified; (b) Routing/Activity/Engine overflow is measured on the hidden Models body, so a real horizontal overflow or an error state on those tabs is invisible to the gate (the exact B1 failure class is back, now for every tab except Models); (c) Overview has no substitute root check, so it is not layout-verified at all.
- Fix: select the active tab wrapper (`[data-router-tab]:not([hidden])` or a `data-active-tab` marker), then its own page root; for Overview check `.router-overview` and for Engine `.router-engine-grid` against the visible panel width, and assert the active wrapper's id equals the tab being probed. Also record `rootScrollWidth`/`clientWidth` per probe.

**4. Is the run's evidence now internally consistent (build id 2a8810c8, no stale 429/429 claim)?**

**The build id is consistent; the 429/429 and a04715cf claims are still present, in both run.json and Paper.**

- Consistent: `packages/plugin/lib/build-id.js` = `2a8810c8...f815`, `build-identity.json` committed/client/host = `2a8810c8...f815`, `report.json.handshake` result match, and E-32-02 names `2a8810c8`. 432/432 and tsc 0/0 reproduce.
- Stale in run.json: E-32-03 still says "3/3 that file, 429/429 whole suite"; the S6 todo still says "layout integrity 20 probes pass, five tabs captured"; R-32-03's acceptance still says "five tabs at 1440/1024/929/390" and its implementation "5 tabs x 4 widths"; the top-level acceptance 3 still says "four desktop widths".
- Stale in Paper: nodes XA1-0, X8W-0, X8T-0 and X9G-0 still say a04715cf / 20 probes / 429/429 / F-32-01 open / six-column table. `paper-content.json` and `paper-coverage.json` carry the same stale text.
- `paper-sync check` is green for the 24 mapped nodes (identity, acceptance, nextAction, stage ticks); the evidence nodes are not mapped, so the green does not validate them. `09601b6` only fixed the first acceptance line and nextAction; the evidence nodes were not refilled.
- So the answer is no: the run page contradicts run.json on the build id, probe count, suite count and F-32-01 status.

### Round 2 blocking findings

**R2-B1 — The page-body/overflow probe is unscoped and still produces false greens for Routing/Activity/Engine; Engine is not exempt though it has no page-body; Overview is not checked at all.**
Evidence: layout.json `Overview.hasPageBody` false at 1440 then true at 1180+; `Engine.hasPageBody` true at every width; only Models, Routing and Activity render `.page-body` (EvidencePages.ts:644/827/1111), Overview and Engine do not. The unscoped query at verify-ui.mjs:349 and the hidden mounted tab wrappers explain it. This defeats the new "fails when a tab shows a state" guarantee and the five-tab overflow acceptance. Repair as in check 3, then re-run and record the active wrapper/root per probe.

**R2-B2 — The ancestor-scroller exemption plus Activity-only row checks leave the Models fix unguarded; Models at 1180 still scrolls, and F-32-01's closure overclaims.**
Evidence: verify-ui.mjs:343-346 excludes everything inside `.router-table`; row/request assertions remain Activity-only (377-379); the table's minimum is ~660px vs a ~540px split main at 1180 (computation in check 2); `layout.json` records only `activityMaxCell` and no Models capture exists. A pre-fix Models per-glyph collapse would pass the current gate. Add Models/table scroll and row-height assertions, record a Models capture at 1180/1024, and either make it fit at 1180 or record the scroll and reword F-32-01.

**R2-B3 — B3 is only partly repaired: the acceptance record still says four widths/all five tabs while the gate is five widths and still checks stacked-cell/row only for Activity.**
The top-level acceptance 3 is unchanged; R-32-03 acceptance/implementation are unchanged; the gate's new 1180 width exists only in the loop and the test field. Rewrite the acceptance to the actual contract (five widths; overflow checked on each active tab; row height on every table; Overview's own root) or implement it.

**R2-B4 — The Paper page and run.json still carry stale evidence, so the sync gate is not met.**
E-32-03, S6, R-32-03 and paper-content/coverage are stale; Paper nodes XA1-0/X8W-0/X8T-0/X9G-0 were read via the Paper MCP and still show a04715cf/20 probes/429/429/F-32-01 open. `paper-sync` green covers only 24 unmapped-excluded identity/acceptance/nextAction/stage nodes. Update run.json, regenerate paper-content/coverage, refill the Paper evidence nodes, and re-run `paper-sync check` (ideally map the evidence nodes so the check covers them).

### Non-blocking / still open

- No Models capture exists at 1180/1024; the only Models evidence is the scroller-exempt layout probe. Add captures and a `scrollWidth` measurement.
- The `stateText` selector (`[data-router-state], .router-empty, .router-status`) does not match `EvidenceStatus`, which uses `data-evidence-state` / `.router-state`; diagnostic only today, but fix it with the scoping work.
- Round 1's N1 (root-cause narrative overstates the railless blast radius), N2 (the "MEASURED BEFORE" 480/96 values are post-breakpoint, not `db1fafb^`) and N4 (F-27-01 closure only in prose) are still unaddressed. N3 is addressed (threshold 140); N5 is addressed (432/432); N6 is still stale in run.json S6; N7 (railless `gap: 0`) is unaddressed.
- The gate comment still says "four widths" (verify-ui.mjs:319) while it loops five; fix the comment with the acceptance rewrite.
- The run24 snapshot edit in `1c85d30` is a genuine read-back (Paper THF-0/TH2-0 match), but it is still an unrelated run in a run32 commit; commit hygiene only.

### Round 2 verdict

**Verdict: revise**

The code changes are the right direction and the round-1 Activity bug is genuinely guarded by the Activity-specific checks. The gate's central claim is still false, though: its page-body query is unscoped, so Routing/Activity/Engine are measured on a hidden Models page body and Engine/Overview are not measured at all; the scroller exemption lets Models scroll at 1180 while the gate says overflow 0; and the Paper page still contradicts run.json on the build id, probe count, suite count and F-32-01. Fix R2-B1/B2/B3/B4, refill and re-sync the Paper evidence nodes, then re-request review. This is not Owner approval.

---

## Round 3

**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Target:** `f59a8cc`
**Verdict:** revise

The round-2 repairs are real: the probe is wrapper-scoped, the ancestor-scroller exemption is gone, the Models budget makes the table fit at 1180/1024/929, the suite is 433/433 and all five tabs now have 1440/929 captures. Two things are still wrong: the Models budget has a hole at 1280px that the harness's width set never visits (I ran it), and the harness never actually asserts that the wrapper it measured is the visible, clicked one. The Paper page also still carries the old evidence nodes.

### Round 3 commands and output

```
$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
ℹ tests 4 / pass 4 / fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
ℹ tests 433 / pass 433 / fail 0

$ node_modules/.bin/tsc -p tsconfig.json && node_modules/.bin/tsc -p tsconfig.test.json
TSC_EXIT=0

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
... S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)
```

Independent 1280px check (a copy of scripts/layout-check.mjs in /tmp with the width list changed to [1280], same current checkout/profile; the copy is not in the repo):

```
$ node /tmp/layout-check-1280.mjs --run /tmp/r3-1280/run.json
layout FAIL — 1280px Models: 3 element(s) overflow (DIV.router-table, DIV.router-row, DIV.router-row)
layout FAIL — 1280px Models: table needs 54px of horizontal scroll
EXIT=1

1280 Models cells: model 120, state 88, role 170, Tps/Kv/Ttft 66 each, context 74
  => 120 + 88 + 170 + 198 + 74 + 10 row padding = 660; the split main is ~606px.
```

The committed 25-probe run passes at 1440/1180/1024/929/390; every probe has one visible wrapper, the clicked name, the expected root, overflow 0, tableScroll 0 and rows 45 (Models/Activity). The 1280 run is the first sampled width where the budget stops fitting.

### The four checks

**1. Are the exclusion rules honest, or can they still hide a squeeze?**

**Mostly honest for form controls and ellipsis, but the custom-tag rule is a blanket escape hatch and the harness records nothing it skipped.**

- `INPUT/SELECT/TEXTAREA`, `SVG/CANVAS` and form controls legitimately have internal scrolling that is not page layout. The old ancestor-scroller exemption is gone; a squeezed `.router-table` is now caught by the element check itself, as the 1280 run proves (3 overflowing elements, 54px table scroll). The ellipsis rule now excludes only elements that declare ellipsis, and children are still checked.
- `isCustom(el) = el.tagName.includes('-')` excludes every custom element, including page-level hosts such as the Overview model picker. A custom host whose border box overflows its parent is not checked, and the harness does not record the excluded tag or its `scrollWidth`/`clientWidth`, so a reviewer cannot audit what was skipped. Only vendor shadow-DOM internals should be exempt; the host box should still be checked and the exclusions should be written to `layout.json`.
- `isEllipsis` does not require an actual clip (it ignores `overflow`), so an element with `text-overflow: ellipsis` but visible overflow is skipped even if it paints outside its box. Require `overflowX === 'hidden'` (or clip) for the exemption.
- The capture set (all five tabs at 1440/929) shows no visible custom-element break: Overview's select chips and Engine fit. So this is a latent auditability hole, not an observed failure in this run.
- `cells` in `layout.json` has a spurious leading `0` (layout-check.mjs:144); the Models widths after it are correct, but the evidence array is malformed.

**2. Is the "exactly one visible wrapper" assertion real given the shell keeps tabs mounted?**

**The count is real; the identity is not. The harness can still measure a hidden wrapper and pass.**

- `visible = all.filter((w) => !w.el.hidden && getComputedStyle(w.el).display !== 'none')` and `visibleTabs.length !== 1` are real checks, and the committed `layout.json` has exactly one visible wrapper per probe.
- But `active = all.find((w) => w.name === String(tabName).toLowerCase())` selects the clicked tab's wrapper **by name**, regardless of visibility, and `activeTab: active.name` + `if (probe.activeTab !== probe.tab.toLowerCase())` is tautological: it compares the value it just selected. If a click fails after all five wrappers have been mounted, `root` is the hidden clicked wrapper (its `.page-body` / `.router-overview` is still in the DOM), `hasRoot` is true, `overflowCount`/`tableScroll`/`maxRow` read 0, and the probe passes with `visibleTabs` naming a different tab. That is the round-2 hidden-tab false green one layer deeper.
- The current run's `layout.json` does record `visibleTabs: [tab]` on all 25 probes, so the evidence is trustworthy; the guard is not. Fix: use `visible[0].el` as the root and fail unless `visible.length === 1 && visible[0].name === tabName.toLowerCase()` (and keep the clicked/visible names in the report).

**3. Does layout-check actually fail on the pre-fix state?**

**Yes, by reasoning from the probe values; I did not boot a `db1fafb^` instance.**

- Pre-fix Activity at 1024: `.router-table` has `scrollWidth 612` vs `clientWidth 437` (no scroll container in `db1fafb^`). The new probe has no scroller exemption, so `.router-table` and the rows are counted as overflow; `tableScroll` is 175 > 4; `requestWidth` is 0 (or 96 by the run's older quote) < 140; rows are taller than 48. Red on at least four assertions.
- Pre-fix Models at 1180: model cell min-width 0 wraps the name per glyph; the row is taller than 48px, and `maxRow` now queries `.router-row` as well (layout-check.mjs:136,172), so it fails even though the table may not scroll horizontally. Red.
- The 1280 failure above is a live demonstration that the harness detects a real width-overflow, not just the pre-fix data. The harness itself is sound; the width sample is not.

**4. Is the Models budget defensible (dropped state/role/context/numerics), or does it remove information a user needs?**

**The budget is not defensible as implemented: it has a hole at 1280 and it drops more than it needs to.**

- At 1180 the budget hides state and role; the captured 1180 table is model + Tps/Kv/Ttft/context and fits (tableScroll 0, cells: model 257, state 0, role 0, nums 66 each, context 74). At 1024/929 it also hides context and two numerics; the captured table is model + Tps only. At 390 all numerics go.
- The 1280 run shows the discontinuity: at 1280 (>1240) state and role are shown again, the table minimum is 660px in a ~606px column, and it scrolls 54px. The CSS comment "so the table never needs a horizontal scrollbar" and DEC-32-11 "The table may not need horizontal scroll at >=1024" are false at a common laptop width. The breakpoint needs to be ~1360 (or the harness needs 1280/1366 and a role-only drop), not 1240.
- Information removal: State/Role are scan-critical for a model picker; context, KV and Ttft are comparison metrics. The selected-model detail pane retains them for one row, so the data is not lost outright, but comparing rows now requires clicking each one. At 1180, keeping state and dropping only role would fit (490px < ~540px), so the budget over-drops; at 1280 it under-drops. This is a design cut for Owner, like the Activity gate column (F-32-02), and it currently has no approver or follow-up. F-32-01 is marked closed with old wording that no longer describes the 1240/1100/900 budget.
- Recommendation: raise the state/role breakpoint to fit 1280 (or add 1280 to the harness and keep the cut), record the Models column budget as a scope cut with approver, and keep the detail-pane mitigation explicit.

### Round 3 blocking findings

**R3-B1 — The Models budget fails at 1280px and the harness never probes 1280.** Independent run: `layout FAIL — 1280px Models: 3 element(s) overflow … table needs 54px of horizontal scroll` (model 120 + state 88 + role 170 + 3×66 + context 74 + 10 padding = 660 vs ~606 main). The 1240 media breakpoint is ~120px too low; the "no horizontal scroll at >=1024" acceptance is violated at a common laptop width. Add 1280 (and ideally 1366) to layout-check.mjs, raise the budget breakpoint to fit, and re-run; the 25-probe PASS is a sample, not a proof.

**R3-B2 — The active-tab identity assertion is tautological.** `activeTab` is selected by name and then compared to the clicked name; nothing requires the visible wrapper to be the clicked one. The committed data has the right `visibleTabs`, but the harness can still measure a hidden wrapper and pass. Use the visible wrapper as the root and fail unless `visible.length === 1 && visible[0].name === tabName.toLowerCase()`.

**R3-B3 — The run/Paper evidence still carries stale values.**
- run.json: E-32-03 still says "3/3 that file, 429/429 whole suite"; R-32-03 acceptance still says "five tabs at 1440/1024/929/390" (implementation is 1440/1180/1024/929/390); S2B-1 still "assert at four widths"; S4-1 still "25-probe layout report + captures at 929 and 1440"; DEC-32-05 still four widths/1440/1024/929/390; DEC-32-07 still says overflow is judged "only where no scroller sits in the ancestor chain" (the exemption is gone); DEC-32-08 still names 1180/1100/900 for the Models budget (now 1240/1100/900); DEC-32-11 says the table "may not need horizontal scroll at >=1024" (false at 1280); F-32-01's closure text describes the old budget.
- Paper nodes still contradict the run (read via Paper MCP): **XBP-0** (old acceptance: six-column, 44px, four widths), **XAY-0** (S2B plan: four widths, no 1240), **XA1-0** (S4: 52285, a04715cf, 20 probes, 429/429, 3/3), **X9G-0** (S5: six-column, 20 probes, 429/429, F-32-01 open), **X9D-0** (decisions: DEC-32-05 four widths; has 01–06, not 07–11), **X8W-0** (S6: a04715cf), **X8T-0** (S6: 429/429, 3/3), **X8N-0** (S6: 52285, 20 probes, 1440/1024/929/390). XCQ-0 and XCN-0 are current. `paper-sync check` is green only for the 24 mapped identity/acceptance/nextAction/stage nodes; the evidence nodes are unmapped, so the green does not cover them.
- Build id 2a8810c8 is consistent in `build-id.js`, `build-identity.json`, the report handshake and E-32-02, but XA1-0/X8W-0 still say a04715cf; the stale 429/429 claim also remains in E-32-03 and X8T-0.

**R3-B4 — The Models information cut has no approver and no follow-up.** State/role/context/Kv/Ttft are removed from the table at 1180/1024/929; the detail pane retains them for the selected row only. The budget is a visible change to another page, recorded only as DEC-32-11, not as an Owner'scope cut. Add a follow-up (as F-32-02 was for Activity) or get the cut approved; the F-32-01 closure should say what the budget actually drops.

### Non-blocking / still open

- `isCustom` excludes all custom tags and the harness does not log exclusions; record excluded tag/box or narrow the exemption to known vendor shadow-DOM hosts. `isEllipsis` should require an actual clip.
- `stateText` queries `[data-router-state]`/`.router-empty`; `EvidenceStatus` uses `data-evidence-state`/`.router-state`, so state diagnostics are usually null. The root check still fails, so it is diagnostic only.
- The `cells` array has a leading `0` (layout-check.mjs:144).
- The harness does not record the served build id; the captures show the new Models budget at 929 and the build id is unchanged by DEC-30-01, but a stale-bundle probe would not be detectable from `layout.json` alone.
- `verify-ui` still writes `report.json` before spawning the layout check (step 6f), so `report.json.failures` never includes a layout failure; the process exit code does. Include the layout result in the report or write it after 6f.
- The old `docs/assets/runs/32-activity-table-layout/verify-ui/layout.json` (round-2 20-probe evidence) is still tracked while the run now cites `runs/32-activity-table-layout/evidence/layout/layout.json`; label/remove the old one to avoid two layout reports.
- Round 1's N1 (root-cause narrative overstates the railless blast radius), N2 (the "MEASURED BEFORE" 480/96 values are post-breakpoint) and N4 (F-27-01 closure only in prose) remain unaddressed; N7 (railless `gap: 0`) remains.
- The 1440/929 captures are a good addition; there is no 1280 capture, which is where the budget fails.

### Round 3 verdict

**Verdict: revise**

The wrapper-scoped harness and the removal of the scroller exemption are the right repairs, the 433/433 and tsc 0/0 evidence reproduces, and the 1440/929 captures show the tables fit at those widths. But the budget fails at 1280 (54px scroll, 3 overflowing elements) and the harness does not sample it; the active-tab assertion is tautological; and the run/Paper evidence still carries the old 429/429, a04715cf and 20-probe claims (E-32-03, XA1-0, X8W-0, X8T-0, X9G-0, X8N-0, XBP-0, XAY-0, X9D-0). Fix R3-B1/B2/B3/B4, add 1280 to the harness, record the Models cut for Owner, and re-request review. This is not Owner approval.

---

## Round 4

**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Target:** `75d628f`
**Verdict:** revise

The 1280 squeeze is fixed and probed, the identity assertion is real now, the skip list is recorded, and the Paper nodes are current. But the 30-probe sample still misses a breakpoint boundary: I ran the harness at 1101 and it fails, while 1361 passes. The 4px table-scroll tolerance and the 2px element-overflow threshold also disagree, so the boundary fails on the stricter rule. A few run.json fields remain stale.

### Round 4 commands and output

```
$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
ℹ tests 4 / pass 4 / fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
ℹ tests 433 / pass 433 / fail 0

$ node_modules/.bin/tsc -p tsconfig.json && node_modules/.bin/tsc -p tsconfig.test.json
TSC_EXIT=0

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
... S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)
```

Boundary check (a copy of `scripts/layout-check.mjs` in /tmp with `WIDTHS = [1361, 1101]`, same current checkout/profile; the copy is not in the repo):

```
$ node /tmp/layout-check-boundary.mjs --run /tmp/r4-boundary/run.json
layout FAIL — 1101px Models: 4 element(s) overflow (DIV.router-table, DIV.router-row, DIV.router-row, DIV.router-row)
EXIT=1

1361 Models: tableScroll 0, overflow 0, cells model 120 / state 88 / role 170 / nums 66×3 / context 74
1101 Models: tableScroll 3, overflow 4, cells model 120 / state 88 / role 0 / nums 66×3 / context 74
  => row content 490px in a ~487px column: 3px of real overflow, under the 4px tableScroll
     tolerance but above the 2px element-overflow threshold.
```

All other widths/tabs at 1361 pass; 1101 fails only Models. The committed 30-probe PASS is at 1440/1280/1180/1024/929/390, so it does not see 1101.

### The four checks

**1. Can the 30-probe sample still miss a boundary the breakpoints create?**

**Yes, and it does: 1101px Models fails the harness's own overflow assertion.**

- The Models budget now reads: role drops at `<=1360`, state/context/extra numerics at `<=1100`, all numerics at `<=900`, model floor 120. At exactly 1100 the state/context/numeric step is applied and the table fits; at 1101 the step is gone, the row needs 490px in a ~487px split main, and the table and three rows overflow by 3px. The 30-probe set jumps from 1180 to 1024 and never samples the 1100/1101 edge.
- The gate's own rules disagree about that 3px: `tableScroll > 4` would pass it, but the element filter (`scrollWidth > clientWidth + 2`) fails the table and rows. The acceptance text says both "horizontal overflow" and "more than 4px of scroll"; the harness currently enforces the stricter 2px on the table. Either apply the 4px tolerance consistently to the table and its rows, or lower the tableScroll failure to 2px; either way, sample 1101.
- The 1360/1361 edge passes: at 1361 role is visible, the row is 660px in a ~660px main, tableScroll 0. The 1100/1101 edge is the real miss. Adding 1101 (and 1361) to `WIDTHS` is the minimal repair; moving the 1100 breakpoint to ~1120 is the alternative. The DEC-32-12 claim "the widths now include the boundary cases the breakpoints create" is not true of 1101.

**2. Is the auditable skip list enough, or should each skipped element be justified?**

**A good improvement, still not sufficient to prove no hidden squeeze.**

- The probe now skips only `ui-*` tags and form controls, records `skippedCustom` (tag.class, first 6) in `layout.json`, and requires ellipsis **and** a clipping `overflowX`. That is materially better: Overview records the six `ui-select*` parts, Engine the two `input.router-input`s, and no page content is silently skipped without a name.
- But it truncates at six without a total count; a seventh skipped element is invisible. It does not record why each element is skipped (vendor vs form) or the element's box/`scrollWidth`; a vendor host whose border box overflows its parent is still skipped. The field name `skippedCustom` also includes the form controls (`input.router-input`), which is misleading.
- Recommendation: record a total `skippedCount` and each skipped element's tag/class/reason and bounding box; or skip only the vendor **internals** and still check the host box against its parent. No visible break appears in the 1440/929 captures, so this is a latent auditability hole rather than an observed failure.

**3. Does the layout check now genuinely gate verify-ui?**

**By code, yes; the committed evidence does not yet exercise the integration.**

- `verify-ui.mjs` now spawns `layout-check.mjs` before `report.json` is written, pushes the failure into the same `failures` array, and the final exit code is derived from that array. A layout failure lands in the same report and the same exit code; the ordering is correct.
- What is not evidenced: the committed `docs/assets/runs/32-activity-table-layout/verify-ui/report.json` is the round-2 report (no layout result), while E-32-02 cites a standalone `layout-check.mjs` run. There is no committed verify-ui run after the reordering, so "verify-ui gates on layout" is code-inspected, not live-tested. Run verify-ui once end-to-end and commit the report; a forced layout failure would be even better.
- `layout.json.servedBuildId` is `{"banner":null,"script":null}`: the selector looks for a script URL containing `index.js`, but the router client is `.../plugin/client.js`, so the served script URL is not recorded and the build id is not verified by the layout harness. E-32-02's `2a8810c8` is the verify-ui handshake on a different instance. Record the actual router client URL (or the page's build id) so the layout captures are attributable to the served bundle.

**4. Is the Models cut documented well enough for Owner to accept or reject?**

**Substantially yes, with two gaps.**

- F-32-03 now exists and names the cut: state `<=1100`, role `<=1360`, context `<=1100`, extra numerics at narrower widths, values retained only in the selected-model detail pane, "Owner to approve the cut or ask for a compact-row design instead." DEC-32-08/11 record the same budget and DEC-32-09 records the Activity gate cut. The Paper S5 node names both F-32-02 and F-32-03.
- Gaps: F-32-03 says "extra numeric cells at narrower widths" rather than the exact `<=900` all-numerics rule, and there is no 1280 capture although 1280 is the width where role disappears. Add the 1280 Models capture and the exact 900px clause; then Owner has the pixels and the rule to accept or reject. The 1101 3px step should be fixed before the cut is presented, so the approval is not against a table that can scroll at a boundary.
- The information removed is real (state/role/context/Kv/Ttft), but the detail pane mitigates it for the selected row; the compact-row alternative in F-32-03 is the right question for Owner.

### Round 4 blocking findings

**R4-B1 — The 1101px Models boundary fails the layout harness, and the 30-probe sample misses it.** Independent run: `1101px Models: 4 element(s) overflow …` with tableScroll 3 (row 490 vs ~487 main; model 120 + state 88 + 3×66 + context 74 + 10). The element filter's 2px threshold and the tableScroll 4px threshold are inconsistent; the acceptance says both. Add 1101 (and 1361) to `WIDTHS` and make the tolerance one policy, or move the 1100 breakpoint to ~1120 so the step is inside tolerance; rerun and update the 30-probe evidence.

**R4-B2 — Some run.json fields are still stale after the rewrite.** S6-1 still says "Layout harness PASS 25 probes … two review rounds repaired" (now 30 probes, three rounds); R-32-03 implementation still says "5 tabs x 1440/1180/1024/929/390" (missing 1280 while the acceptance/tests include it); DEC-32-05 still says "five tabs at 1440/1024/929/390" (superseded by the 30-probe/1360 budget; the added note does not fix the first sentence); S5-1 still says "Summary/decisions (6)" (12 decisions now); S3-1 still says "Models context cell dropped <=1100" (role at 1360/state at 1100). E-32-02, E-32-03, E-32-07 and the Paper nodes are current.

### Non-blocking / still open

- `skippedCustom` truncates at six with no count/reason/box; record a total and each skip's reason (vendor/form) and bounding box. `skippedCustom` also contains form inputs; the name overstates "custom".
- `layout.json.servedBuildId.script` is null (the selector expects `index.js`; the client is `client.js`); record the real URL/build id.
- The layout harness does not record the served build id; the E-32-02 `2a8810c8` comes from the separate verify-ui handshake. Add the handshake result to `layout.json` or make the layout instance check it.
- The committed verify-ui report predates the reordering; run verify-ui end-to-end (and ideally force one layout failure) and commit the report.
- Round 1's N1 (root-cause narrative overstates the railless blast radius), N2 (the "MEASURED BEFORE" 480/96 values are post-breakpoint) and N4 (F-27-01 closure only in prose) remain unaddressed; the `analysis` block is unchanged.
- There is no 1280 Models capture; 1440/929 exist. Add 1280 for the F-32-03 approval.
- The old `docs/assets/.../verify-ui/report.json` is round-2 evidence; label it historical or re-run verify-ui and replace it.

### Round 4 verdict

**Verdict: revise**

The round-3 blockers are substantively fixed: 1280 is probed and fits, the visible-wrapper identity is enforced, skips are recorded, ellipsis requires a clip, the Paper nodes are current, and 433/433 and tsc 0/0 reproduce. The remaining blocker is a real boundary: the 1100/1101 Models step produces 3px of overflow and the harness fails at 1101, while the 30-probe sample never looks there; the 2px element and 4px table tolerances also disagree. Fix R4-B1/B2 (add 1101/1361 or move the breakpoint, align the tolerance, refresh S6/R-32-03/DEC-32-05/S5/S3), run verify-ui end-to-end, then re-request review. This is not Owner approval.

---

## Round 5

**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Target:** `b00ecfb`
**Verdict:** revise

The 1101 boundary is fixed (state now drops at 1180, so 1101 fits), the 2px policy is consistent, verify-ui ran end to end, the 1280 captures exist, F-32-03 is specific, and the Paper nodes are current. The sample's "both sides of every breakpoint" claim is still false: it samples 1360, 1180 and 1100 but not 900 or 760, and at exactly 760 the harness false-fails a legitimate mobile layout. A few run.json fields still say 4px/30 probes.

### Round 5 commands and output

```
$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
ℹ tests 4 / pass 4 / fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
ℹ tests 433 / pass 433 / fail 0

$ node_modules/.bin/tsc -p tsconfig.json && node_modules/.bin/tsc -p tsconfig.test.json
TSC_EXIT=0

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
... S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)
```

Intermediate-width check (a copy of `layout-check.mjs` in /tmp with `WIDTHS = [1200, 1110, 1190, 1150, 1000, 950, 901, 900, 761, 760]`, current checkout/profile):

```
$ node /tmp/layout-check-mid.mjs --run /tmp/r5-mid/run.json
layout FAIL — 760px Models: a row is 61px tall
layout FAIL — 760px Activity: a row is 61px tall
layout FAIL — 760px Activity: request column only 0px
EXIT=1

1200 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=232
1110 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=250
1190 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=222
1150 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=290
1000 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=484
 950 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=434
 901 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=385
 900 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=454
 761 Models tbl=0 over=0 ; Activity tbl=0 row=45 req=371
 760 Models tbl=0 over=0 row=61 ; Activity tbl=0 row=61 req=0
```

The committed 55-probe run passes at its 11 widths, and 1101/1361 are 0 (state drops at 1180). The only failure in the wider sweep is the harness's own treatment of the 760 breakpoint.

### The four checks

**1. Are 55 probes enough, or does the sample still need intermediate widths (e.g. 1200, 1110)?**

**The both-sides strategy is right and 1200/1110 are fine, but the sample does not cover "every breakpoint" and 760 is wrong.**

- 1200, 1110, 1190, 1150, 1000, 950, 901, 900 and 761 all pass with overflow 0 and tableScroll 0. Within an interval the hidden-column set is constant and the split main grows with the viewport, so the tightest point is the lower boundary; sampling both sides of each step is sufficient, and no intermediate width between 1101 and 1360 or 929 and 1100 is needed.
- The CSS breakpoints are 1360, 1180, 1100, 900 and 760. The 55-width list samples 1361/1360, 1181/1180 and 1101/1100, but **not 901/900 and not 761/760**. S6-1 and DEC-32-13's "BOTH sides of every breakpoint" is therefore false as written; DEC-32-13 itself lists only three pairs.
- The 760 case is not just unsampled, it is a harness bug: the CSS mobile layout applies at `max-width: 760` (61px rows, request hidden), but the assertions use `probe.width >= 760` for `maxRow > 48` and the Activity request check, so exactly 760 fails a legitimate mobile layout. The fix is `> 760` (or `>= 761`) for those two checks, plus 761/760 in the sample and 901/900 for the 900 breakpoint. The 900/901 pair itself passes; no layout change is needed there.
- So: 55 probes are enough for the three boundaries they sample, but not for the claim "every breakpoint"; add 901/900 and 761/760 (and fix the 760 threshold) or narrow the claim.

**2. Is the 2px tolerance defensible as the single policy?**

**Yes, as a single policy — it is strict but coherent, and the 1101 fix shows the budget has margin.**

- The element filter (`scrollWidth > clientWidth + 2`) and the table rule (`tableScroll > 2` at >=1024) now agree; the previous 2px-vs-4px contradiction is gone. At 2px pass, at 3px fail is a consistent line, and the committed 1101/1361/1280/1180/1100 probes are all 0 rather than sitting on the edge.
- It is strict: a 2.1px fractional difference would fail, and that depends on devicePixelRatio and font rendering. The harness runs at deviceScaleFactor 1; if it is ever run at 2x or with different fonts, expect some 1–2px churn. Document that the 2px allowance is for integer rounding at DPR 1, or run the harness at DPR 2 as a second pass. This is a calibration note, not a reason to widen the policy.
- The 760 failure is **not** the tolerance; it is the `>=760` mobile-threshold bug. Fixing that is independent of the 2px choice.

**3. Does the live verify-ui line constitute the evidence I asked for, or do I want a deliberate layout failure recorded?**

**The line proves the green path ran; it is not persisted, and the red path is still unproven. I want both a persisted layout result and a deliberate failure.**

- The live output "layout check: layout PASS — 55 probes …" is not in `report.json`: the report has no `layout` key, no probe count, and no layout path; its `failures` is `[]`. R-32-03's tests field says "verify-ui report.json records the layout check result" — that is false. Add `layout: {status, probes, reportPath}` (or the harness's final line) to the report, so the pass is auditable without the terminal scrollback.
- A green integration does not prove a layout failure reaches the same report and exit code. One deliberate failure run (temporarily point the harness at a known-failing width, or a unit test that stubs a non-zero exit) should be recorded; the code path is simple, but the run's acceptance is about failing, not only passing. I would require this before Done; it is an evidence gap, not a layout defect.

**4. Is F-32-03 now specific enough for Owner?**

**Yes.**

- F-32-03 names all four drops with widths: role `<=1360`, state `<=1180`, context `<=1100`, extra numerics `<=1100`, all numerics `<=900`; it says the values remain in the selected-model detail pane, cites captures at 1440/1280/929 (the 1280 capture is now committed), and gives Owner the two options ("approve the cut or ask for a compact-row design"). DEC-32-08/11 supply the fit rationale ("each step must fit the next width down"). That is enough to accept or reject.
- The only thing I would add is a one-line "why these widths": the split content column is ~606px at 1280, ~487px at 1180, ~446px at 1101, so each step has to fit the next width down. The decision rationale already implies it; F-32-03 does not need more.

### Round 5 blocking findings

**R5-B1 — The 55-probe sample is not "both sides of every breakpoint": 900 and 760 are missing, and 760 false-fails the harness.** My sweep at 1200/1110/1190/1150/1000/950/901/900/761 passes with overflow 0 and tableScroll 0; at 760 Models and Activity rows are 61px and Activity request is 0 because the mobile layout applies, but the harness's `>=760` row/request conditions treat 760 as desktop and fail. Add 901/900 and 761/760, change the row/request conditions to `> 760` (or `>= 761`), and rerun; 55 probes are not enough while the claim says every breakpoint.

**R5-B2 — Stale/incorrect run.json fields remain.** R-32-03 acceptance still says "table scroll > 4px at >=1024 fails" (the harness and top-level acceptance are 2px); R-32-03 also says "five tabs at 1440/1280/1180/1024/929/390" while the implementation is 11 widths; R-32-01 tests still cite the 25-probe `docs/assets/…/layout-report.json`; S4-1 still says "30-probe layout report (1440/1280/1180/1024/929/390)"; R-32-03 tests claims report.json records the layout check result (it does not); S6-1 and DEC-32-13 say "both sides of every breakpoint" (only three pairs are listed/sampled); Paper X8N-0 repeats "both sides of every breakpoint". Update these with the actual 11-width sample (or 15 after the fix), the 2px rule, and the persisted layout result.

**R5-B3 — The verify-ui integration has only green-path evidence.** The live line is terminal-only; report.json has no layout record; no deliberate layout failure was run through verify-ui. Add a `layout` record to report.json and one recorded red-path run (or a unit test of the non-zero-exit propagation). This is evidence, not layout code, but the run's acceptance is about the gate failing.

### Non-blocking / still open

- `skippedCustom` now records a `skippedCount` (Overview 32, first 20 listed) and `servedBuildId` now records the real script URLs; both are improvements. The skipped list still does not justify each element (reason/box), and `servedBuildId` is a script list, not a build id; the verify-ui handshake remains the build-id evidence.
- The 2px policy is strict; document DPR 1 / integer rounding, or add a DPR 2 pass.
- F-32-03 is specific; add the "why these widths" line only if it helps Owner.
- Round 1's N1 (root-cause narrative overstates the railless blast radius), N2 (the "MEASURED BEFORE" 480/96 values are post-breakpoint) and N4 (F-27-01 closure only in prose) remain; the `analysis` block is unchanged.
- The old docs/assets verify-ui report was replaced in b00ecfb; the current report is the live one, but it has no layout record (R5-B3).

### Round 5 verdict

**Verdict: revise**

The round-4 blocker (1101) is fixed, the 2px policy is coherent, F-32-03 is specific, the 1280 captures exist, and Paper is synced. The remaining blockers are boundary completeness and record accuracy: the sample omits 900/760 while claiming every breakpoint, and at exactly 760 the harness fails a legitimate mobile layout; R-32-03 still says 4px/six widths, R-32-01/S4 still cite 25/30 probes, and the verify-ui report does not persist the layout result or a red-path run. Fix R5-B1/B2/B3, add 901/900 and 761/760 with a `> 760` threshold, record the layout result and one deliberate failure, then re-request review. This is not Owner approval.

---

## Round 6

**Reviewed:** 2026-11-30 (Asia/Shanghai)
**Target:** `be8c3e7`
**Verdict:** approve

The sample is complete for the CSS that exists, the 760 mobile case is fixed by `> 760` and a unit test, the 2px policy is one coherent rule, the red path is now unit-tested, and verify-ui persists the layout result. The remaining findings are record corrections and two optional hardening tests, not blockers.

### Round 6 commands and output

```
$ node --experimental-strip-types --test packages/ui/src/PageFrame.test.ts
ℹ tests 4 / pass 4 / fail 0

$ node --experimental-strip-types --test scripts/layout-rules.test.mjs
✔ a clean probe produces no failure
✔ the pre-fix Activity state fails: overflow, table scroll, tall rows and a collapsed request column
✔ a 3px table squeeze fails - the tolerance boundary is real
✔ a 2px deviation passes at the tolerance
✔ the mobile layout at exactly 760 is NOT a failure (R5-B1 regression)
✔ 761 is still desktop, so the same values fail there
✔ a tab that is not the single visible wrapper fails even if its numbers look clean
✔ a tab showing a state instead of its root fails
ℹ tests 8 / pass 8 / fail 0

$ node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*")
ℹ tests 443 / pass 443 / fail 0

$ node_modules/.bin/tsc -p tsconfig.json && node_modules/.bin/tsc -p tsconfig.test.json
TSC_EXIT=0

$ node scripts/run-state.mjs runs/32-activity-table-layout/run.json
... S7 pending 0/0
valid

$ node scripts/paper-sync.mjs check runs/32-activity-table-layout/run.json
paper matches run.json (24 nodes)
```

Between-points sweep (a copy of `layout-check.mjs` in /tmp with `WIDTHS = [1200, 1110, 1150, 1050, 950, 925, 902, 899, 800, 770, 762, 759, 700, 500]` plus `layout-rules.mjs`; current checkout/profile):

```
$ node /tmp/layout-check-interval.mjs --run /tmp/r6-mid/run.json
layout PASS — 70 probes in the active tab wrapper at 1200/1110/1150/1050/950/925/902/899/800/770/762/759/700/500
EXIT=0
```

All 70 probes are 0 overflow / 0 table scroll; 759/700/500 are mobile (61px rows, request 0) and pass under the `> 760` rule. The committed 80-probe run passes at 1440/1361/1360/1280/1181/1180/1101/1100/1024/1000/929/901/900/761/760/390.

### The remaining questions

**1. Is the sample complete, or should the harness prove no between-point width regresses (arithmetic budget)?**

**Complete for the current CSS; no additional sampling is needed. Add a breakpoint-coverage test, not an arithmetic budget, to keep it complete when the CSS changes.**

- The five CSS breakpoints are 1360, 1180, 1100, 900 and 760. The 16 widths sample both sides of every one (1361/1360, 1181/1180, 1101/1100, 901/900, 761/760) and the lower endpoint of every interval (1280, 1024, 1000, 929, 761, 390). My 14-width between-points sweep is 0/0 everywhere, including 1200 and 1110.
- The proof is monotonicity, not enumeration: between two breakpoints the hidden-column set is constant and the split main grows with the viewport, so the tightest width in an interval is its **lower** boundary, which is probed. An arithmetic column-budget assertion would duplicate the DOM measurement and still need a model of the CSS; it is not a stronger proof. The real risk is a **new breakpoint** that the WIDTHS list does not know about.
- Recommendation (non-blocking): add a unit test that extracts the table-relevant `@media` widths from `EvidenceContentCss` (or a shared constant) and asserts `WIDTHS` contains `b - 1` and `b + 1` for every one. That makes the sample self-maintaining; today the completeness depends on a human remembering to update the array. If a breakpoint is added later, the test fails before the gate silently loses coverage.

**2. Is the 2px tolerance defensible as the single policy?**

**Yes.** The element rule (`> +2`) and the table rule (`> 2`) agree; 2px passes, 3px fails at both; the committed boundary probes are 0. The harness header and DEC-32-13 now state it is calibrated at deviceScaleFactor 1. That is the right calibration; a DPR-2 pass, if added, needs its own tolerance. The 760 issue was the `>=760` mobile threshold, not the tolerance, and is fixed.

**3. Does the red-path unit test satisfy the requirement for a recorded failure, or do I still want a deliberately broken verify-ui run persisted?**

**The rules unit tests satisfy the red-path requirement at the judgement layer; I do not need a persisted broken verify-ui run. I would add one small wrapper test, not a broken evidence run.**

- The 8 tests exercise the pre-fix Activity state (overflow + table scroll + row height + request width), the 3px/2px boundary, the 760/761 mobile/desktop boundary, a hidden/duplicate wrapper, and a state-instead-of-root. That is the gate's red path, and the judgement now lives in `layout-rules.mjs`, which both the harness and the tests import.
- verify-ui now writes `layout{status,exitCode,line,report}` before the report is serialised; the committed report records `status: pass, exitCode: 0, 80 probes` and `failures: []`. The green integration is now auditable, unlike round 5.
- What is still only code-inspected is the six-line wrapper branch in `verify-ui.mjs`: spawn status ≠ 0 → `failures.push` → report/exit. A unit test of that branch (extract a `layoutOutcome(status, stdout, stderr)` helper) would close it without a deliberately broken run. A persisted broken run is an acceptable alternative but not necessary; I would not spend a round on it. The current evidence is sufficient for approval.
- The one small gap in the rule tests: the "hidden wrapper" fixture sets `visibleTabs: ["models","activity"]` and `activeTab: "models"` (the count failure), not the exact `activeTab: null, visibleTabs: ["models"]` case the harness produces when the clicked tab is not the single visible one. The code handles both; add the null case to the fixture for completeness.

**4. Is F-32-03 specific enough for Owner?**

**Yes.** It names role `<=1360`, state `<=1180`, context `<=1100`, extra numerics `<=1100`, all numerics `<=900`, says the values remain in the selected-model detail pane, cites 1440/1280/929 captures, and offers approve-or-compact-row. That is enough to accept or reject. The only optional addition is the one-line "why these widths" (606/487/446px split column), which DEC-32-13/14 already imply.

### Non-blocking findings (fix before Done / Owner approval)

- **Suite count is stale in run.json and Paper.** The run's E-32-02, E-32-03 and S6-1 still say `433/433`; the actual suite is **443/443** (the 8 layout-rules tests plus the 2 syntax entries). Paper XA1-0 also says 433/433. Update them to 443/443; the lead's message already says 443.
- **Decision count is stale in S5-1.** S5-1 says "Summary/decisions (13)"; the run now has 15 decisions (DEC-32-14/15). Paper X9D-0 correctly says 15.
- **R-32-01 acceptance still lists only three breakpoint pairs** (1361/1360, 1181/1180, 1101/1100). R-32-01 is Activity; 1360 is the Models role breakpoint. The Activity pairs are 1181/1180, 1101/1100, 901/900, 761/760. The top-level acceptance is correct; fix R-32-01 to name its own breakpoints.
- **Paper XBP-0 is stale.** It says "across five tabs and 11 widths"; the run is 16 widths / 80 probes. Update XBP-0 (it is not in the 24 mapped nodes, so paper-sync does not catch it).
- The `layout-rules.test` hidden-wrapper fixture uses a two-visible-wrappers case, not the harness's `activeTab: null` single-wrong-wrapper case; add that fixture (non-blocking).
- Optional: a breakpoint-coverage test (WIDTHS vs CSS media queries) and a wrapper-outcome test (spawn status → failures/exit) as above.
- Round 1's N1 (root-cause narrative overstates the railless blast radius), N2 (the "MEASURED BEFORE" 480/96 values are post-breakpoint) and N4 (F-27-01 closure only in prose) remain; the `analysis` block is still the round-1 text. They do not affect the layout decision but should be corrected before Done.
- The 16-width sample is a sample of the five breakpoints, not of every possible CSS width; the monotonic argument covers the intervals. A future breakpoint is the only realistic escape, hence the coverage test recommendation.

### Round 6 verdict

**Verdict: approve**

The round-5 blockers are fixed: 16 widths cover both sides of all five breakpoints and my 14-width between-points sweep is clean; the 760 mobile false-fail is gone and unit-tested; the 2px policy is single and documented; the red path is unit-tested 8/8; verify-ui persists `layout{status,exitCode,line,report}`; 443/443 and tsc 0/0 reproduce; F-32-03 is specific. The remaining items are record corrections (433→443, 13→15, R-32-01's breakpoint list, Paper XBP-0's 11 widths) and two optional hardening tests; none changes the layout or the gate. Correct those before Done and hand the run to Owner; this is not Owner approval.




