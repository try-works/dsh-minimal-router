# Run 22 — UI consistency audit: findings summary

Verdict: Owner’s report is **confirmed**. Full detail: <code>docs/AUDIT-2026-11-29-ui-consistency.md</code>.

16 findings — by axis: components 6 · layout 4 · tokens 4 · states 2.
By severity: high 6 · medium 9 · low 1.

| ID | Axis | Sev | One line |
|---|---|---|---|
| F-22-01 | components | high | EvidencePages <code>PageCss</code> = 3 overlapping blocks (base / canonical / R7f) redefining 40+ classes |
| F-22-02 | components | high | Overview vs evidence tabs are two styling systems (no shared page/card/chip) |
| F-22-03 | components | high | two chips: Overview inline 5px/13px/26px vs Activity <code>.router-chip</code> 4px/9.5px/24px |
| F-22-04 | components | med | two buttons: <code>.router-button</code> 11px vs <code>.router-shell-action</code> 12px |
| F-22-05 | components | med | three rows: <code>.router-row</code> 44 / <code>.router-activity-row</code> 44 / <code>.router-gate</code> 52 |
| F-22-06 | components | med | four state paths: <code>.router-empty</code> / EvidenceStatus / EvidenceNotice / inline |
| F-22-07 | layout | high | page padding 40/44/48 (Overview) vs 32 (evidence) |
| F-22-08 | layout | med | card/detail padding 16 vs canonical 18 |
| F-22-09 | layout | med | KPI 20px vs 18px; detail 328px vs 264px |
| F-22-10 | layout | med | button 11px; labels 9/12/12.5/13/20 across tabs |
| F-22-11 | tokens | high | 17 distinct font-size literals in EvidencePages CSS (18 union across 4 files; 0 type tokens) |
| F-22-12 | tokens | med | radius tokens unused; literals 4/5/6/8/10/50% |
| F-22-13 | tokens | med | 3 hairline grays: --line / --hairline / --stroke |
| F-22-14 | tokens | low | 2 shadow systems + 2 blacks (vendor oklch leaks) |
| F-22-15 | states | high | no hover on button/chip/segment/model/pager (transition but no :hover) |
| F-22-16 | states | med | disabled 3 ways (:disabled / [aria-disabled] / [data-future]) |

Three worst: **F-22-01** (3-block CSS duplication, root cause), **F-22-02** (two
styling systems), **F-22-11** (17 literal font sizes in EvidencePages CSS).

Already consistent: focus ring (one grouped rule), core 6 colour tokens, font
families, evidence-tab shell (Kpis/Footer/32/28/1180), tab row, popover elevation,
reduced-motion, honest empty states.

Evidence: 12 screenshots in <code>docs/assets/runs/22-ui-consistency-audit/</code> (1440+390
× 5 tabs + settings). This auditor could not eyeball images (its model has no image input); a vision-capable reviewer (deepseek-flash) is assigned for the visual pass;
measurements are computed-style + source parse.