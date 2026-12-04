# P6 · Repair round — verifier findings D1–D7 (Run 34)

Repair agent: i34-repair · 2026-12-04 · repairs for the findings in
[../review/verifier.md](../review/verifier.md) (D1–D7) and the reviewer findings in
[../review/reviewer.md](../review/reviewer.md) (F-34-01/14/15/17/19 + dead
imports/selector). No copy or behaviour changed beyond the board-approved strings
D3/D4 quote; run.json and Paper untouched (Paper read-only).

## Reviewer findings (all done earlier in this round)

- **F-34-01** Routing gate rows now caption with the board's meaning sentences and the POLICY/ADAPTER/DERIVED/ROUTER source tags (see D4 — same fix, one pass).
- **F-34-14** Kit Checkbox adoption in the Context tool-subset editor (headless part, key'd); CSS keys on `[aria-checked="true"]` — live probe confirms the kit root renders `role="checkbox" aria-checked="true"` (P6/probes.json `Context@1440.probes.kitCheckbox`).
- **F-34-15** Kit Button adoption across the touched action sites (no `key` config — Button is a view function); scene tests updated for the kit Button root.
- **F-34-17** Notice surface recipe unified (`.router-notice.router-panel` + `data-surface="flush"`); hygiene census updated to count the two notice sites and to allow multiline attr chains.
- **F-34-19** Dead CSS (`.router-decision-rev` etc.) and the dead `--radius-panel` selector removed; `--radius-card` is the live radius token.
- Dead imports/selector cleanup verified by tsc ×2 clean + hygiene 15/15.

## Verifier findings

### D1 · frame needs the page-card surface — DONE
`.page-frame` is now `.page-frame.router-panel` + `data-surface="raised"` (PageFrame.ts), and every panel base in the touched files carries the panel class + data-surface attr (hygiene census enforces it). Live proof, all 14 views (P6/probes.json): frame computed border `1px solid rgb(223,223,221)` = `--color-line-panel` #DFDFDD, radius `8px` = `--radius-card`, bg #fff; every panel instance on every tab reports `panel:true`, a non-null surface, 1px border, 8px radius.

### D2 · Models rebuild to the board order — DONE
Content order (railless variant): Context note banner → bordered stats card → **Catalogue** panel with thead Provider · Model · Role · State · Context → full-width Selected model. Structural proof at 1440 and 390 (P6/probes-2.json `models@1440`/`models@390`): units in exactly that order, `head: ["Provider","Model","Role","State","Context"]`, `detailW === catalogueW === bodyW` (1089/343). The body is wrapped in `.page-body` (railless single column) so layout-check's expected root is present.
**Deviation (recorded):** the provider cell shows the engine/remote naming already used by the catalogue rows; Tps/Kv/Ttft stats moved into the mobile sub-line and the KV list (the 1360px three-column block was retired with the rebuild — see Breakpoints).

### D3 · three Context note strings verbatim — DONE
`Context@1440/390.probes.D3 = {toolSubset:true, prune:true, lazy:true}` — all three board sentences render verbatim.

### D4 · Routing gates match the board — DONE
Gate meanings are the board captions verbatim (probes: the five sentences at both widths); source tag renders uppercase via the caps token set (`transform:"uppercase"`, rendered true); `policy rN · id` meta sits under the subtitle (`metaUnderSubtitle:true`, moved out of the card head, mono `--color-meta`); Pinned card renders in the main column below Escapes (`pinnedInMain:true` — moved out of the rail, which the railless Models/Routing rebuild no longer renders).

### D5 · joined-record labels sentence case — DONE
`.router-record-label` lost the uppercase transform (`transform:"none"`, `--color-meta`, `letter-spacing: var(--tracking-none)`); body meta type is `--text-meta`. Probe `Activity@1440/390.probes.D5 = {text:"Queue", transform:"none", color:"rgb(95,95,95)"}`. The record **head** keeps its uppercase treatment per the board (16WJ-0); only the labels changed.

### D6 · Engine actions to the footer — DONE
PageFrame gained an optional footer slot (DEC-34-03: actions-only; `props.footer:"actions"` + `slots.footer`), Engine now puts **Test connection** and **Save** there: `D6.footer = {buttons:2, texts:["Test connection","Save"]}` at 1440 and 390. The CURRENT eyebrow is gone (`eyebrow:false`) and the in-card test row/result block is removed (`testRow:false`), its dead CSS deleted with it.
**Deviation (recorded):** the last-probe status line stays in the card — it is data (probe result), not an action — and the probe **stamp** text was removed with the row (the footer keeps the action, the card keeps the outcome).

### D7 · "+ add fallback" right-aligned — DONE
The fallbacks action carries `.router-settings-action-end` (`margin-left:auto`): live `gapToContentRight = 1px` at 1440 and 390 against the panel's 16px content padding (P6/probes-2.json `roles-align@*`) — flush right within the content edge, matching board 19M1-0.

## Layout fixes this round
- Restored the `.page-body` wrapper on the rebuilt Models content (layout-check's per-tab expected root); railless `.page-body` now stacks multiple units with the frame's one gap token (28/20), single-child bodies unaffected.
- layout-check no longer flags the kit headless components' visually-hidden value-text spans (absolute 1×1 clip box) as horizontal overflow — the six "SPAN. ×6" Routing failures at 560/390 were kit Progress hidden text, not real overflow.
- Breakpoint set is now {1180, 1100, 900, 760}: the 1360 block was retired with the Models rebuild; layout-coverage pin updated with the reason (literal-px cuts kept).

## DevTools MCP cycles (docs/WORKFLOW.md §18)
Transcript: [P6/devtools-cycles.json](P6/devtools-cycles.json). get_state → dispatch → wait → diff_state recorded for every touched page:
- **Activity**: `PickedActivityRow dt-2` → Updated (seq 4); get_state shows `selectedId:"dt-2"`.
- **Engine**: `UpdatedEndpoint` draft → seq 6, state shows the draft, revert → seq 7; final state shows 8000, no 8123.
- **Context + Roles** (two SettingsPage sessions): `Toggled context.toolSubset.enabled` → applied 1/1; diff_state: `draft.context.toolSubset.enabled true→false; dirty false→true`; reverted (seq 24).
- **Models / Routing**: message grammar is `Schema.Never` — no dispatchable message exists; recorded get_state (full payload + model) and get_chain (SessionStarted→Mounted) cross-checks instead, noted in the transcript.

## Gate results (final, this round)
- tsc `tsconfig.json` + `tsconfig.test.json`: clean.
- build-client: `packages/plugin/client/index.js`, 2,421,580 chars / 69,486 lines.
- ui + mount suites: 199/199. hygiene: 15/15. layout-coverage: 3/3.
- **layout-check: PASS — 100 probes** in the active tab wrapper at 1440/1361/1360/1280/1181/1180/1101/1100/1024/1000/929/901/900/761/760/621/620/561/560/390 → runs/25-context-page/evidence/layout/layout.json.
- full suite: 733 tests, **726 pass / 5 fail / 2 skipped** — the 5 failures are the pre-existing external `~/.dsh` tensorfold model-config checks (environment, unrelated to Run 34; same baseline as before this run).
- verify-ui: **PASS** — three tabs rendered on a fresh instance (52282), host build id === served client build id (7b76274b…), its internal layout check green. Report: docs/assets/runs/25-context-page/verify-ui/report.json.

## Captures (post-repair, live dsh @ 52290 via CDP; final bundle)
P6/overview-{1440,390}.png · models-{1440,390}.png · routing-{1440,390}.png · activity-{1440,390}.png · engine-{1440,390}.png · context-{1440,390}.png · roles-{1440,390}.png; probes: P6/probes.json (D1/D3–D7 per tab) + P6/probes-2.json (D2 structure, kit Checkbox, D7 alignment). Capture drivers kept: P6/capture.mjs, P6/capture2.mjs.
