# Run 11 — independent review (audit completeness)

**Verdict after re-audit of repair commit `042e0bf`: REVISE (narrow) — one blocker.**
REV-11-01's five corrections are applied and verified; the remaining blocker is that **three P1 findings are
still not traced to a follow-up task** (F-02, F-03, ui-sdk #3), one of them a regression introduced by the
repair itself (ui-sdk #3 left task A). Everything else I raised is either fixed or recorded as a bounded
erratum. Detail: §8.

- Reviewer: `run11-reviewer` (independent of the three auditors and of the lead).
- Round 1: commit `9510238` → REVISE (REV-11-01, five findings, 152-line record below).
- Round 2: commit `042e0bf` → this re-audit (REV-11-02).
- Scope: the four audit reports, `FINDINGS.md`, `run.json`, the 28 captures and the repair diff.
  Read-only: no code, test, report or canonical page was modified by this review; only this file changed.

---

## 0. Round-2 summary (what the repair changed, verified)

| REV-11-01 item | Claimed repair | Verified |
|---|---|---|
| RF-11-01 severity split wrong | 2/27/52/20 in FINDINGS + run.json | **FIXED** — FINDINGS.md:6 and `run.json.findings` now read 52/20, matching the mechanical parse (2+27+52+20 = 101) |
| RF-11-02 P1s untraced | F-15/F-31→B, F-28→E, F-29/F-35→A+H, V-27–V-36→G | **PARTIAL** — all five named IDs now traced, but F-02, F-03 and ui-sdk #3 remain untraced (§8 blocker) |
| RF-11-03 visual P1s downgraded | G relabelled P1, V-06–V-23 explicit | **FIXED** — G is P1 and names V-07/V-08/V-14/V-15/V-16/V-20 in the row |
| RF-11-04 canonical conflict | "Open decision required" block, C blocked | **FIXED as a record** — block present (FINDINGS.md:36-41), C row marked blocked; Erik's ruling still needed before C/G type work |
| RF-11-05 evidence imprecision | "Reviewer corrections" block | **RECORDED, not fixed in the reports** — FINDINGS.md:56-63 states the corrected facts, but `visual-audit.md` V-08/V-20 and `code-audit.md` F-15 still carry the original wording (erratum, not correction) |

---

## 1. Verified independently (not taken on trust)

| Claim under test | Method | Result |
|---|---|---|
| Report counts 44 / 10 / 11 / 36 = 101 | parsed every finding row of the four reports | **match** (44/10/11/36, 101) |
| Severity distribution `P0 2 · P1 27 · P2 58 · P3 14` | same parse, per bucket | **does not match**: reports give **P0 2 · P1 27 · P2 52 · P3 20** = 101 (see RF-11-01) |
| 47/47 frontend tests | `node --experimental-strip-types --test` on the 7 frontend test files | **47 pass, 0 fail** |
| Both typechecks clean | `tsc -p tsconfig.json`; `tsc -p tsconfig.test.json` | **exit 0, exit 0** |
| 10 unused locals, listed symbols/line numbers (F-16) | `tsc -p tsconfig.json --noUnusedLocals --noUnusedParameters` | **exactly 10 TS6133**, same symbols and lines (EvidencePages 9/10/12/348/542/626/1148/1313/1314, Overview 4:48) |
| Token counts: 170 hex / 44 NONE / #888888 ×12 / 0 custom properties | script over the 4 style files | **match** (170 total; NONE rows sum 44; #888888 = 12; 0 declarations) |
| Contrast #888888 = 3.54:1, #777777 = 4.48:1 | relative-luminance recompute | **match** (3.544 / 4.476; AA 4.5:1 fails by 0.02 for `--muted`) |
| UI SDK: 56 shipped entries, 1 imported | `ls vendor/ui-sdk-web/dist/entries` (112 files = 56 modules); grep `@ui-sdk/web` | **match**; only `@ui-sdk/web/select` (index.ts:1, preview.ts:1) |
| 28 captures exist | `find docs/assets/runs/11-frontend-audit` | **28 files** (10 live ×2 vp, 4 settings, 1 focus, 8 zoom, 5 canonical) |
| No code/test changed in the run | `git status --porcelain` | only `runs/11-frontend-audit/run.json` modified + this brief untracked |

## 2. Spot-checks requested by the brief

| # | Claim | Verified |
|---|---|---|
| 1 | code F-01: `fetch` inside `update` (Overview.ts) | **Confirmed** — three POSTs in `CommittedScope`/`PickedOption`/`SaveEditor` with `.catch(() => {})` and `rev + 1` at Overview.ts:157-164, 180-187, 206-228 (catches 163/186/227). Zero Commands/Queries/Subscriptions/Mounts in source. |
| 2 | code F-13: Engine `RequestedSave` stub + DOM scrape | **Confirmed** — `RequestedSave: saved:true`, `RequestedProbe: probeRequested:true` (EvidencePages.ts:1304-1305) and the real POST reads `querySelector('input[aria-label="Admin endpoint"…]` (RouterPage.ts:362-363, handler 340-377). |
| 3 | tokens: #888888 count/contrast, no custom properties | **Confirmed** — 12 occurrences, 3.54:1; 0 `--x:` declarations; 0 uses of the six p-4-0 tokens. |
| 4 | ui-sdk: only `@ui-sdk/web/select`; tab row hand-built | **Confirmed** — both `Html.customElement` bindings are tag `ui-select` (Overview.ts:78, 89); tab row is `<nav role="tablist">` + `<button role="tab">` with no roving tabindex/arrow keys (RouterPage.ts:387-401). |
| 5 | visual V-20: Routing empty state vs D6a/run 08 | **Confirmed in substance, evidence mis-cited** — live capture shows only title/copy/hint; the code drops the whole structure when `rows.length === 0 && current === null` (EvidencePages.ts:819-838) while the populated path renders gates/escapes/rail (839+). But the cited run-08 capture is populated (1 decision), so it does not itself prove the regression; the code history does (`de1c0c2`, 11:58:51, *after* the run-08 captures at 11:15:35 / 11:34:54). See RF-11-05. |
| + | code F-02: advisory chip saves an empty patch | **Confirmed** — every non-editable chip opens `OpenEditor` (Overview.ts:462-483); the editor body is always the floor range input (320-354); `SaveEditor` maps only floorTps/mainScope/mainModel (192-204), so `advisoryModel` posts `{}` and still bumps `rev`. (`mainScope`/`mainModel` are really selects via `PickedOption`, so the broken editor is reachable for floorTps and advisoryModel — the report's scope is correct.) |
| + | visual V-13: `text-transform: lowercase` on the chip value | **Confirmed** — `Overview.ts:16`. |

## 3. Review findings

### RF-11-01 (P1) — the headline severity split is wrong in both artifacts

`FINDINGS.md` (line 4) and `run.json.findings` both publish `P0 2 · P1 27 · P2 58 · P3 14`. The reports
sum to **P0 2 · P1 27 · P2 52 · P3 20**. Total 101 is right, two buckets are wrong by 6.
**Required:** correct both files to the mechanical split (or publish the re-rating mapping if the 58/14
is deliberate — but then P1 would have to move too).

### RF-11-02 (P1) — seven P1 findings have no follow-up task; one is absent entirely

`run.json` acceptance #5 says FINDINGS.md "lists every finding with severity, evidence, and a proposed
follow-up task". The task table's *covers* column does not reach:

| Finding | Sev | Status in FINDINGS.md |
|---|---|---|
| F-15 dead Retry/Open Engine + inert adapter segments | P1 | **absent** (no task, no mention) |
| F-28 hidden `probeWanted`/`lastGood` refs | P1 | **absent** |
| F-29 untyped `router:*` global events | P1 | **absent** |
| F-35 `openOverview` synthetic click + 80 ms timer | P1 | **absent** |
| V-28 settings uses `-apple-system` while the page uses Geist/Inter | P1 | **absent** |
| F-02 advisory editor / empty patch | P1 | bullet only, **no task** |
| F-14 API key as plain `Schema.String` | P1 | bullet only, **no task** |
| F-27 DOM scrape | P1 | described in task B's prose but B cites **F-31** (mount churn) instead |
| V-27 … V-36 (10 findings, incl. V-28/V-29–V-31 settings, V-33–V-36 responsive/theme) | P1–P3 | outside every *covers* range |

**Required:** add/adjust task rows (or an explicit "deferred with owner" note) for these IDs, and fix
task B's traceability (F-13, F-27, F-15 + ui-sdk #8, not F-31).

### RF-11-03 (P2) — prioritization silently downgrades the visual audit's P1s

Task G is labelled **P2** yet its range V-06–V-23 contains **six P1** visual findings — V-07 and V-08
(the visual report's #1 and #2), V-14, V-15, V-16, V-20. `FINDINGS.md`'s own "notable individual findings"
also omits all of them, so the page's central type/measure/grid defects rank below P2 chrome. Either raise
them to their reported severity or re-rate them explicitly in the reports.
**Required:** make the task table's severity agree with the report severities (or restate both).

### RF-11-04 (P2) — the canonical baseline contradicts itself between reports

- visual **V-07/V-08** (from Paper `get_jsx`, nodes `2Y0-0`/`2XU-0`): canonical Overview sentence is
  **Geist 19/24, −0.012em**, text column **752** (840 incl. padding).
- tokens **F-11-TK-09** + `docs/DSH-UI-CANONICAL.md` §2/§3 (last edited `e3001d6`, 05:14 — *before* the
  run-08 UI work): canon is **body Inter 14/20** for "sentence · prose", page padding **32**, content max
  **1180** (p-2-0 currently ~1090).

Task C therefore says "rebuild Overview to 32/1180" and task G says "cap at 752" — opposite directions.
One of the two sources is stale. **Required:** one ruling on which p-2-0 revision is canonical, a footnote
in the affected findings, then a single frame/type target in the tasks.

### RF-11-05 (P3) — isolated evidence imprecision (fix wording, not conclusions)

1. **V-08** "no content max-width … sentence … 1072" — `.router-statement` is capped at
   `maxWidth: 840` (Overview.ts:383; paragraph/pips 489-503 likewise). Only the `hr`/empty rule reach
   1072. The finding is real (three competing measures, no canonical cap); the sentence is not 1072.
2. **V-20** cites the run-08 capture as the regression proof, but it is a populated screen (see §2.5).
3. **code F-15** "no data attribute at all" on the adapter segments — they carry `data-current` and
   `aria-disabled` (EvidencePages.ts:1331-1333); the defect (no click handler, `aria-disabled` as a
   string, still focusable) stands.
4. **code-audit baseline** "Effect UI primitives: no matches" is true of *source*; the built bundle
   `packages/plugin/client/index.js` does contain `Command`/`onMount`/`subscriptions`. Say "in source".
5. The five canonical references `paper-D1/D5/D6a/D7/D8.png` are **JPEG bytes** with a `.png` name;
   re-encode or rename so image tooling/evidence checks accept them.

## 4. Required corrections before APPROVE (bounded)

*(Round-1 list. Status at `042e0bf`: items 1, 3, 4 and 5 are closed or recorded; item 2 is partial — see §8.2.)*

1. Fix the severity split in `FINDINGS.md` and `run.json` (RF-11-01).
2. Extend the task table to trace F-02, F-14, F-15, F-27, F-28, F-29, F-35 and V-27–V-36; correct task B's
   `covers` (RF-11-02).
3. Make task severity agree with the report severities for V-07/V-08/V-14/V-15/V-16/V-20 (RF-11-03).
4. Rule on the canonical Overview frame/type and align tasks C and G (RF-11-04).
5. Reword the four evidence claims and fix the five mislabeled captures (RF-11-05).

Nothing here invalidates an audit conclusion; no re-run of the audits is required.

## 5. What is trustworthy (evidence for the lead)

- The **code audit** is the strongest artifact: every sampled claim holds, F-16's unused-locals list is
  exact to the line, F-01/F-02/F-13/F-31 are reproducible, and its own probes (swallowed `TypeError`,
  `{"expectedRev":1,"patch":{}}`) are consistent with the code.
- **Token counts are mechanically reproducible** (170/28/44-NONE/12×#888/0 custom properties) and the
  contrast math is correct; the "declared ≠ effective" caveat for the three stacked CSS layers is honest.
- The **UI SDK inventory** is exact (56 modules) and the bridge-conformance table is the right shape;
  the "cannot construct the element under happy-dom (no ElementInternals)" limit is a real, useful finding.
- The **visual audit** measured real computed styles and CDP focus, and its coverage limit (zero
  decisions / 3 models / no 390 canonical) is stated up front rather than hidden.
- The run changed no code, and the "47/47 + typechecks clean" baseline is independently confirmed.

## 6. Limits of this review

- I did not re-open Paper; V-07/V-08's canonical values are therefore *unverified* (RF-11-04 reports the
  conflict, it does not resolve it). Canonical pages remain Erik-owned.
- Live visual claims (focus rings, measured rects, target sizes) were not re-measured; I checked the live
  captures' existence/content and the code that produces them.
- I did not audit `evidence-client.ts` beyond its test file, matching the code audit's own scope note.


## 7. Register entries (for `run.json.reviewRegister` / R6b — lead to write)

Round 1 (REV-11-01) is already recorded by the lead in `042e0bf`. Round 2 entry:

```json
{
  "id": "REV-11-02",
  "reviewer": "run11-reviewer",
  "scope": "re-audit of repair commit 042e0bf (audit completeness and traceability)",
  "verdict": "revise",
  "commit": "042e0bf",
  "date": "2026-11-28",
  "findings": ["RF-11-02 residual: F-02, F-03, ui-sdk #3 still untraced; ui-sdk #3 dropped from task A"],
  "blockers": 1,
  "notes": "Counts, task-G severity, open decision and erratum verified; one coverage blocker remains."
}
```

## 8. Re-audit (REV-11-02) — repair verification

Verified against commit `042e0bf` (`git show --stat`: FINDINGS.md, run.json, review.md, review-brief.md;
no report bodies, no code, no tests touched).

### 8.1 Fixed and closed

- **RF-11-01 — closed.** `FINDINGS.md:6` and `run.json.findings` both now carry `p2: 52, p3: 20`; the
  mechanical sum still gives P0 2 / P1 27 / P2 52 / P3 20 = 101.
- **RF-11-03 — closed.** Task G is now **P1** and lists V-06–V-23 explicitly, so V-07/V-08 (its #1/#2) are
  no longer priced as chrome; V-27–V-36 are inside its range.
- **RF-11-04 — closed as a recorded decision.** The "Open decision required" block (FINDINGS.md:36-41) names
  both sources (p-2-0 `2Y0-0`/`2XU-0` vs `docs/DSH-UI-CANONICAL.md` §2/§3 + TK-09) and marks C blocked.
  The conflict is no longer silently resolved in either direction.
- **RF-11-05 — closed as an erratum.** The "Reviewer corrections" block records all five items (V-08
  maxWidth 840, V-20 `de1c0c2` proof, F-15 `data-current`/`aria-disabled`, built-bundle nuance, JPEG
  bytes). The report bodies are intentionally left as the auditors wrote them.
- Newly traced and correct: F-14→B, F-16→B, F-24→H, F-27→A, F-28→E+H, F-29→A+H, F-35→A+H, F-15→B,
  V-28→C+G, V-24→G, V-27/V-29–V-36→G.

### 8.2 Remaining blocker (the reason for REVISE, not APPROVE)

**B-11-02 — three P1 findings still have no follow-up task.**

| Finding | Sev | Where it is now | Why it still matters |
|---|---|---|---|
| **F-02** advisory chip opens the floor editor and saves an empty patch | P1 | bullet in "Notable individual findings" only; **no task cites it** | This was in my RF-11-02 table (flagged) and is still untraced after the repair |
| **F-03** `overview` prop is a seed copied in `init`, not named `initial*` | P1 | **not present in FINDINGS.md at all** | Untraced since round 1; my round-1 list under-enumerated it — owning that here. It belongs in H (typed boundary/prop contract) |
| **ui-sdk #3** `valuechange` commit is optimistic and silent (no rollback/409 reload) | P1/HIGH | **removed from task A** by this repair; only the headline says "ui-sdk #3" | Regression: round 1's task A covered it (`code-audit F-01/F-08/F-24; ui-sdk #3`). Task A is the natural home; restoring the citation is one edit |

This directly contradicts the repair message's "all previously unmapped P1s now appear in task coverage"
and `run.json` acceptance #5 ("every finding … a proposed follow-up task"). The fix is three citations,
not a re-audit: F-02→B (editor/handler wiring) or A, F-03→H, ui-sdk #3→A.

### 8.3 Non-blocking residuals (record, don't hold Review)

1. **Task A scope vs citations.** A's prose ("move policy writes into Commands …") does not describe
   F-27 (DOM scrape) or F-35 (host-shell navigation), both now cited under A and H. Either widen A's prose
   or leave those two to H only — otherwise A walks into two different refactors.
2. **"Part of G blocked" is asserted, not marked.** The section title says "blocks C and part of G"; only C's
   row says blocked. Add the same marker to G's V-07/V-08/V-14 items (they depend on the column/type ruling).
3. **Reports keep the old wording.** V-08 still says "No content max-width: inner column 1072" and V-20 still
   cites the run-08 capture as the proof; F-15 still says "no data attribute at all". An erratum in FINDINGS
   is a defensible way to preserve the auditors' artifacts, but add a one-line "see FINDINGS.md §Reviewer
   corrections" pointer at the top of `visual-audit.md` and `code-audit.md` so a direct reader cannot be
   misled.
4. **The open decision is prose-only.** If the lead presents it as a *decision request* (not merely a recorded
   open question), `AGENTS.md`/WORKFLOW require it on **R9** with a board capture under
   `docs/assets/runs/11-frontend-audit/decisions/` and shown in session — that directory does not exist.
   As a recorded open item for a later run this is fine; as a decision request it is incomplete.
5. **Acceptance #5 read literally** would need a follow-up task for all 101 findings. The current grouping
   covers all P1s except the three above; for P2/P3 either accept grouped tasks explicitly or record a
   written DoD waiver (AGENTS: waivers must be written) rather than leaving #5 ambiguous.

### 8.4 Round-2 method

- Read `042e0bf` (stat + run.json diff), the full repaired `FINDINGS.md`, and re-ran the coverage parse:
  for every P1 in the four reports, check that at least one task row cites it (ranges included). Result:
  24 of 27 P1s traced; F-02, F-03, ui-sdk #3 not.
- Re-checked the two report bodies for the erratum claims (they are unchanged — see 8.3.3).
- Re-verified the severity parse and the counts after the edit (no drift).
- No re-measurement of visual claims was needed: the repair changed no evidence, only the synthesis.

**Round-2 verdict: REVISE — close B-11-02 (three citations) and this review becomes APPROVE.**
