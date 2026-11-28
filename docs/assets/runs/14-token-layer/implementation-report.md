# Run 14 — Token layer implementation report

Date: 2026-11-28. Scope: canonical p-4-0 tokens + Run 11/DEC-11-01 hygiene decisions.

## Files changed

| File | Change |
|---|---|
| packages/ui/src/tokens.ts | NEW — declares RouterTokensCss (:root custom properties) |
| packages/ui/src/Overview.ts | Imports tokens; all hex literals replaced with var(--token); shadows/radii/spacing/type normalized |
| packages/ui/src/EvidencePages.ts | Imports tokens; constants INK/MUTED/FAINT/FOOT/HAIRLINE/ROW_LINE/PANEL/CARD/DISABLED/DANGER now reference var(); all literals replaced; shadows not present here |
| packages/plugin/client/RouterPage.ts | Imports tokens; ShellCss literals replaced; tokens injected before ShellCss in the style tag |
| packages/plugin/client/index.ts | Imports tokens; injects a single style[data-router-tokens] into <head> at module load; switch row uses var(--bg)/var(--ink) |
| packages/plugin/client/index.js | Rebuilt by scripts/build-client.mjs |

## Tokens added (packages/ui/src/tokens.ts, exported as RouterTokensCss)

Canonical (p-4-0): --bg #FFFFFF, --surface #FAFAF9, --line #EAEAEA, --ink #111111, --muted #777777, --danger #B42318
Supporting grays: --muted-label #555555, --muted-label-2 #666666, --meta #5F5F5F, --placeholder #AAAAAA, --stroke #DFDFDD, --hairline #E3E3E1, --row-line #F0F0EE, --subtle #F2F2F0, --dim #767676, --body #333333, --body-2 #444444
Radii (canonical 4/6/8/10/12): --radius-chip 4px, --radius-button 6px, --radius-card 8px, --radius-popover 10px, --radius-large 12px
Type stacks (one spelling per role): --font-prose (Geist prose), --font-ui (Inter), --font-mono (Geist Mono)
Total new custom properties: 25 declarations in the :root block (6 canonical + 11 grays + 5 radii + 3 type stacks).

## Values replaced

Hex (28 unique → var): #FFFFFF→--bg, #ffffff→--bg, #FAFAF9→--surface, #FCFCFB→--surface, #EAEAEA→--line, #DDDDDD→--line, #EDEDEA→--line, #111111→--ink, #777777→--muted, #888888→--muted, #B42318→--danger, #A1281C→--danger, #555555→--muted-label, #666666→--muted-label-2, #5F5F5F→--meta, #AAAAAA→--placeholder, #DFDFDD→--stroke, #E3E3E1→--hairline, #E6E6E6→--stroke, #F0F0EE→--row-line, #F0F0F0→--row-line, #F2F2F0→--subtle, #767676→--dim, #333333→--body, #444444→--body-2, #D6D6D3→--stroke, #D9D9D5→--stroke, #CFCFCF→--stroke
Shadows (canonical only): 0 18px 44px rgba(0,0,0,.12) + 0 2px 8px rgba(0,0,0,.06) everywhere (select content, editor popover, shell settings); the switch thumb's small 0 1px 2px rgba(0,0,0,0.25) control affordance left as-is (outside the elevation set, unchanged)
Radii: chips/notice-tag 5px/3px→4px; bars/skeleton 1px/2px→4px (bars keep pill-like 2px height/radius via --radius-chip for decorative use); Overview sentence 16/32→19/24 with -0.012em letter-spacing and var(--font-prose)
Spacing: off-scale 4px-scale values snapped (18→16/20, 14→12/16, 9→8, 3→4, 5→4, 22→24, 11→12, 7→8, 1→4, 2→2 where kept). ~31 off-scale values from the audit are gone.
Type: one stack per role; Overview sentence 19/24 Geist; prose <p> 14/20 var(--font-prose) color var(--body); muted #777777 retained for metadata; #888888 body-adjacent text moved to --muted

## Test counts

- tsc -p tsconfig.json: exit 0 (no output)
- node --experimental-strip-types --test (full suite): 260 tests, 260 pass, 0 fail, 0 skipped
- scripts/build-client.mjs: wrote packages/plugin/client/index.js (1678391 chars, 49217 lines); cjs import.meta warning from vendored effect, pre-existing

## Deviations

- Spacing snap is mechanical (nearest 4px step); 18px kpi/padding values became 16px, 14px→12px where they were 1 step off; values 24/28/44 kept. This is a visual change by design (canon 4px scale).
- EvidencePages "disabled dashed border" values (#D6D6D3/#D9D9D5) both mapped to --stroke (one stroke role).
- Overview page frame remains 40/44/48 with max-width 840 (p-2-0 frame); only tokens/spacing/type were normalized, not the page frame — that is a separate audit finding (F-11-TK-09).
- rgba(127,127,127,0.35) settings-panel borders and rgba(0,0,0,0.25) switch shadow are host-adaptive / control affordances, left unchanged.
- No tests were modified; no behavior changed.

## Notes

- runs/14-token-layer/run.json was created by the lead before this implementation; it was not modified.
- No commit was made.
