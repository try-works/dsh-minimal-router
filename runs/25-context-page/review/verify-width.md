# Verifier — width/geometry verification (Run 25-context-page)

- **Verifier:** coord-25/verifier (independent re-derivation from code + test runs; prior reports not trusted)
- **Date:** 2026-12-02
- **Scope:** exactly one file written: `runs/25-context-page/review/verify-width.md`. No other file created, edited, or deleted. No git commit.

## Claim under verification

> "The Context/Roles tabs are the same geometry as every other tab" — the settings
> pages (Context, Roles) hosted in the DSH shell carry PageFrame geometry:
> `width:100%`, `max-width:1180px`, `margin:0 auto`, padding 32px (20px under 760px),
> and the old 620px left-aligned column cap is gone.

## 1. Code comparison (re-read fresh)

Sources: `packages/plugin/client/RouterPage.ts` (ShellCss, lines 191–246; host
mount, lines 526–545) and `packages/ui/src/PageFrame.ts` (PageFrameCss, lines 14–71).
The Context/Roles branch mounts SettingsPage into
`div.router-settings-host` (RouterPage.ts:536–539), and the shell CSS carries the
frame gutters on that host (RouterPage.ts:230–235).

| Property | `.router-settings-host` (RouterPage.ts:233–235) | `.page-frame` (PageFrame.ts:19–25, 66) | Match |
|---|---|---|---|
| width | `width: 100%` | `width: 100%` | ✅ |
| max-width | `max-width: 1180px` | `max-width: 1180px` | ✅ |
| margin | `margin: 0 auto` | `margin: 0 auto` | ✅ |
| padding (≥761px) | `padding: 32px` | `padding: 32px` | ✅ |
| padding (@media max-width: 760px) | `padding: 20px` (RouterPage.ts:235) | `padding: 20px` (PageFrame.ts:66) | ✅ |
| box-sizing | `box-sizing: border-box` | `box-sizing: border-box` | ✅ |

Frame-only extras (`display:flex`, `gap`, `min-height`, `background`, footer) are
frame furniture, not page-column geometry; the claim covers the column box and all
six geometry values match. The `.page-frame` media rule also sets `gap: 20px`; the
host is not a flex container, so gap is not applicable and no mismatch results.

### 620px cap check

- `packages/ui/src/SettingsPages.ts`: grep for `620` and `max-width` → **zero hits**.
  The SettingsPage root is `div.router-settings` with
  `{ width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column" }`
  — no column cap. ✅
- Remaining `620` matches in the repo are **out of the claim's scope** and correct to keep:
  - `packages/plugin/client/index.ts:181` — `maxWidth: "620px"` on the DSH **Settings section**
    ("Router defaults" dialog; the Settings section is Connection-only per spec), not a main-page tab.
  - `packages/ui/src/EvidencePages.ts:45,188` — `.router-empty` / `.router-state` inner
    text-measure caps inside the frame (shared by every tab's loading/empty states), not the page column.

## 2. Guard test (exact command + full output)

```
export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
node --experimental-strip-types --test packages/plugin/client/shell-gutter.test.ts
```

```
✔ settings tabs mount into a host that carries the frame geometry (0.419583ms)
✔ the settings page keeps no dialog-width column (0.065959ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 66.548542
```

Exit code 0. The guard asserts the mount uses `.router-settings-host`, the host rule
carries max-width 1180px / margin 0 auto / padding 32px, the <760 rule carries
padding 20px, and SettingsPages.ts contains no `maxWidth: "620px"`.

## 3. Full suite (exact command + totals)

```
export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)
```

```
ℹ tests 649
ℹ suites 0
ℹ pass 647
ℹ fail 0
ℹ cancelled 0
ℹ skipped 2
ℹ todo 0
ℹ duration_ms 1512.513916
```

Exit code 0; zero `✖` / `not ok` lines. (Totals are 649/647/0/2 — four more tests than
the 645/643/0/2 noted earlier in the run; the extra tests pass and none fail.)

## 4. report.json cross-check (docs/assets/runs/25-context-page/verify-ui/report.json)

Harness measurement code read at `scripts/verify-ui.mjs:401–414` (geometry) and
`567–583` (wide) to confirm what each number measures.

**settings.geometry (1440 viewport):**
- `host = { maxWidth: "1180px", paddingLeft: "32px", boxSizing: "border-box", width: 1160 }`.
  Content wrapper right of the ~280px sidebar = 1440 − 280 = **1160px**; with
  `width:100%` under the 1180 cap the rendered width **must be 1160** → matches the
  other tabs' frames in the same wrapper. ✅
- `sameMax: true`, `samePadding: true` — computed max-width and padding equal between
  `.router-settings-host` and `.page-frame`. ✅
- `frame.width: 0` is a measurement artifact, **not** a mismatch: the probe picks
  `document.querySelector('.page-frame')`, whose first DOM hit belongs to an inactive
  tab wrapper that the shell hides (`wrapper.hidden = true; style.display = "none"`,
  RouterPage.ts:520–521); `getBoundingClientRect()` on a display:none element reports
  width 0 while `getComputedStyle` still yields the specified `1180px`/`32px`, so the
  parity assertions (sameMax/samePadding) remain valid.

**settings.wide (1728 viewport):** wrapper 1448 = 1728 − 280 ✅; width capped at
1180 = min(1180, 1448) ✅; margins (1448 − 1180)/2 = 134 per side; recorded
`left: 414` is the **absolute** left edge = 280 (sidebar) + 134 = 414 ✅; `right: 134` ✅;
`centred: true` since |(414 − 280) − 134| = 0 ≤ 1 ✅.

**failures: `[]`** — empty ✅. Supporting fields: `handshake.result: "match"` (all three
build ids 8d409e88…b7699b), `consoleErrors: []`, `layout.status: "pass"` (100 probes,
1440→390 sweep), `mobile.overflows: false`.

## 5. Verdict

**PASS.** Every geometry value in `.router-settings-host` equals `.page-frame`
(width 100%, max-width 1180px, margin 0 auto, padding 32px / 20px under 760,
box-sizing border-box); the 620px Settings-dialog cap is gone from SettingsPage
(remaining 620px hits are the DSH Settings dialog and shared inner text-measure
caps, both out of the claim's scope); guard test 2/2 green; full suite 649 tests /
647 pass / 0 fail / 2 skipped; report.json geometry and wide numbers reconcile
exactly with what the code must produce (1160 at 1440; 1180 centred with 134px
margins and left edge 414 at 1728) and `failures` is empty. No mismatch found.
