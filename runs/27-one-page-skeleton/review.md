# Run 27 — one-page-skeleton · independent review (S7)

Reviewer: **rev27** (not the author, not the verifier). Reviewed at HEAD
**8a06f57** (`fix(run27): declare the UI evidence the gate demands, record the
review findings`), working tree clean except untracked `.scratch/`,
`docs/assets/runs/26-evidence-pages-broken/lead-check/` and this review file.

Verdict: **APPROVE**. The blocking finding from the first pass (B1) is closed at
8a06f57 and re-verified; the suite is green (347/347). All three requirements are
met by observation; the four non-blocking findings are recorded as follow-ups
(F-27-03/04/05/06) and none blocks.

---

## Blocking — none

**B1 (CLOSED at 8a06f57).** The full suite previously failed because run 27 was at
`review` without a `verification.uiEvidence`. Re-checked at HEAD 8a06f57:

- `verification.uiEvidence` is now `{ report: "docs/assets/runs/27-one-page-skeleton/verify-ui/report.json", instancePort: 52340, devtoolsSession: "mx2458b1-kd", note: "…" }` — the report exists (7741 bytes) and `instancePort` is numeric, so both ui-evidence subtests ("declares…" and "names a report that exists") pass.
- Full suite via the exact `package.json` body: **347 tests, 347 pass, 0 fail**.
- `run-state.mjs`: valid. `paper-sync.mjs check`: paper matches run.json (8 nodes).

---

## Non-blocking (recorded as follow-ups, none blocks)

**F-27-04 (low) — segment/engine disabled chip dashed border is `var(--stroke)` #DFDFDD,
canonical §4 specifies #D6D6D3.** Fill (#FAFAF9) and text (#767676) match; the border
colour does not. Pre-existing value preserved (not introduced) by the fold; no dedicated
dashed-disabled-border token exists. Assigned to Run 28's token work.

**F-27-05 (medium) — the layout guards are string-scoped.** `PageFrame.test.ts` and
`scripts/bundle-literal.test.mjs` fail on their exact targets but would miss an inline
`style({...})` gutter/width (the old `Overview.ts:712` pattern), a new CSS file/string,
non-canonical spellings (`padding:32px`, `width: 1180px`, `minmax(328px,…)`), a new
width literal beyond 328/340/264, and a stale bundle (they read committed `index.js`
without rebuilding). **Does not block** — see the decision note below.

**F-27-06 (low) — the CSS fold pulled Run 28 typography across every tab** (KPI 22→18/22,
th 9→12/16, row 46→44, gates/panel 9px mono→20px sans, state-title 14→20, engine-status
9.5→12/16, model-sub →block). Recorded in the phase-2 audit and now as F-27-06; Run 28
must tokenise rather than re-measure.

**F-27-03 (low) — the verify-ui rail locator matches the first `.router-rail` in document
order** (the hidden Routing rail), so a non-active tab reports rail 0. Harness-only quirk;
does not affect the acceptance item, which is met by the Routing rail.

### Decision note on F-27-05 (does not block)

The guards are honest regression pins, not a proof the frame can never be re-owned — and
that is acceptable for a layout-unification run. The frame ownership is additionally
guaranteed by (a) the Scene/TestHost tests asserting `data-page-frame` + a single footer
for every tab, (b) the live 1440/390 verification (32px/20px gutter identical across all
five, no content-box overflow, rail observed at 357.3/1408), and (c) this reviewer's diff
inspection (no `.router-page` selector, `.router-body` moved to `.page-body`, no
gutter/width/footer outside `PageFrame.ts`). A structural guard is a hardening task, not
a correctness requirement.

If this were to block, the minimum structural check I would accept is: a test that scans
**every** `.ts`/`.mjs` source file under `packages/ui/src` and
`packages/plugin/client` for the frame-layout literals (`padding: 32px`,
`max-width: 1180px`, `margin: 0 auto`, `min-height: calc(100vh`,
`flex: 0 0 <digits>px`, and `width: (328|340|264|760)px`) while whitelisting
`PageFrame.ts` and the legitimate content-level column widths (state 88 / role 170 / num
66 / context 74 / gate 24·110·70 / activity 52·150·150·90·90·80), plus re-running the
bundle-literal assertion against a freshly built bundle rather than the committed file.
That is F-27-05's hardening scope; I recommend carrying it to Run 28 rather than blocking.

