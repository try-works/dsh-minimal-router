# Run 29 — states-spacing-hygiene · independent verification (S6, round 2)

Verifier: **ver29** (not the author, not the lead). Round 2 re-checks the repair
commit **c1a6a10** at HEAD **1525326** (the HEAD commit is docs/run.json only;
`git diff --name-only c1a6a10..1525326` = run.json + paper-snapshot.json).
Fresh instance port **52366** / CDP 9422 (`/tmp/r29v`), DevTools 4774
(`--dispatch`), DevTools session **mx2cuvl1-k3**. Round 1 (95a85c5, code
10ed0c2) is preserved in §6.

**Verdict: verified — all four round-1 findings are closed and the record is
reconciled. One low wording finding (F-29-V6) remains; the capture-coverage item
stays environment-limited.**

## 1. Round-1 findings → round-2 closure

| Finding | Round 1 | Round 2 |
|---|---|---|
| **F-29-V1** blocking — committed verify-ui crashed | `TypeError: text.includes is not a function` at :162 from :196, exit 1, no report | **closed** — both call sites are invoked (lines 173/195); committed run **PASS** on my own port 52362/CDP 9420 (ledgerRows 5, `failures: []`, forced network/http401/decode `ok: true`); an instrumented copy shows the sweep really exercises the three scenarios (§2.1) |
| **F-29-V2** blocking — F-22-05 correction missing | doc still read `44/44/52px` / `height 52px`, no citation | **closed with a wording note** — the row now reads `min-height 44/44/52 — rendered heights vary` and a paragraph cites the rendered heights + `ui-review.md:154`; the 44s really are min-heights, but the 52 is a fixed gate height, not a min-height (F-29-V6) |
| **F-29-V3** medium — no frame invariance | every state forced `railless` + `snapshot — · policy —` | **closed** — `EvidenceStatus` takes `variant`/`footer`; `frameFor(tab, payload)` supplies the tab's frame. Live: empty/401/decode Routing are `split` + **snapshot 21:29 · policy r1**; Overview states are `railless` + **router policy**; ready Routing is the same split/live frame (§2.3). I accept the implementer's reading that the two-pane content grid is content a state replaces (DEC-29-03). |
| **F-29-V4** low — no non-retryable Scene test | branch only live-covered | **closed** — new test at `EvidencePages.scene.test.ts:188`; control PASS, two mutations FAIL, and it asserts Reload DSH present, Retry absent and the field (§2.4) |
| **F-29-V5** low — stale run record | S3/S4/S6 pending, evidence empty, paperSync 0 | **resolved** by the lead at 1525326: S3/S4/S5 done, S6 pending, evidence E-29-06/07, paperSync synced 8 nodes; I leave the S6 stage row for the lead to flip with Paper |

## 2. Round-2 evidence

### 2.1 F-29-V1 — the committed sweep passes and is not trivial

```
node scripts/verify-ui.mjs --run runs/29-states-spacing-hygiene/run.json --port 52362 --cdp 9420
[verify-ui] served client contains the committed bundle at offset 1724501
[verify-ui] PASS — three tabs rendered on a new instance
```

An instrumented copy of the committed script (only added logging + a /tmp output
dir: `verify/verify-ui-instrumented.mjs`) shows each scenario intercepts the
Models evidence route once and renders the expected state:

| Scenario | Paused request | Markers (from body innerText + field) | ok |
|---|---|---|---|
| network | `http://127.0.0.1:52364/api/router/models` | Retry ✓, offline ✓, schema ✗ | true |
| http401 | `http://127.0.0.1:52364/api/router/models` | Retry ✓, Unauthorized ✓, offline ✗ | true |
| decode | `http://127.0.0.1:52364/api/router/models` | schema ✓, Reload DSH ✓, Retry ✗, field `backend` | true |

Raw record: `verify/verify-ui-instrumented.json`. (The decode body is
`{kind:"models"}`, so the harness's non-empty-field assertion names `backend`;
the `evidence.policy.mainModel` field is proven by my forced Routing test and by
the unit test.) The committed report is `verify-ui/report.json`; a new
`scripts/syntax.test.mjs` now parses every script, so a call-site typo cannot
ship green again.

### 2.2 F-29-V2 — wording vs my measurements

The audit now says (line 33) `min-height 44/44/52 — rendered heights vary` and
adds a correction paragraph citing `22-ui-consistency-audit/ui-review.md:154`.
I re-measured the rows at 1440 on the repaired code:

