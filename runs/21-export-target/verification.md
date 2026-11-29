# Run 21 verification — T-026 (21-export-target)

Independent verifier: `ver21` (not the author, not the lead).
Verdict: **PASS** — the Activity export link renders **24px** at 1440 and 390
with `box-sizing: border-box` (reproducing the pre-fix content-box model gives
**34px** on the same node), the sibling chips still measure 24, the single
grouped focus ring applies to the link, both committed captures show a control
consistent with the chips, and every gate is green.

This file is the S6 evidence. The record is still mid-flight (S6/S7 pending,
R-21-01 `partial`, no review), so the lead must record this verification and
finish the review; nothing here approves the run.

## Commit and working tree

- Commit under test: `96b7c5c57cf99ddb58ff02f750ef91bd03827af4`
  ("fix(run21): export link renders 24px via border-box, not 34px").
- Working tree at verification: `36ff4796fe1277ffa0bccd89a5d2d2b877a66d5c`
  (HEAD, **9 commits ahead**; tree clean except untracked `.scratch/`).
- The code under test is untouched between the two: `git diff --name-only
  96b7c5c..HEAD` does **not** include `packages/ui/src/EvidencePages.ts` (the
  one-line fix is identical), and the grouped focus rule in
  `packages/plugin/client/RouterPage.ts:165-179` is unchanged (the later diff
  starts at ~line 213). The bundle committed *in* `96b7c5c` already carries
  `.router-export { box-sizing: border-box; min-height: 24px; ... }`, so the
  shipped artifact contains the fix.
- I ran the instance on the working tree, not a detached checkout of
  `96b7c5c`; given the two facts above the measured rendering is the
  commit's implementation. This is the one strict-scope caveat (see
  Limitations).

## Environment (mine, not the author's)

| item | value |
| --- | --- |
| repo | `/Users/erik/DEV/dsh-local-router` @ `36ff479` (commit under test `96b7c5c`) |
| node | `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0 |
| DSH instance | **port 52287**, profile `router-test`, `DSH_ROUTER_DATA_DIR=/tmp/r21v` (removed first), `OMLX_API_KEY/OMLX_BASE_URL/DSH_ROUTER_OMLX_API_KEY/DSH_ROUTER_OMLX_URL` unset with `env -u` |
| token | printed by the CLI: `http://127.0.0.1:52287/?token=E36s…2K0` |
| browser | headless Chrome **158.0.8127.89**, CDP **9361**, fresh profile `/tmp/r21v-chrome` |
| activity data | 7 rows seeded into `/tmp/r21v/ledger/ledger.jsonl` (`r21v-0`…`r21v-6`, gates scope/residency/headroom/floor/fallback, mixed local/remote, one deferred) via the documented startup load; no code change. The page then shows "7 rows", 5 visible rows, page 1 of 2. The committed captures show the author's 6-row seed: the row content and count differ, the layout does not |
| viewports | 1440×900 and 390×844, `Emulation.setDeviceMetricsOverride` set **before** navigation; the 390 page was loaded fresh at 390 and the shell is `x:0, width:390` with the sidebar off-canvas (`x:-280`) |
| full-page captures (mine) | `docs/assets/runs/21-export-target/verification/live-1440.png`, `live-390.png` |

## Measurements — live DOM, my instance

`getBoundingClientRect()` / `getComputedStyle()` on `a.router-export` and on
the three `.router-filters .router-chip` in the same row.

| viewport | export rect (h) | box-sizing | computed min-height / height | padding / border | chips in the row (h) | same node forced to content-box |
| --- | --- | --- | --- | --- | --- | --- |
| **1440** | top 88, bottom 112, **height 24**, width 39.171875 | **border-box** | 24px / 24px | 4px 10px / 1px | **24** (Last 24 h 76.9, All decisions 101.3, All gates 76.9; all top 88, bottom 112) | **34** (top 88, bottom 122) |
| **390** | top 187, bottom 211, **height 24**, width 39.171875 | **border-box** | 24px / 24px | 4px 10px / 1px | **24** (top 157, bottom 181) | **34** (top 187, bottom 221) |

The "content-box" column is the pre-fix model reproduced on the *same live node*
by setting `a.style.boxSizing = 'content-box'`, forcing reflow, measuring and
restoring (no source edit): 24 content + 8 padding + 2 border = **34**. That is
the number the fix removes.

Other live numbers:

