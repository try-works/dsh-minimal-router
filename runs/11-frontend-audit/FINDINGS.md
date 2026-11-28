# Run 11 — frontend audit findings (synthesis)

Date: 2026-11-28. Run 11 `11-frontend-audit` (T-016). No code was changed in this run.
Sources: [code-audit.md](code-audit.md) (Effect UI, 44 findings), [ui-sdk-audit.md](ui-sdk-audit.md) (UI SDK, 10),
[tokens-audit.md](tokens-audit.md) (tokens/theme, 11), [visual-audit.md](visual-audit.md) (visual/design-system, 36).
Total 101 findings: **P0 2 · P1 27 · P2 52 · P3 20** (report-local severities after review correction; see each file).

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
| A | **Effect UI effects refactor**: move policy writes into Commands with typed results; remove raw fetch from `update`; surface 409 with reload/rollback; keep Story resolvable. | F-01, F-08, F-27, F-35 (openOverview synthetic click), F-29 (untyped router:* events), ui-sdk #3 (optimistic silent valuechange) | P0 |
| B | **Engine save/probe wiring**: replace `RequestedSave/Save` stubs and the React DOM-scrape with typed props/messages and a real Command; wire adapter segments or disable them; secret handling (`Schema.Redacted`) and the 10 unused locals. | F-13, F-14, F-15, F-31, F-39, F-16, F-02 (advisory chip saves empty patch) | P0/P1 |
| C | **Token layer + theme**: declare p-4-0 tokens as CSS custom properties, replace the 170 literals (stroke grays, text greys, two reds), fix contrast, declare fonts, consolidate the three stacked EvidencePages CSS layers. **Blocked on the canonical decision below for type/column values.** | tokens #1–#6; V-02, V-05, V-28 | P1 |
| D | **UI SDK primitives**: `ui-tabs` (keyboard/roving/aria-controls), `ui-popover`/dialog for Settings (focus trap, aria-modal) and chip editors; use `Switch` for auto-routing if contract holds. | ui-sdk #1, #2, #4, #5; V-03, V-04 | P1 |
| E | **Accessibility pass**: one focus language, ≥24×24 targets, aria semantics for pagination/bars/segments, Escape/outside dismissal, visible focus. | V-03, V-04, F-07, F-28 | P1 |
| F | **Test coverage**: Story/Scene state tests for RouterPage, SettingsStub, AutoRoutingItem, RouterIcon; Engine save/probe, CSV, keyboard/popover; register the vendor select in test setup. | code coverage table; ui-sdk #4 | P1 |
| G | **Visual chrome + structure drift (includes P1s; type/column values blocked by the decision below)**: header/content edge, Refresh/gear/dot metrics, sentence type/leading, column width, Routing empty-state structure, Models overflow, 390 header, Engine canonical screen. | V-01..V-36, including P1 V-06–V-23 (esp. V-07, V-08, V-14, V-15, V-16, V-20) and V-27–V-36 | P1 |
| H | **Typed boundary cleanup**: remove `unknown` casts in mount, replace untyped `router:*` CustomEvents and hidden refs with typed props/messages; dedupe dead branches. | F-03 (overview prop not initial*), F-05, F-06, F-24, F-28, F-29, F-35, F-09 | P1 |

## Open decision required (blocks C and part of G)

The visual audit reads p-2-0 (nodes `2Y0-0`/ `2XU-0`) as sentence **Geist 19/24** with a **752px** content column;
the token audit and `docs/DSH-UI-CANONICAL.md` §2/§3 record **Inter 14/20**, **32px** page padding and **1180px** content.
These cannot both be implemented. **Needs an Erik ruling before token/visual repairs start**: which source governs, or
whether p-2-0 should be updated. Recorded here instead of silently choosing.

## Notable individual findings

- **P0** Engine Save sets `saved` and never POSTs; the actual POST reads DOM inputs from React (F-13).
- **P0** Policy writes inside `update` with swallowed errors + optimistic rev (F-01).
- **P1** Sentence typography: 16/32 vs canonical 19/24 (V-07) and no single content column (V-08; sentence maxWidth 840, rules 1072 — the 752 target is part of the open decision).
- **P1** Routing empty state drops the gate rows/escapes/right rail that canonical D6a and the pre-regression implementation had (V-20; regression introduced by de1c0c2).
- **P1** Models grid overflows its padding box by 16px (V-14); table header mixes Inter/Geist Mono (V-15); model column wraps ids (V-16).
- **P1** Advisory chip opens the floor editor and saves an empty patch (F-02); API key is plain `Schema.String` (F-14).
- **P1** Settings dialog has no focus trap/aria-modal (ui-sdk #2); tab row has no arrow keys (ui-sdk #1).
- **P1** No token layer; canonical muted token fails contrast (tokens #1/#3).
- **P1** Two focus languages and 18px-tall focusable targets (V-03/V-04).
- **P1** Adapter segments are inert (`data-current`/`aria-disabled` only, no handler) and Retry/Open Engine controls are dead (F-15).

## Reviewer corrections (REV-11-01, applied)

- Severity split corrected to **P0 2 · P1 27 · P2 52 · P3 20** (mechanical parse of all 101 rows).
- V-08 wording corrected: sentence `maxWidth: 840`; only hr/empty rule span 1072; no claim of "no max-width".
- V-20 baseline proof is the de1c0c2 regression, not the populated run-08 capture.
- F-15 acknowledged `data-current`/`aria-disabled`; the finding is inertness, not missing attributes.
- "No primitives" holds for source; the built `index.js` contains vendor code.
- `paper-*.png` files are JPEG bytes despite the extension.
## Evidence

- Reports: code-audit.md, ui-sdk-audit.md, tokens-audit.md, visual-audit.md (this directory).
- Captures: docs/assets/runs/11-frontend-audit/*.png (10 live screens at 1440/390, settings section+popover, focus, 8 zoom crops, 5 canonical references).
- Baseline: 47/47 frontend tests, both typechecks clean (measured by code-auditor).
- No code, canonical page, or test was modified in this run.
