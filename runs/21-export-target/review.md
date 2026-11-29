# Run 21 review — T-026 (21-export-target)

Reviewer: `rev21` (independent; not the author, not ver21).
Date: 2026-11-29.
Reviewed commit: `96b7c5c` (the fix), verified at tree `36ff479`, requested HEAD `e2acc32`.
Scope: the diff at `96b7c5c`, `runs/21-export-target/run.json`, `verification.md`,
the Paper mirror (`paper-map.json` / `paper-snapshot.json`), and the gates. I did
not edit source files; this review file is the only file I wrote.

Note on the moving HEAD: while this review ran, the checkout advanced from
`e2acc32` to `24885ba` (Run 20 repair: `c695be6`, plus Run 20 record commits).
The Run 21 files are byte-identical between the two HEADs (`EvidencePages.ts`,
`EvidencePages.scene.test.ts`, `runs/21-export-target/*`), and the focus rule is
untouched by the Run 20/23 edits. Findings below target `e2acc32` as requested;
the one repo-level build observation is re-checked against `24885ba` and noted.

## Verdict: APPROVE

R-21-01 is implemented correctly and minimally: one CSS property, no collateral
change to the chip, the export link's attributes, or the unified focus rule, and
the 24px result is measured independently of the author. All gates are green on
the content under review (315/315). **No blocking code findings.** The missing
pieces are record and test-guard items; the blocking items below are Done-gate
corrections and none requires changing R-21-01.

---

## 1. The change is minimal and correct

`git show 96b7c5c`:

| file | change |
| --- | --- |
| `packages/ui/src/EvidencePages.ts:130` | `.router-export { box-sizing: border-box; min-height: 24px; ... }` — **one property added** to the existing rule |
| `packages/ui/src/EvidencePages.scene.test.ts` | +15 lines: the named Scene test (below) |
| `packages/plugin/client/index.js` | rebuilt bundle; the diff is exactly the same CSS line |
| `runs/21-export-target/run.json` + two captures | run evidence |

No other source line changed in the commit. Checks:

- **Chip untouched.** `.router-chip` is the same rule as before `96b7c5c`
  (`EvidencePages.ts:126`, no `box-sizing`; the chip is a `<button>`, measured
  border-box at 24 by ver21). The fix does not touch it.
- **Export behaviour untouched.** The link's markup (`class="router-export"`,
  `download="router-activity.csv"`, `href="data:text/csv…"`) is not modified;
  `git diff 96b7c5c..HEAD -- packages/ui/src/EvidencePages.ts` is empty, so even
  the later commits did not touch it.
- **Focus rule untouched.** The single grouped focus rule in
  `packages/plugin/client/RouterPage.ts` (selectors at 165–179, including
  `[data-router-shell] .router-export:focus-visible`; `outline: 2px solid
  var(--ink); outline-offset: 2px`) is not in `96b7c5c` and not in
  `e2acc32..HEAD` (the RouterPage diff begins at the imports/line 212 region).
  ver21 measured the ring with real Tab presses at both widths.
- **No width regression.** The rule sets no width; the rendered width is
  shrink-to-fit (39.17 by ver21 at both widths), unchanged by `box-sizing`.
- **The math is right.** border-box min-height 24 with 4px top/bottom padding and
  1px borders leaves a 14px content box for a 12px line box — no clipping, and the
  rendered box is 24px, not 34px. ver21 also forced `content-box` on the *same*
  live node and reproduced 34px, which proves the diagnosis instead of asserting
  it. The captures I re-opened (`verification/filters-committed-1440-zoom.png`,
  `-390-zoom.png`) show the link level with the chips at 1440 and wrapped on its
  own right-aligned meta line at 390.

**Bundle reproducibility check (mine).** I built the client in a clean worktree
clone at `96b7c5c` (repo `node_modules` cloned, vendored package
`node_modules` copied because they are git-ignored): the built bundle is
**byte-identical** to the committed `96b7c5c:packages/plugin/client/index.js`
(sha256 `551efd2a…`). So the committed artifact carries exactly this source, and
the bundle delta in the fix commit is one line.