| check | 1440 | 390 |
| --- | --- | --- |
| `document.scrollWidth / innerWidth` | 1440 / 1440 | **390 / 390** (no horizontal overflow) |
| filter block (`.router-filters`) | 24 tall, x 312→1408 | 54 tall (two rows), x 20→370 |
| export meta row (`.router-filter-meta`) | 24 tall, x 1324.5→1408 (right-aligned) | 24 tall, x 20→370 (own row, right-aligned by the ≤760px rule) |
| text line box: chip vs export | identical — top 94, bottom 105, centre 99.5 (both boxes 88→112) | — (the link is on the meta row at 390) |
| export text style | 9.5px/12px mono, muted `rgb(119,119,119)`, underline; border `rgb(223,223,221)`; radius 4px | same |
| chip text style | 9.5px/12px mono, `rgb(51,51,51)`; border `rgb(227,227,225)`; radius 4px | same |

**Sibling check: no regression.** All three `.router-chip` controls measure
24px at both widths with `box-sizing: border-box`, `min-height: 24px`,
padding 4px 10px and a 1px border — unchanged by the one-property fix.

## Focus ring — real Tab presses

Starting from the focused Activity tab (programmatic `focus()` on the
`[role=tab]` then real CDP `Input.dispatchKeyEvent` Tab presses):

| viewport | Tab order to the link | active element | computed outline | offset | `:focus-visible` |
| --- | --- | --- | --- | --- | --- |
| 1440 | Activity tab → Refresh → gear → Last 24 h → All decisions → All gates → **a.router-export "csv"** | `a.router-export` | **solid 2px rgb(17, 17, 17)** | **2px** | true |
| 390 | Activity tab → Refresh → gear → Last 24 h → All decisions → All gates → **a.router-export "csv"** | `a.router-export` | **solid 2px rgb(17, 17, 17)** | **2px** | true |

The ring is the single grouped rule, not a page-local one: exactly one
`outline` declaration pair exists in the shipped page code,
`RouterPage.ts:177-178`, and it lists
`[data-router-shell] .router-export:focus-visible` among its grouped
selectors. `EvidencePages.ts` has no outline rule (only the comment
pointing at the shell rule). The three chips before the link show the same
ring, so no second focus language appears in the row.

## What the committed captures show (viewed with image input)

I opened both files at 1:1 and as 3×/4× zooms of the filter row
(`verification/filters-committed-1440-zoom.png`,
`filters-committed-390-zoom.png`), and pixel-scanned the bands.

**`export-after-1440.png`** (1440×900, 118,280 B): DSH shell with the sidebar,
five tabs, Activity active, 6 rows, detail panel on the right. In the filter row
(`y 88–111`) the three chips and, right-aligned after "6 rows", the **csv**
link. I see the link as a peer of the chips: same 24px outer height, top and
bottom edges exactly on the chips' edges, same 4px radius, 1px border, same
9.5px mono type, text centred on the same line (line boxes identical). The link
is deliberately quieter — white fill, muted grey text, underline, border
`#DFDFDD` vs the chip's `#E3E3E1` — but it is not taller, not misaligned and
not clipped; its right edge (1408) matches the footer's right edge. Nothing
looks off.

**`export-after-390.png`** (390×844, 38,468 B): mobile shell (sidebar collapsed
to the hamburger), Activity active, filters wrapped — chips on the first line
(`y 157–180`), then "6 rows" and the **csv** link right-aligned on their own
line (`y 187–210`). The link is 24px tall with the same border, radius and
type; its right edge is the content edge (20px page padding). The KPI grid is
two columns, rows stack, the detail panel is hidden at this width — all normal
responsive behaviour. Nothing is clipped, overlapping or misaligned around the
link. The only difference from 1440 is that the link is not physically *beside*
the chips at 390: the ≤760px `.router-filter-meta { width:100%;
justify-content:flex-end }` rule moves the count and the link to their own
right-aligned line. That is the designed wrap, not a sizing defect.

Pixel scan of the committed captures (independent of the DOM):

| capture | chips band | export band |
| --- | --- | --- |
| 1440 | rows 88–111 = **24px** | rows 88–111 = **24px** |
| 390 | rows 157–180 = **24px** | rows 187–210 = **24px** |

These match the live numbers one-to-one (live rect bottoms are exclusive:
88→112, 187→211). Frozen SHA-256 (full):

