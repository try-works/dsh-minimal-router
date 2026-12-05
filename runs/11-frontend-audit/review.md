# Run 11 — independent review (audit completeness)

**FINAL VERDICT after re-audit of repair commits `042e0bf` + `0c13470`: APPROVE.**

All 27 P1 findings are now traced to a follow-up task (`0c13470`), the severity split is `2/27/52/20` in
`FINDINGS.md` and `run.json`, task G is P1 with its type/column items explicitly blocked on the recorded
open decision, and the evidence errata are recorded. The round-2 blocker (B-11-02) is closed; four
non-blocking residuals remain on record (§8.3). APPROVE here means the audit deliverable is complete and
reviewable — it is **not** Owner approval, and the run still needs Owner's explicit sign-off before Done.

- Reviewer: `run11-reviewer` (independent of the three auditors and of the lead).
- Round 1: commit `9510238` → REVISE (REV-11-01, five findings; full record in §1–§6).
- Round 2: commit `042e0bf` → REVISE (REV-11-02, one blocker: F-02/F-03/ui-sdk #3 untraced).
- Round 3: commit `0c13470` → **APPROVE** (REV-11-03, blocker closed; §8).
- Scope: the four audit reports, `FINDINGS.md`, `run.json`, the captures and the repair diffs.
  Read-only: no code, test, report or canonical page was modified by this review; only this file changed.

---

## 0. Round 2–3 summary (what the repairs changed, verified)

| REV-11-01 item | Claimed repair | Verified |
|---|---|---|
| RF-11-01 severity split wrong | 2/27/52/20 in FINDINGS + run.json | **FIXED** — FINDINGS.md:6 and `run.json.findings` now read 52/20, matching the mechanical parse (2+27+52+20 = 101) |
| RF-11-02 P1s untraced | F-15/F-31→B, F-28→E, F-29/F-35→A+H, V-27–V-36→G (round 2); F-02→B, F-03→H, ui-sdk #3→A (round 3, `0c13470`) | **FIXED** — all 27 P1 findings now cite a task (verified by parse at `0c13470`); see §8.2 |
| RF-11-03 visual P1s downgraded | G relabelled P1, V-06–V-23 explicit | **FIXED** — G is P1 and names V-07/V-08/V-14/V-15/V-16/V-20 in the row |
| RF-11-04 canonical conflict | "Open decision required" block, C blocked | **FIXED as a record** — block present (FINDINGS.md:36-41), C row marked blocked; Owner's ruling still needed before C/G type work |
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

*(Round-1 list. Status after `0c13470`: all five items are closed or recorded — item 2 closed in round 3. See §8.)*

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
  conflict, it does not resolve it). Canonical pages remain Owner-owned.
- Live visual claims (focus rings, measured rects, target sizes) were not re-measured; I checked the live
  captures' existence/content and the code that produces them.
- I did not audit `evidence-client.ts` beyond its test file, matching the code audit's own scope note.


## 7. Register entries (for `run.json.reviewRegister` / R6b — lead to write)

Round 1 (REV-11-01) is recorded by the lead in `042e0bf`. Rounds 2 and 3:

```json
[
  {
    "id": "REV-11-02",
    "reviewer": "run11-reviewer",
    "scope": "re-audit of repair commit 042e0bf (audit completeness and traceability)",
    "verdict": "revise",
    "commit": "042e0bf",
    "date": "2026-11-28",
    "findings": ["RF-11-02 residual: F-02, F-03, ui-sdk #3 untraced; ui-sdk #3 dropped from task A"],
    "blockers": 1,
    "notes": "Counts, task-G severity, open decision and erratum verified; one coverage blocker remained."
  },
  {
    "id": "REV-11-03",
    "reviewer": "run11-reviewer",
    "scope": "final re-audit of repair commit 0c13470 (citation coverage)",
    "verdict": "approve",
    "commit": "0c13470",
    "date": "2026-11-28",
    "findings": [],
    "blockers": 0,
    "notes": "All 27 P1s traced (F-02→B, F-03→H, ui-sdk #3→A); G blocked-part marked. APPROVE is reviewer sign-off only — run stays in Review until Owner approves."
  }
]
```

## 8. Re-audit (REV-11-02/03) — repair verification