| Row | CSS | Rendered (this instance) | Run 22 citation |
|---|---|---|---|
| Models `.router-row` | `min-height: 44px` (computed height 64/48/44/44) | 65 / 49 / 45 / 45 | 73 / 53 / 45 / 45 |
| Activity `.router-activity-row` | `min-height: 44px` (height 52) | 53 / 53 / 53 / 53 / 53 | 45 |
| Routing `.router-gate` | **`height: 52px`**, `min-height: auto` (≤760: `height:auto; min-height:44`) | 53 × 5 | 53 |
| Overview recent rows | inline `padding 8px 0`, 12/16 | 35 × 5 | 35 |

The substantive correction is accurate: the 44px values are min-heights and the
rendered heights vary (Models). The citation reproduces Routing 53 and Overview
35; the current Models/Activity numbers differ only because the row content
differs from Run 22 — the citation is correctly attributed to the Run 22 review.
The remaining inaccuracy is F-29-V6: the prefix `min-height` is wrong for the
gate's fixed 52px.

### 2.3 F-29-V3 — frame invariance, live

| Surface | Variant | Footer left | Evidence |
|---|---|---|---|
| Routing empty (0 rows) | **split** | **snapshot 21:28 · policy r1** | `verify/round2-empty.json`, `round2-empty-routing-1440.png` |
| Routing ready (5 rows) | split | snapshot 21:29 · policy r1 | `verify/seeded.json` |
| Routing 401 error | **split** | **snapshot 21:29 · policy r1** | `verify/forced.json`, `forced-http401-1440.png` |
| Routing decode error (1440 + 390) | **split** | **snapshot 21:29 · policy r1** | `forced-decode-1440.png`, `forced-decode-390.png` |
| Routing network offline | split | snapshot 21:29 · policy r1 | `forced-network-1440.png` |
| Overview loading / error / ready | railless | **router policy** | `verify/forced.json`, `overview-390.json` |

![Empty Routing at 1440 with the tab frame](../../docs/assets/runs/29-states-spacing-hygiene/verify/round2-empty-routing-1440.png)
![Routing decode error at 1440 with the live footer](../../docs/assets/runs/29-states-spacing-hygiene/verify/forced-decode-1440.png)

Accepting the implementer's reading: DEC-29-03 says a state replaces the tab's
table/content area, and DEC-29-06 asks for the same **frame** variant and footer.
The rail/two-pane grid is page content (the `page-body` inside the tab), so a
state that keeps `data-variant="split"`, the gutter and the live footer while
omitting the rail is frame-invariant as specified. The frame is no longer swapped
for a placeholder; I no longer consider this a defect.

### 2.4 F-29-V4 — the new Scene test can fail

`scene: a non-retryable error offers Reload DSH, not Retry, and names the field`
(`packages/ui/src/EvidencePages.scene.test.ts:188`) asserts all three:

- control (unmutated): **PASS**, exit 0;
- mutation M-A — force the error action to render Retry (`retryable === false` →
  `false`): the test **FAILS** at `Reload DSH` `toExist`;
- mutation M-B — drop the `.router-state-field` line: the test **FAILS**
  (exit 1) on the field `toExist`.

Both mutations were applied to a backup copy and restored byte-for-byte;
`git status` for the file is clean.

