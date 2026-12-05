# Run 25 · Context/Roles centred-width fix — visual review

- **Run:** 25-context-page
- **Reviewer:** visual-reviewer
- **Date:** 2026-12-02
- **Scope:** visual review of the centred-width fix — Context and Roles tabs adopt PageFrame canonical geometry (width:100%; max-width:1180px; margin:0 auto; padding:32px, 20px under 760px) via `.router-settings-host`, replacing the old 620px left-aligned Settings column.
- **Method:** direct image inspection (read_image) plus PIL pixel measurement (hairline/card-edge detection, dark threshold max-channel < 238).

## Verdict

**FAIL** — the centring fix itself passes cleanly at both desktop widths (a and b hold exactly), but (c) does not hold: the capture labelled `settings-context-390.png` is byte-identical to `settings-roles-390.png` (no unique Context mobile capture), and the 390 capture shows the enabled L2 selects running to the viewport right edge, clipped ~20px past the gutter. If the two mobile items are fixed or explicitly waived by Owner, the width fix is sound.

## (a) Centred and same width as Routing — PASS

Measured with PIL on the actual PNGs (all 1440 captures are 1440×900; wide capture 1728×900):

- **Sidebar divider at x=279** in every desktop capture → content wrapper spans 280..1440 = **1160px** at 1440 (expected 1160) and 280..1728 = **1448px** at 1728 (expected 1448).
- **Context @1440:** all 15 row hairlines measure **exactly x=312..1407** (span 1095) → 32px padding left (312−280) and 33px right incl. the 1px line (1440−1407). The column fills the 1160px wrapper (under the 1180 cap) and is **no longer a left-aligned 620px column**.
- **Roles @1440:** every row hairline measures **the same 312..1407** — Context and Roles are pixel-identical columns.
- **Routing @1440 (comparison):** header bottom border identical in all three tabs (y=43, x 284..1439). The "Current decision" card's top/bottom borders measure **x 316..1403** — the same content box as settings' 312..1407 minus the card's own 1px border and rounded-corner antialiasing (≤4px at line extremes). Routing's two-column grid (Decision order + Ceiling rail) also lives inside the same 312..1407 box. **Edges line up within hairline tolerance; same width, same centring.**

## (b) Equal left/right margins at 1728 — PASS

- Row hairlines at **x=446..1561** on every row (content width 1116 = 1180 − 2×32 padding).
- Column outer edges (incl. padding) = **414..1593** → **left gutter 414−280 = 134px, right gutter 1728−1593 = 135px — equal within 1px**. The column caps at the 1180px max-width and is centred, exactly the stated 134px/134px expectation.
- Inner content width (1116px) is identical to the 1440 capture (1116px between 312..1407 + …) — line lengths do not stretch with the viewport.

## (c) 390 layout — FAIL (two findings)

What holds:
- No sidebar at 390 (no divider detectable); single column; **row hairlines uniformly x=20..369** → the 20px reduced padding applies on both sides; nothing runs under a sidebar.
- Tab nav wraps to two lines ("Roles" on the second line with its underline); header row ("Roles · healthy · Refresh · gear") sits below — acceptable, no clipping.

Findings:
1. **Capture provenance defect:** `settings-context-390.png` and `settings-roles-390.png` are **byte-identical** (both sha256 `961180801e0d379eb8f4910fd445ee0a9a8ed7da6092b82a89cdcd263ac9f080`), and the shared image shows the **Roles** tab (heading "Roles", L1·CONTROLLER content). The mobile **Context** state therefore has no unique capture and cannot be accepted as verified for Context.
2. **Content clipping at 390 (Roles):** the enabled **L2 "model" select** (box rows y≈620–645) and **"fallback 1" select** (y≈665–690) run to the viewport edge — their gray control fill (rgb 234) reaches x=389 and border/chevron pixels (rgb 196) sit at x=389 — i.e. they overflow **~20px past the 369px gutter** used by every other element, right border/chevron clipped. These enabled rows keep label+control inline at 390, while the disabled L1 selects stack the label above the field and correctly end at x=368. Context's 1440 rows use the same inline label+select pattern (mode/trigger/identifiers), so the same overflow is plausible on Context at 390 — unverified because of finding 1.

## (d) Other visual defects — none material on desktop

- **Row alignment:** every right-aligned control (toggles, selects, number fields) terminates at x=1407 on both 1440 tabs; section headers ("L1/L2/L3 · …", "TOOL SUBSET FOR SUBAGENTS", …) all start at the content left edge; no stray or doubled hairlines. (The darker pixels extending the bottom rule to x=1439 at y=889/872 are the DSH bottom-right overlay badge painted over the capture corner, not page content.)
- **Footer/last row:** trailing helper copy wraps inside the gutter; a closing hairline exists at the content bottom (context y=889, roles y=872). No orphaned footer.
- **1728:** gutters symmetric; no inconsistent gaps; card/rail geometry unchanged from 1440.
- **Mobile:** 20px gutters consistent everywhere except the two overflowing selects above; 7-tab nav wrap is acceptable at 390.

## Captures inspected

- docs/assets/runs/25-context-page/verify-ui/settings-context-1440.png
- docs/assets/runs/25-context-page/verify-ui/settings-roles-1440.png
- docs/assets/runs/25-context-page/verify-ui/settings-context-wide-1728.png
- docs/assets/runs/25-context-page/verify-ui/settings-context-390.png
- docs/assets/runs/25-context-page/verify-ui/settings-roles-390.png
- docs/assets/runs/25-context-page/verify-ui/routing-1440.png

## Required to flip to PASS

1. Re-capture the Context tab at 390 as a distinct file (`settings-context-390.png` currently duplicates the Roles capture).
2. Fix or explicitly waive the 390 overflow: enabled selects (Roles L2 model/fallback; check Context mode/trigger/identifiers) must respect the 20px right gutter at narrow widths.