Round 3 verified at commit `0c13470` (`git show --stat`: FINDINGS.md + review.md only; no report, code
or test changed; the tree was clean when checked, so the lead's "commit pending" had in fact already landed).
Only this review file changes in round 3.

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

### 8.2 Blocker B-11-02 — opened in round 2, CLOSED in round 3 (`0c13470`)

| Finding | Sev | Round-2 state | Round-3 state (verified) |
|---|---|---|---|
| **F-02** advisory chip opens the floor editor and saves an empty patch | P1 | bullet in "Notable individual findings" only; no task | **task B** cites it: "F-02 (advisory chip saves empty patch)" |
| **F-03** `overview` prop is a seed copied in `init`, not named `initial*` | P1 | not present in FINDINGS.md at all | **task H** cites it: "F-03 (overview prop not initial*)" |
| **ui-sdk #3** `valuechange` commit is optimistic and silent (no rollback/409 reload) | P1/HIGH | dropped from task A (regression) | **task A** cites it again: "ui-sdk #3 (optimistic silent valuechange)" |

Verified at HEAD `0c13470` ("docs(run11): trace remaining P1 findings to follow-up tasks" — FINDINGS.md +
review.md only; no report, code or test changed). Coverage re-parsed from the four reports against the eight
task rows: **27 of 27 P1s cited** (F-01 A, F-02 B, F-03 H, F-08 A, F-14 B, F-15 B, F-24 H, F-27 A,
F-28 E+H, F-29 A+H, F-35 A+H, F-39 B; ui-sdk #1 D, #2 D, #3 A; tokens #1–#4 C; V-03 D+E, V-04 D+E,
V-07/V-08/V-14/V-15/V-16/V-20/V-24 G, V-28 C+G). The citations are in `0c13470`, not pending;
`run.json` and the report bodies were untouched, as stated.

### 8.3 Non-blocking residuals (record, don't hold Review)

1. **Task A scope vs citations.** A's prose ("move policy writes into Commands …") does not describe
   F-27 (DOM scrape) or F-35 (host-shell navigation), both now cited under A and H. Either widen A's prose
   or leave those two to H only — otherwise A walks into two different refactors.
2. **"Part of G blocked" — closed in `0c13470`.** G's row now reads "type/column values blocked by the
   decision below", matching the section title. (No longer a residual.)
3. **Reports keep the old wording.** V-08 still says "No content max-width: inner column 1072" and V-20 still
   cites the run-08 capture as the proof; F-15 still says "no data attribute at all". An erratum in FINDINGS
   is a defensible way to preserve the auditors' artifacts, but add a one-line "see FINDINGS.md §Reviewer
   corrections" pointer at the top of `visual-audit.md` and `code-audit.md` so a direct reader cannot be
   misled.
4. **The open decision is prose-only.** If the lead presents it as a *decision request* (not merely a recorded
   open question), `AGENTS.md`/WORKFLOW require it on **R9** with a board capture under
   `docs/assets/runs/11-frontend-audit/decisions/` and shown in session — that directory does not exist.
   As a recorded open item for a later run this is fine; as a decision request it is incomplete.
5. **Acceptance #5 read literally** would need a follow-up task for all 101 findings. All P1s are now
   covered; for P2/P3, either accept grouped tasks explicitly or record a written DoD waiver (AGENTS:
   waivers must be written) rather than leaving #5 ambiguous. Not a Review blocker; settle at closeout.

### 8.4 Method (rounds 2–3)

- Round 2: read `042e0bf` (stat + run.json diff) and the full `FINDINGS.md`; parsed every P1 in the four
  reports against the task rows → 24 of 27 traced (F-02, F-03, ui-sdk #3 missing) → REVISE.
- Round 3: read `0c13470` (stat + task rows) and re-ran the same parse → **27 of 27 traced**; confirmed G's
  blocked marker; confirmed the working tree is clean, so the three citations are committed, not pending;
  confirmed no report/code/test changed between rounds.
- Re-verified the severity parse after the edits (no drift: 2/27/52/20 = 101).
- No re-measurement of visual claims was needed: the repairs changed only the synthesis, never the evidence.

**Round-3 verdict: APPROVE (reviewer sign-off). Blocker B-11-02 closed; four non-blocking residuals in
§8.3 stay on record. Owner's explicit approval is still required before the run goes to Done.**