## 2. The named Scene test: meaningful, but it does not pin the fix

Test: *"scene: activity export link carries the class and attributes the CSV rule
relies on"* (`EvidencePages.scene.test.ts:111-125`). It asserts
`toExist()`, class matching `/router-export/`, `download="router-activity.csv"`,
and `href` matching `/^data:text\/csv/`.

- It is **not** a placeholder that cannot fail: removing the class or breaking the
  href/download fails it.
- It **passes with or without the fix**: it was true before `96b7c5c` too. It does
  not assert the 24px box, so the acceptance measurements (`>=24`, `!=34`) are
  covered **only by the verification file and E-21-01**, not by an automated test.
  There is no computed-size assertion anywhere in `packages/**/*.test.*` (grep:
  only the comment in this test).
- The Scene layer limitation is real: happy-dom has no layout engine / box model,
  so the height cannot be asserted there. Acceptance clause 3 explicitly allows a
  measurement instead, and R-17-02 has the same measurement-only precedent.

**Assessment: acceptable for this size of change, with one cheap improvement
missing.** A falsifiable, layout-free guard exists: assert that the served/rendered
`.router-export` rule text contains `box-sizing: border-box` (export `PageCss`
or read the rendered `<style>` text in the same Scene test). That would make the
fix itself regression-testable, unlike the current attribute-only assertion.

## 3. Record honesty

### 3a. R-21-01 "covered" is not yet honest as written

`d5d7dfd` flipped R-21-01 from `partial` to `covered` after recording the
verification, and set `reviews: ["ver21 pass at 059f723"]`. ver21 is the
**verifier** (S6), not the reviewer (S7): the top-level `reviews` is still
`reviewer: "pending", verdict: "pending"` and `reviewRegister` is empty. AGENTS:
*"A requirement is covered only when code + named test + review all exist."* At
`e2acc32` the review did not exist, so the coverage claim ran ahead of its
evidence, and the reviews slot names the wrong role. This review (rev21) supplies
the missing review; the lead must replace the entry with
`rev21 approve at e2acc32`, keep ver21 as the verification, and add
`REV-21-01` to `reviewRegister`/R6b.

### 3b. Verification IDs are ambiguous

`run.json.verification.commit = "059f723"` is the commit that *records*
`verification.md`, not the code under test; `verifiedAt = "36ff479"` is the
tested tree. The report itself says commit under test `96b7c5c`. That convention
exists in Run 23 too, but a reader cannot map verification to code from run.json
alone. Fix when recording: name `96b7c5c` as commit under test (e.g.
`commitUnderTest`) with the record commit beside it.

### 3c. S6 is pending in the record while the verification exists

`stages.S6.status = "pending"` with no todos, and the Paper snapshot mirrors
`☐ S6 Verification`; yet the `verification` block says pass and
`verification.md` is committed. The record and paper are consistent with each
other but not with reality. Mark S6 done (todos citing the measurements/gates) and
re-mirror before the Review/Done gate.

### 3d. T1 card, agents, stage audit

- `paper.t1Column = "ready"` while the run is `in_progress` and
  `nextAction` is S7; Run 20 uses `in_progress`, Run 23 uses `review`. Move
  the card out of Ready.
- `agents: []` and `stageAudits: []` although this run used
  `run21-implementer` and `ver21`; `agentsReconciled` is false and the Paper R8
  row is unticked. AGENTS requires the roster on R8/`agents[]` and the
  stage-audit record (`stageAudits[]`, R2d). Fill them or state why the audit
  step does not apply (the Paper R2d board is not in the mirror, so I cannot see
  whether it was filled there).

### 3e. What is honest

- The verification report's **Limitations** section is specific and does not
  overclaim: it states that the instance ran the working tree `36ff479` rather
  than a detached `96b7c5c` (and shows why the files are identical), that ledger
  rows were seeded, that 390 used CDP emulation, and that the DSH vendor focus
  ring outside `[data-router-shell]` is out of scope. I accept it.
- The "before" 34px is not author-only: ver21 reproduced it by forcing
  content-box on the same node.