| file | sha256 |
| --- | --- |
| committed `export-after-1440.png` | `4d8ff85b9f372a1d6e1300691e46cbc68b0d8e988e1ba63b4a6717c99133623d` |
| committed `export-after-390.png` | `68d255809b031546349a216b3c2370e24896867da560fc48d1d3cbe5bc99fac5` |
| my `live-1440.png` | `8de36b0bec95c24050c70d4989d59e0396cbb3d4841a83d75cce32000b1cbe7e` |
| my `live-390.png` | `9dae08d1443b4d99687b510e5afd866be8c5ec2c3ee17b48da4bcd26526c49af` |

## Gates (all run by me in this checkout)

| gate | command | result |
| --- | --- | --- |
| tsc source | `node node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0 |
| tsc test | `node node_modules/typescript/bin/tsc -p tsconfig.test.json` | exit 0 |
| client build | `node scripts/build-client.mjs` | exit 0; `wrote …/packages/plugin/client/index.js 2315108 chars, 68047 lines`; `git status` afterwards only `?? .scratch/` → the committed bundle is current/reproducible |
| full suite | `node --experimental-strip-types --test` + the files in `package.json` `scripts.test` | `tests 308 / pass 308 / fail 0` (duration 3044.7 ms) |
| run state | `node scripts/run-state.mjs runs/21-export-target/run.json` | `valid`; S1–S5 done, S6/S7 pending |

The new Scene test is present and passes in the suite:
"scene: activity export link carries the class and attributes the CSV rule
relies on" — 12/12 in `EvidencePages.scene.test.ts`, matching the run's
E-21-03 claim.

## Discrepancies and record notes

1. **The run record is mid-flight, not wrong.** `run.json` still has
   R-21-01 `status: "partial"`, S6/S7 `pending`, empty
   `reviews`/`reviewRegister`, and `paperSync.status: "pending"` (0 nodes).
   That state is accurate before this file; it is now stale. The lead must
   record this verification, move R-21-01 to covered only after review, and
   keep the run in Review until an independent reviewer and Erik approve.
   There is no `paper-map.json`/`paper-snapshot.json` in the run directory,
   so `scripts/paper-sync.mjs check` cannot mirror this run yet (it was not in
   the gate list; paper sync is still pending by the run's own record).
2. **Scene coverage is selector-level by design.** The new Scene test pins the
   class, href and download of the link; it cannot assert the rendered box
   because the Scene layer has no computed-size API. `run.json` says so, and
   the acceptance clause "otherwise recorded as a measurement" is satisfied by
   this file — but the 24px value lives only here, not in a falsifiable test of
   layout.
3. **Cosmetic differences that are not defects.** The link uses the quieter
   `CARD` border (`rgb(223,223,221)`) vs the chip's hairline
   (`rgb(227,227,225)`, a 4/255 per-channel difference), muted text and an
   underline. Geometry, radius, padding and baseline are identical. At 390 the
   link wraps onto the meta line (see above).
4. **The 390 wrap changes "beside" to "below".** R-21-01 asks for the height at
   390, which holds; if anyone expects the link to sit beside the chips at 390,
   the page does not do that by design. Not a failure, worth knowing.

## Limitations

- The instance ran the working tree (`36ff479`), not a detached `96b7c5c`
  checkout. The files under test are provably identical (see Commit and working
  tree); the difference is the 9 later commits' bundle, which touches Runs 20/23
  but not `EvidencePages.ts` or the focus rule.
- Ledger rows were seeded into a throwaway data dir via the documented startup
  load; no live routing request was produced.
- 390 used CDP device-metric emulation on a fresh navigation (before any
  interaction), with the shell at 390 and the sidebar off-canvas. On my first
  390 attempt the sidebar drawer was open and Tab stayed trapped inside it; I
  discarded that pass and the numbers/trace above come from the redone
  closed-drawer pass.
- DSH chrome **outside** `[data-router-shell]` still shows the vendor blue
  focus ring (seen during the discarded 390 pass). It is out of R-21-01's scope
  and unchanged by this run.

## Verdict

**PASS** for R-21-01 as measurable acceptance: the export link is 24px at 1440
and 390 (not 34), border-box, the sibling chips are still 24, the single grouped
focus ring applies, and the committed captures are visually consistent with the
chips at both widths. Gates are green (tsc ×2, bundle build reproducible, suite
308/308, run state valid). The run stays in Review: the lead still has to record
S6 (this file), update R-21-01/S6/S7, mirror the Paper nodes, and obtain the
independent review and Erik's approval.