---

## Per-requirement assessment

**R-27-01 — one page frame used by all five tabs: PASS.**
`PageFrame.ts` is the sole owner of gutter (`padding 32px` / 20px), content width
(`max-width 1180px`), min-height and footer. No `.router-page` selector remains (grep
finds only `.router-pager`, a distinct selector); `.router-body` moved to `.page-body`
in `PageFrame.ts`. All seven `EvidencePages.ts` render sites (356/553/742/762/1026/
1075/1361) and `Overview.ts:711` wrap content in `PageFrame`; the old `Overview.ts`
inline `padding: 40px 44px 48px` is gone. Scene tests (TestHost) assert `data-page-frame`
count 1 and "read-only · five tabs" count 1 for Models/Routing/Activity/Engine/EvidenceStatus
and Overview. Live: 32px gutter identical on all five tabs, footer right 1408 everywhere.

**R-27-02 — no duplicated layout CSS blocks: PASS.**
The three overlapping blocks (base, "canonical overrides", "R7f two-pane split") are folded
to one rule per selector; `EvidenceContentCss` carries no frame/gutter/width, and
`PageFrameCss` owns `padding: 32px` + `max-width: 1180px`. Spot-check against
DSH-UI-CANONICAL.md: `.router-kpi-value` 18/22 tabular ✓; `.router-th` mono 12/16
sentence-case #5F5F5F ✓ (drift-corrected "meta 12/16"); `.router-row` min-height 44 + 2px
rail ✓ (`--row-line` #F0F0EE vs canonical #F0F0F0 is a pre-existing token hair);
`.router-detail` title 17/22 500 ✓, border #DFDFDD ✓. The one off-canonical value is the
disabled border (F-27-04).

**R-27-03 — rail laid out by the frame, never a constant: PASS.**
`.page-body` owns `grid-template-columns: minmax(0,8fr) minmax(0,4fr); gap 24`,
collapsing to `minmax(0,1fr)` under 760px. No px rail/detail/main basis remains; bundle
greps (width 340/264, `flex: 0 0 328px`/`760px`, any "328px") return 0. The rail is
**observed** at 1440 (357.3/1408, grid 714.656/357.344 = 2.0), not inferred. Variants
correct: Overview railless, Models/Routing split, Activity split (F-27-01 divergence kept),
Engine railless.

## Scope honesty

DEC-27-02 (table cell widths out of scope) honoured — `.router-state-cell` 88px,
`.router-role-cell` 170px, `.router-num-cell` 66px, `.router-context-cell` 74px and the
gate/activity columns are still hard-coded and untouched. DEC-27-04 + F-27-01 honoured —
Activity keeps its rail and the canonical divergence is carried as a design decision. The
typography fold (F-27-06) is the one recorded scope expansion, acknowledged and routed to
Run 28.

## Gate output (rev27, HEAD 8a06f57)

| Gate | Result |
|---|---|
| tsc -p tsconfig.json | 0 errors |
| tsc -p tsconfig.test.json | 0 errors |
| scripts/build-client.mjs | byte-identical — sha256 74560c50…68c6f3 before == after, git diff empty |
| full suite (package.json script) | **347 / 347 pass / 0 fail** |
| scripts/run-state.mjs | valid (S7 in_progress) |
| scripts/paper-sync.mjs check | paper matches run.json (8 nodes) |

## Three next fixes (carried as follow-ups, not blockers)

1. **Run 28 tokenisation** closes F-27-04 + F-27-06: tokenise the folded typography and add
   a proper dashed-disabled-border token so the disabled constant stops pointing at
   `--stroke` (#DFDFDD → #D6D6D3).
2. **Guard hardening** closes F-27-05: extend the layout guard to scan the whole
   `packages/ui/src` (inline styles, new files, non-canonical spellings) and re-run the
   bundle-literal test against a freshly built bundle.
3. **Harness fix** closes F-27-03: scope the verify-ui rail locator to the visible
   `[data-page-frame]` so a non-active tab does not report the hidden Routing rail.