- Captures are committed with hashes matching the verification; the two zooms I
  re-opened match its visual description. The suite's `12/12` scene claim holds
  (the file has 12 tests).
- **Paper matching run.json:** yes, mechanically — `paper-sync check` prints
  *"paper matches run.json (24 nodes)"* and the suite's
  `Paper matches run.json exactly: 21-export-target` passes. But the mirror
  intentionally covers only the RT1 identity/stage nodes, so it faithfully mirrors
  the stale S6/reviewer-pending state; it is not a Paper defect, it is the same
  staleness as 3c/3a. R2c/R2d/R6b are not mirrored and must be completed on Paper
  when the review is recorded.

## 4. Evidence resting on the author's word / unrelated changes

- No requirement's evidence rests only on the author's word: ver21 (independent of
  the author) measured 24px at 1440 and 390, the chips at 24, the focus ring with
  real Tab presses, and reproduced 34 content-box; I independently verified the
  code, the CSS math, the committed bundle, and the capture hashes/zooms.
- One claim I can only take from the verifier: the live DOM numbers themselves. I
  did **not** start my own `dsh web` instance (the task scoped this review to the
  commit, report, mirror and gates; the verifier's instance is independent of the
  author). If the project's STYLE-CHECK rule requires reviewer-run captures, that
  is a process gap for this run, not a code finding.
- **Unrelated changes:** none in the fix commit. The run.json diff in `96b7c5c`
  reformats stage todos but changes no values. The working tree at review was
  temporarily dirty with Run 20 repair files; the later commit `c695be6` contains
  them, not Run 21.