### 2.5 Gates

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` / `tsc -p tsconfig.test.json` | **0 / 0** |
| `scripts/build-client.mjs` | **byte-identical** — sha256 `5bfba03a…48e4` before and after |
| `pnpm test` (package.json script) | **387/387 pass, 0 fail**, exit 0 |
| `scripts/run-state.mjs` | **valid** |
| `scripts/paper-sync.mjs check` | **paper matches run.json (8 nodes)** |
| `scripts/verify-ui.mjs` | **PASS** (committed; port 52362/CDP 9420) |

## 3. Final verdict per acceptance item

### Run acceptance

| Acceptance | Verdict |
|---|---|
| All five tabs captured in empty, loading and error states | **partial (environment-limited)** — Routing/Activity empty, Overview loading+error, Routing error, Models error (verify-ui) are live; Models empty is unreachable while the remote catalog is configured, Engine states are not captured. The shared component covers the mounts and Scene tests pin the states. |
| spacing table in the review | **pass** — §6.3, unchanged by the repairs. |
| verify-ui report attached | **pass** — committed harness PASS on 52362/9420, report + 6 captures; instrumented proof it exercises the sweep. |

### R-29-01

| Acceptance | Verdict |
|---|---|
| all five tabs, including Overview, render EvidenceStatus for loading, empty and error | **partial** — Overview has loading+error (no empty surface by design); Models/Engine empty not captured (environment); all mounts use the shared component. |
| Routing and Activity no longer special-case their empty state | **pass** — live shared empty; guard and inline blocks gone. |
| a decode failure names the field and reads differently from a network failure | **pass** — field `evidence.policy.mainModel` + Reload DSH; network reads as the offline notice. |
| a state replaces the tab content, not the whole page | **pass** — frame variant + live footer preserved; the content grid/rail is content (accepted reading). |
| Story/Scene tests cover null payload, rejected fetch and schema mismatch; live forced failure | **pass** — plus the non-retryable branch, mutation-verified. |

### R-29-02

| Acceptance | Verdict |
|---|---|
| F-22-05 corrected as a documentation change | **pass with F-29-V6** — the 44px values are now correctly min-heights with rendered heights; the `44/44/52` prefix mislabels the gate's fixed 52px. |
| F-22-08 moved to F-29-02 with the reason | **pass** (run.json followUp F-29-02). |
| no spacing changes beyond the state cards | **pass** — tokens/PageFrame untouched; only state props/CSS. |

## 4. Residual finding and observations

**F-29-V6 (low, documentation).** The audit summary row reads
`Three table/row primitives (min-height 44/44/52 — rendered heights vary)`.
`.router-gate` is `height: 52px` (renders 53) at >760 and only becomes
`height:auto; min-height:44` at ≤760, so the gate is not a min-height. Suggested
wording: `min-height 44/44 · height 52`. The correction paragraph itself is
accurate.

Observations (not findings): verify-ui's report still records a stale
`devtools.sessionId` (it takes the first session, not the run's instance);
capture coverage for Models/Engine empty remains environment-limited.

## 5. Round-1 record (preserved)

Round 1 verified **95a85c5** (code 10ed0c2) and filed F-29-V1..V5. The core
behaviour was already correct; the round-1 evidence remains valid for the
unchanged parts:

- **Empty state, zero rows**: Routing `policy r1 · 5 gates · ledger 0 rows`,
  Activity `last 24 h · 0 rows · policy r1`, shared `EvidenceStatus` card, mono
  hint ("Geist Mono", 10px/13px); 12/12 checks at 1440 and 390. Then 5 host-schema
  rows + restart removed the empty state (Routing 1 decision/5 gates, Activity 5
  rows).
- **Forced failures**: network → offline notice + Retry; 401 → "Unauthorized — …"
  + Retry; 200 wrong body → authored copy + field `evidence.policy.mainModel` +
  Reload DSH, no Retry; Overview paused → "Reading overview evidence" → error +
  Retry → recovery.
- **Spacing (literals)**: `.router-state` padding 28 0 8 0, gap 8, max-width 620,
  min-height auto; box 36; actions gap 10/pad-top 2; frame 32/28/856 at 1440 and
  20/20/800 at 390; no overflow/clipping at 390.
- **DevTools round 2**: session `mx2cuvl1-k3`; `OpenEditor floorTps=50` →
  `Updated seq 4`; `diff_state` `editor null → {key:"floorTps",draft:"50"}`;
  DOM cross-check popover + close glyph. (`verify/devtools.json`)
- Round-1 gates: tsc 0/0, build byte-identical, suite 366, run-state valid,
  paper-sync 8 nodes; verify-ui failed then (F-29-V1).

Round-1 captures remain under `verify/` (empty, seeded, forced, overview,
devtools) and `verify-ui/`; `verify/report-round1.json` is the round-1 machine
record.

## 6. Records

- `verify/report.json` (round 2, consolidated), `verify/report-round1.json`
- `verify/round2-empty.json`, `verify/round2-rows.json`,
  `verify/round2-empty-routing-1440.png`
- `verify/forced.json`, `verify/seeded.json`, `verify/overview-390.json`,
  `verify/devtools.json` (round 2)
- `verify/verify-ui-instrumented.json` + `verify-ui-instrumented.mjs`
- `verify-ui/report.json` + captures (round 2, committed harness)
- Round-1 captures listed in §5.

Limits: Models empty is unreachable in this profile (remote catalog ⇒ partial);
Engine empty not captured; the "all five tabs × three states" acceptance remains
environment-limited. The instance and Chrome are stopped after the captures.
