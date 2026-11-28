# Run 11 — frontend audit findings (synthesis)

Date: 2026-11-28. Run 11 `11-frontend-audit` (T-016). No code was changed in this run.
Sources: [code-audit.md](code-audit.md) (Effect UI, 44 findings), [ui-sdk-audit.md](ui-sdk-audit.md) (UI SDK, 10),
[tokens-audit.md](tokens-audit.md) (tokens/theme, 11), [visual-audit.md](visual-audit.md) (visual/design-system, 36).
Total 101 findings: **P0 2 · P1 27 · P2 58 · P3 14** (report-local severities; see each file).

## Headline

The Router UI is functionally green (47/47 frontend tests, both typechecks clean) but three systemic gaps sit underneath it:

1. **Effect UI effects are in the wrong place.** Policy writes run inside `update` via raw `fetch` with `.catch(() => {})`
   and optimistic `rev + 1`; there are **zero Commands / Queries / Subscriptions / Mounts** in the whole frontend.
   The write path is unreachable from Story, conflicts are silent, and one failed write leaves the local rev ahead
   of the host so every later edit 409s until remount (code-audit F-01, F-08, F-24/F-39/F-43; ui-sdk #3).
2. **No token layer exists.** 170 hex literals / 28 unique colours; 44 (26%) map to no p-4-0 token; 0 CSS custom
   properties declared; one stroke role uses four grays; two reds; muted text at 3.54:1 and canonical `--muted`
   itself at 4.48:1. Tokens live only on Paper (tokens-audit; visual V-05/V-02/V-20).
3. **UI SDK coverage is 1 of 56 shipped entry points.** Only `ui-select` is used (3 instances). Tabs, the Settings
   dialog, toggles/segmented controls and popovers are hand-built; the tab row has no arrow-key/roving focus and the
   dialog has no focus trap/aria-modal (ui-sdk #1/#2; visual V-01–V-04).

## Prioritized fixes (proposed follow-up tasks, in order)

| # | Task (proposed) | Covers | Severity |
|---|---|---|---|
| A | **Effect UI effects refactor**: move policy writes into Commands with typed results; remove raw fetch from `update`; surface 409 with reload/rollback; keep Story resolvable. | code-audit F-01/F-08/F-24; ui-sdk #3 | P0 |
| B | **Engine save/probe wiring**: replace `RequestedSave/Save` stubs and the React DOM-scrape of inputs with typed props/messages and a real Command; wire adapter segments to their handler or disable them. | code-audit F-13 (P0), F-31; visual V-24–V-26 | P0/P1 |
| C | **Token layer + theme**: declare the p-4-0 tokens as CSS custom properties, replace the 170 literals (highest-reuse first: stroke grays, text greys, two reds), fix contrast (#888→#6B6B6B or darker, muted token), declare font packages, consolidate the three stacked EvidencePages CSS layers. | tokens-audit #1–#6; visual V-02/V-05 | P1 |
| D | **UI SDK primitives**: adopt `ui-tabs` (keyboard/roving/aria-controls), `ui-popover`/dialog for Settings (focus trap, aria-modal) and the chip editors; use `Switch` for auto-routing if the contract holds; add missing select parts; stop `!important` fights. | ui-sdk #1/#2/#4/#5; visual V-03/V-04 | P1 |
| E | **Accessibility pass**: one focus language (remove UA ring mismatch), ≥24×24 targets for chip/select triggers/tabs/checkbox, aria semantics for pagination/bars/segments, Escape/outside dismissal for editors, keyboard tests. | visual V-03/V-04; code-audit F-07; ui-sdk #1/#2 | P1 |
| F | **Test coverage**: Scene/Story state tests for the 4 components without them (RouterPage, SettingsStub, AutoRoutingItem, RouterIcon), Engine save/probe, CSV, keyboard/popover, acknowledgement assertions; register the vendor select in test setup so a dropped import fails. | code-audit coverage table; ui-sdk #4 | P1 |
| G | **Visual chrome drift**: align header/content left edge, canonical Refresh/gear/dot sizes, tab metrics, 390 header, Models row zoom issues, missing Engine canonical screen. | visual V-01/V-02/V-06–V-23 | P2 |

## Notable individual findings

- **P0** Engine Save sets `saved` and never POSTs; the actual POST reads DOM inputs from React (code-audit F-13).
- **P0** Policy writes inside `update` with swallowed errors + optimistic rev (code-audit F-01).
- **P1** Advisory chip opens the floor editor and saves an empty patch (code-audit F-02).
- **P1** API key is a plain `Schema.String` in the page model; should be `Schema.Redacted` (code-audit F-14).
- **P1** Mount boundary erases types (`unknown` casts), React shell untested (code-audit F-24/F-39).
- **P1** Settings "dialog" has no focus trap/aria-modal (ui-sdk #2); tab row has no arrow keys (ui-sdk #1).
- **P1** No token layer; canonical muted token fails contrast (tokens-audit #1/#3).
- **P1** Two focus languages and 18px-tall focusable targets (visual V-03/V-04).

## Evidence

- Reports: code-audit.md, ui-sdk-audit.md, tokens-audit.md, visual-audit.md (this directory).
- Captures: docs/assets/runs/11-frontend-audit/*.png (10 live screens at 1440/390, settings section+popover, focus, 8 zoom crops, 5 canonical references).
- Baseline: 47/47 frontend tests, both typechecks clean (measured by code-auditor).
- No code, canonical page, or test was modified in this run.