- **Repo-level build observation (not Run 21's change):** at the requested HEAD
  `e2acc32` the committed client bundle was **stale** relative to source. I
  proved this by building in a clean clone: the `e2acc32` build differs from the
  committed bundle only in the Run 23 `mount.ts` change (`fixturePolicy` →
  `noModelPolicy`, 22 diff lines) — `7a06381` changed `mount.ts` without
  rebuilding `index.js`. The concurrent Run 20 repair `c695be6` rebuilt the
  bundle on the new HEAD `24885ba` (the bundle now has `noModelPolicy`), so this
  is resolved; re-run the build gate at the final HEAD before Done.

## 5. Gates (run by me, 2026-11-29)

`node` is not on PATH in this shell, so I used the DSH runtime node
(`/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`,
v24.21.0).

| gate | command | result |
| --- | --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0 |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | exit 0 |
| client build | `node scripts/build-client.mjs` (clean clone, 96b7c5c) | exit 0; built bundle **byte-identical** to committed (`551efd2a…`). In-place build not run because the working tree carried another run's uncommitted edits; the clone method was validated by the identical result. |
| client build at requested HEAD | same, at `e2acc32` | exit 0, but output differed from the committed bundle only by Run 23's `mount.ts` hunk — see §4; fixed by `c695be6` on the current HEAD `24885ba`. |
| full suite | the `test` command from `package.json` | **tests 315 / pass 315 / fail 0**, 658.8 ms; includes the named Scene test and `Paper matches run.json exactly: 21-export-target` |
| run-state | `node scripts/run-state.mjs runs/21-export-target/run.json` | `valid`, exit 0; S1–S5 done, **S6/S7 pending** |
| paper sync | `node scripts/paper-sync.mjs check runs/21-export-target/run.json` | `paper matches run.json (24 nodes)` |

Expected suite 315 met.

## Per-requirement assessment

| requirement / acceptance | verdict | basis |
| --- | --- | --- |
| **R-21-01** — the export link's rendered box is consistent with its declared 24px minimum | **PASS (implementation)** | one-property fix; ver21 measured 39.17×24 at 1440 and 390; content-box on the same node reproduces 34; bundle rebuild byte-identical; capture zooms agree. Record condition "code + named test + review" holds only once this review is recorded and `reviews` names rev21 — see 3a. |
| acceptance 1 — height ≥24 and no larger than implied, at 1440 and 390 | **PASS by measurement** | ver21 live DOM: 24 at both; 34 on forced content-box; committed-capture pixel bands 24. Not automated. |
| acceptance 2 — the unified focus ring still applies | **PASS** | grouped rule `RouterPage.ts:165-179` contains `.router-export:focus-visible` unchanged; ver21 real Tab presses at both widths: solid 2px rgb(17,17,17), offset 2px, `:focus-visible` true. |
| acceptance 3 — Scene assertion where the API allows, otherwise a measurement | **PASS with caveat** | Scene test pins class/href/download but not the box; the 24px acceptance is measurement-only and lives in `verification.md`/E-21-01. Acceptable under the clause; add the CSS-text guard (next fix 2) to make the fix falsifiable. |

## Blocking for Done (record/gate only — no source change to R-21-01)

1. **The run is not at the Review gate in its own record.** S6 is pending (empty),
   `status` is `in_progress`, `reviewRegister` is empty, the only review is
   `pending`, `agents[]`/`stageAudits[]` are empty, and the T1 card is still in
   Ready. Record this review, mark S6 done, add `REV-21-01` and the agents/audit
   rows, move the card, and re-mirror Paper (R6b/reviewer node) — then re-run
   `run-state` and `paper-sync`. This matches rev20's treatment of Run 20's
   unreached Review gate.
2. **Coverage attribution is wrong as written.** `R-21-01.reviews` cites the
   verifier. Replace with `rev21 approve at e2acc32` (keeping ver21 as the
   verification), and name `96b7c5c` as the commit under test in the verification
   block.
3. **The final HEAD's build gate must be re-confirmed.** The requested HEAD
   `e2acc32` had a stale committed bundle (Run 23's `7a06381`); it was rebuilt in
   `c695be6` on `24885ba`. Before Done, confirm a fresh build equals the
   committed bundle at the final HEAD (and commit it with the record corrections if
   it has been rebuilt again).

## Non-blocking findings

1. The named Scene test does not assert the fix; add a falsifiable CSS-text guard.
2. `verification.commit` points at the record commit `059f723`, not the code
   commit `96b7c5c`; clarify the IDs (also in 3b).
3. The Paper mirror is RT1-only, so R2c/R2d/R6b cannot be checked from JSON; they
   must be filled on Paper before Done.
4. I did not start an independent live instance; the live numbers are ver21's
   (independent of the author), cross-checked against the CSS, bundle and captures.
5. Cosmetic: the link uses the quieter `CARD` border and an underline compared
   with the chips — intentional, geometry identical; not a defect.

## Three next fixes

1. **Record the verdict and reach the Review gate.** Set S6 done (with the
   measurement/gate todos), `status: "review"`, `R-21-01.reviews →
   "rev21 approve at e2acc32"` (+ ver21 as verification), `reviewRegister:
   [REV-21-01 …]`, fill `agents[]` (lead, run21-implementer, ver21) and
   `stageAudits[]`/R2d, move T1 to `review`, set `commitUnderTest: 96b7c5c`,
   update Paper R6b/the reviewer node, then re-run `node scripts/run-state.mjs
   runs/21-export-target/run.json` and `paper-sync check`.
2. **Make the fix falsifiable.** Add a Scene-level assertion on the rendered CSS
   (e.g. export `PageCss` or read the page's `<style>` text) that the
   `.router-export` rule contains `box-sizing: border-box`; keep the live
   1440/390 measurement as the visual acceptance. Add the test to the suite.
3. **Close the build gate at the final HEAD.** Re-run `node
   scripts/build-client.mjs` at the final HEAD, confirm `git status` shows no
   bundle diff, and commit any rebuilt bundle together with the record correction;
   note that Run 21's own bundle is already proven reproducible at `96b7c5c`.

## Limitations of this review

- Requested HEAD `e2acc32`; the checkout advanced to `24885ba` mid-review. Run 21
  files are identical; the build observation is re-checked on the new HEAD. I did
  not re-run the full gate set at `24885ba`.
- No live instance of my own; DOM measurements are ver21's (independent of the
  author) and were cross-checked against the CSS, the committed bundle and the
  captures; capture hashes match the verification.
- I did not read the live Paper page (the mirror covers 24 RT1 nodes), so R2c/R2d/
  R6b completeness is asserted only where run.json/mirror can show it.
