# Run 31 — Theme token proposals (T-036)

Palette (Owner's reference). Graphite is the main family; Indigo is accent only.

Graphite: 50 #F8F7F4 · 100 #ECEBE8 · 200 #D9D7D4 · 300 #BFBDBB · 400 #A3A19F ·
500 #878683 · 600 #6D6C69 · 700 #535250 · 800 #3B3A38 · 900 #1F1E1C.
Indigo: 50 #F4F7FF · 100 #E4EBFE · 200 #C9D6FE · 300 #A5BBFF · 400 #7E9AFF ·
500 #5B78FA · 600 #3A4FD1 · 700 #3245AC · 800 #202E84 · 900 #10175F.

Token names are mode-independent; each has a light and a dark value. Contrast ratios
are WCAG 2.x (sRGB relative luminance), computed, not guessed. Body text is >= 4.5:1
in every proposal and mode (in practice 10.6:1–15.55:1).

Rules held by all three: Graphite main; Indigo never a large surface and never the
default text/heading colour; light uses Graphite 50–200 surfaces with 800/900 text;
dark uses 800/900 surfaces with 50/100 text.

---

## A · "Quiet" — near-monochrome Graphite, hairline chrome, Indigo only on focus/selection

Distinct because Indigo is invisible at rest: the whole resting interface is Graphite
plus hairlines. Indigo enters only where the user is interacting (focus ring, text
selection). Surfaces are flat (panel == bg, elevation is a hairline, not a fill).

| token | light | dark |
|---|---|---|
| bg | #F8F7F4 (G50) | #1F1E1C (G900) |
| surface | #ECEBE8 (G100) | #3B3A38 (G800) |
| panel | #F8F7F4 (G50) | #1F1E1C (G900) |
| text | #1F1E1C (G900) | #F8F7F4 (G50) |
| muted | #6D6C69 (G600) | #A3A19F (G400) |
| hairline | #D9D7D4 (G200) | #535250 (G700) |
| accent | #3A4FD1 (I600) | #7E9AFF (I400) |
| accent-soft | #F4F7FF (I50) | #10175F (I900) |

Contrast (computed): text/bg 15.55:1 light, 15.55:1 dark. muted/bg 4.90:1 light,
6.47:1 dark. accent/bg 6.09:1 light, 6.31:1 dark. accent-soft + text 15.54:1 light,
14.97:1 dark. Focus ring and selection are the only Indigo.

---

## B · "Marked" — Graphite surfaces, Indigo as the active/CTA language

Distinct because Indigo is part of the resting chrome and calls-to-action: active tab
underline, primary button fill, and the selected row's left edge/background. Still no
large blue field — the Indigo areas are a 2px underline, a compact button, and a thin
selected-row band.

| token | light | dark |
|---|---|---|
| bg | #F8F7F4 (G50) | #1F1E1C (G900) |
| surface | #ECEBE8 (G100) | #3B3A38 (G800) |
| panel | #F8F7F4 (G50) | #1F1E1C (G900) |
| text | #1F1E1C (G900) | #F8F7F4 (G50) |
| muted | #6D6C69 (G600) | #A3A19F (G400) |
| hairline | #BFBDBB (G300) | #6D6C69 (G600) |
| accent | #3A4FD1 (I600) | #7E9AFF (I400) |
| accent-soft | #E4EBFE (I100) | #202E84 (I800) |

Contrast (computed): text/bg 15.55:1 light, 15.55:1 dark. muted/bg 4.90:1 light,
6.47:1 dark. accent/bg 6.09:1 light (5.47:1 on surface), 6.31:1 dark. Primary button:
accent + text — 6.09:1 light (G50 on I600), 6.31:1 dark (G900 on I400). Selected row:
accent-soft + text — 13.97:1 light (G900 on I100), 10.98:1 dark (G50 on I800).

---

## C · "Warm editorial" — warm Graphite, larger type, Indigo reserved for data emphasis

Distinct because the hierarchy is typographic (larger display/body contrast, warmer
page tint) and Indigo appears only inside data: a delta, a sparkline stroke, a single
metric. No Indigo in chrome, buttons, or selection chrome.

| token | light | dark |
|---|---|---|
| bg | #ECEBE8 (G100) | #3B3A38 (G800) |
| surface | #F8F7F4 (G50) | #1F1E1C (G900) |
| panel | #F8F7F4 (G50) | #1F1E1C (G900) |
| text | #1F1E1C (G900) | #F8F7F4 (G50) |
| muted | #535250 (G700) | #BFBDBB (G300) |
| hairline | #D9D7D4 (G200) | #535250 (G700) |
| accent | #3A4FD1 (I600) | #A5BBFF (I300) |
| accent-soft | #F4F7FF (I50) | #10175F (I900) |

Contrast (computed): text/bg 13.97:1 light, 10.61:1 dark. muted/bg 6.55:1 light,
6.07:1 dark. accent/bg 5.47:1 light (on G100), 6.03:1 dark (on G800). Delta/sparkline
metric: accent on panel — 6.09:1 light (G50), 8.85:1 dark (G900).

---

## Where Indigo appears (summary)

- A "Quiet": focus ring + text selection only (accent), selection fill (accent-soft).
- B "Marked": active tab underline + primary button + selected row edge/fill.
- C "Warm editorial": one data delta + a sparkline stroke + a single metric highlight.
