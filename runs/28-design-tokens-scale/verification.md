# Run 28 — design-tokens-scale · independent verification (S6, round 2)

Verifier: **ver28** (not the author, not the lead). Round 1 verified **961c134**
and filed five findings; round 2 re-checks the repair commit **276f62a**
(tree HEAD da191ab is docs-only). Verdict: **verified — all five round-1
findings are closed**, with the residual observations in §9.

| Acceptance item | Round 2 |
|---|---|
| One computed-style table across the five tabs showing only scale values | **pass** — the table is re-taken at 1440 and 390; union font-size still 13 values in the closed set; radii 4/6/8/50% in the tab table (+10px popovers); **no 15px line-height remains**; no forbidden border; tracking identical to round 1 |
| Captures at 1440 and 390 | **pass** — 10 tab captures + the **DSH Settings → Router section at 1440 and 390** + settings popover + editor + empty + forced-disabled captures |
| verify-ui report attached | **pass** — verifier round-2 `scripts/verify-ui.mjs` on its own fresh instance (port 52350, CDP 9414): **PASS**, ledgerRows 5, failures/consoleErrors/buildChecks empty, served committed bundle at offset 1723240 |

## 1. Round-1 findings → round-2 closure

| Finding | Round 1 defect | Round 2 evidence |
|---|---|---|
| **F-28-02** (medium) Settings section not tokenised | `packages/plugin/client/index.ts` had 13 raw font sizes (incl. 15px), 5 raw radii and 3 raw line-heights; 15/22 "Router defaults" | Guard reads **five sources** (tokens.test.ts); live Settings → Router: **Router defaults 14/20/600**, labels 13/18, meta 12/16, inputs/Save/Reset 13px with **6px** radii; no 15px, no 11px. New `--radius-pill: 999px` is DEC-28-08 (shape, source/bundle only — see limits) |
| **F-28-03** (low) popover radius inert | `ui-popover-content` received `className` → `classname` attribute, so `.router-shell-settings` never matched; panel computed 0px | RouterPage passes `class: "router-shell-settings"`; live panel has `class="router-shell-settings"` (and `classNameProp` matches) and computes **border-radius 10px** (`--radius-popover`), border `rgb(223,223,221)` (`--stroke`); capture `settings-popover-1440.png` |
| **F-28-04** (low) line-height inheritance + dead 17px rule | LIVE/floor labels inherited 15px; `.router-statement` 17px media rule was dead | LIVE, 30 TPS FLOOR, above-* and at-* labels compute **10/13**; the media rule was deleted; the sentence computes **19/24 at 1440 and at 390** |
| **F-28-05** (low) bundle guard missing | `bundle-literal.test.mjs` only checked rail width | New test asserts 8 token definitions and 9 router-only forbidden literals; baseline **pass 2/2**, removing `--disabled: #D6D6D3` in a disposable worktree makes it **fail 1/1, exit 1**, restore passes; vendor CSS (`font-size: 10px` in the same bundle) does not trip it |
| **F-28-06** (low) tracking inventory | DEC-28-07 named three declarations | DEC-28-07 now enumerates **four** (0.04em, 0.06em, canonical -0.012em, editor 0.08em); round-1 and round-2 computed tracking unions are **byte-identical** |

## 2. Environment and commands

| Fact | Value |
|---|---|
| Instance | fresh `dsh --profile router-test --no-open --port 52346` |
| Data dir | `DSH_ROUTER_DATA_DIR=/tmp/r28v` (rm -rf'd), `OMLX_*` unset; 6 seeded ledger rows (host schema) |
| DevTools | 4774 with `--dispatch` (pre-existing) |
| Browser | headless Chrome CDP 9412, fresh profile; `localStorage.routerDevtools="1"` then reload |
| Settings | DSH Settings opened live from the account menu → Settings → Router |
| verify-ui | own fresh instance, port 52350 / CDP 9414 |
| verified code | **276f62a** (`fix(run28): settings section tokens, popover radius, line-heights, bundle guard`) |

```bash
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
rm -rf /tmp/r28v && $NODE docs/assets/runs/28-design-tokens-scale/verify/boot.mjs --port 52346 --cdp 9412
$NODE docs/assets/runs/28-design-tokens-scale/verify/measure.mjs
$NODE docs/assets/runs/28-design-tokens-scale/verify/settings-live.mjs
$NODE docs/assets/runs/28-design-tokens-scale/verify/round2-probe.mjs
$NODE docs/assets/runs/28-design-tokens-scale/verify/devtools.mjs
$NODE docs/assets/runs/28-design-tokens-scale/verify/bundle-check.mjs
$NODE scripts/verify-ui.mjs --run runs/28-design-tokens-scale/run.json --port 52350 --cdp 9414

$NODE node_modules/typescript/bin/tsc -p tsconfig.json                    # 0
$NODE node_modules/typescript/bin/tsc -p tsconfig.test.json               # 0
$NODE scripts/build-client.mjs                                            # byte-identical
PATH=<runtime>/node/bin:$PATH $NODE <runtime>/pnpm/bin/pnpm.mjs test      # 359/359
$NODE scripts/run-state.mjs runs/28-design-tokens-scale/run.json          # valid
$NODE scripts/paper-sync.mjs check runs/28-design-tokens-scale/run.json   # 8 nodes
```

## 3. The five-tab computed-style table (round 2, steady state)

Every visible element inside `[data-router-shell]` was walked at each viewport;
each tab is mounted once before the table. Sets are raw computed values
(radii exclude 0px = no radius).

### 1440 × 900

| Tab | font-size | line-height | weight | letter-spacing | radius |
|---|---|---|---|---|---|
| Overview | 9, 10, 10.5, 12, 13, 14, 19 | 9, 13, 14, 16, 18, 20, 24 | 400, 500 | 0, 0.52px (0.04em), -0.228px (-0.012em) | 4, 6, 50% |
| Models | 9, 10, 10.5, 12, 12.5, 13, 14, 17, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.42px (0.04em) | 6, 50% |
| Routing | 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 20, 22 | 12, 13, 14, 16, 18, 20, 24, 25 | 400, 500 | 0, 0.38px (0.04em) | 6, 8, 50% |
| Activity | 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.38px, 0.54px, 0.57px (0.06em) | 4, 6, 50% |
| Engine | 9, 9.5, 10, 12, 13, 14, 20 | 12, 13, 16, 18, 20, 24 | 400, 500 | 0 | 6, 8, 50% |

### 390 × 844

| Tab | font-size | line-height | weight | letter-spacing | radius |
|---|---|---|---|---|---|
| Overview | 9, 10, 10.5, 12, 13, 14, 19 | 9, 13, 14, 16, 18, 20, 24 | 400, 500 | 0, 0.52px (0.04em), -0.228px (-0.012em) | 4, 6, 50% |
| Models | 9, 9.5, 10, 10.5, 12, 12.5, 13, 17, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0 (role column hidden ≤760) | 6, 50% |
| Routing | 9, 9.5, 10, 12, 13, 18, 20, 22 | 12, 13, 16, 18, 20, 22, 24, 25 | 400, 500 | 0, 0.38px (0.04em) | 6, 8, 50% |
| Activity | 9, 9.5, 10, 10.5, 12, 12.5, 13, 18 | 12, 13, 14, 16, 18, 20, 22 | 400, 500 | 0, 0.38px, 0.54px, 0.57px | 4, 6, 50% |
| Engine | 9, 9.5, 10, 12, 13, 20 | 12, 13, 16, 18, 20, 24 | 400, 500 | 0 | 6, 8, 50% |

### Union and assertions

- **font-size:** 9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20, 22 — every
  value in the closed set `{9, 9.5, 10, 10.5, 12, 12.5, 13, 14, 17, 18, 19, 20,
  22, 30}`; **no 8 / 8.5 / 11 / 11.5 / 15**. Every value maps to one named token.
- **font-weight:** 400, 500 in the five tabs; 600 only on the empty-title
  (14/20/600, empty instance, both widths).
- **line-height:** 9, 12, 13, 14, 16, 18, 20, 22, 24, 25 — **no 15px remains**
  (F-28-04 closed); 9 is the documented unitless chevron `lineHeight: "1"`.
- **border-radius:** 4, 6, 8, 50% in the tab table; 10px on the shell settings
  popover and the Overview editor popover; 12px (`--radius-modal`) declared but
  no frame/modal surface; no 5px. 999px is the DEC-28-08 pill (source/bundle).
- **border-color:** `rgb(17,17,17)`, `rgb(180,35,24)`, `rgb(223,223,221)`,
  `rgb(234,234,234)`, `rgb(240,240,240)` (#F0F0F0), `rgba(0,0,0,0)`.
  **No `rgb(227,227,225)` (#E3E3E1) and no `rgb(240,240,238)` (#F0F0EE).**
- **letter-spacing:** 0, 0.38/0.42/0.52px (0.04em), 0.54/0.57px (0.06em),
  -0.228px (canonical sentence -0.012em). **Round-1 and round-2 unions are
  byte-identical** — the repair changed no tracking.

## 4. The P3 elements (re-measured)

| Element | Round 2 | Expected | Note |
|---|---|---|---|
| scope chip | 13/18, radius 4, 26px high, no clip | small 13/18 | unchanged |
| tab labels | 13/18 (all five), weight 500 active | small 13/18 | unchanged |
| close glyph | 14/20, 24×24 | body 14/20 | unchanged |
| gear glyph | 14/20 @1440, 12/20 @390 | body 14/20 | 390 font-size is the shell-action media rule |
| gate-source | 12/16 | meta 12/16 | unchanged |
| empty-title | 14/20/600 | body 14/20 | unchanged (DEC-28-06) |
| **LIVE / 30 TPS FLOOR / above-* / at-*** | **10/13 at 1440 and 390** | mono-meta 10/13 | F-28-04: was 10/15 inherited |
| **.router-statement** | **19/24 at 1440 and at 390** | sentence 19/24 | F-28-04: dead 17px rule deleted |

## 5. DSH Settings → Router (new scope, live)

Opened from the account menu → Settings → Router on the same fresh instance.

| Item | 1440 | 390 |
|---|---|---|
| section width | 564px | 358px |
| "Router defaults" | **14px / 20px / 600** | **14px / 20px / 600** |
| labels | 13px / 18px | 13px / 18px |
| meta lines | 12px | 12px |
| input / Save | 13px, radius **6px** | 13px, radius **6px** |
| distinct font sizes | 12, 13, 14 | 12, 13, 14 |
| distinct radii | 6px (inputs/buttons) | 6px |

"Router defaults" is 14px, not 15 — the DEC-28-06 collapse now reaches the
settings surface. The section's only residual non-token value is the host-token
fallback `var(--dsw-radius-md, 8px)` (see §9).

## 6. Settings popover (F-28-03)

After a real gear click at 1440:

```
<ui-popover-content class="router-shell-settings" ...>   classNameProp = "router-shell-settings"
border-radius: 10px        (var(--radius-popover))
border-top-color: rgb(223, 223, 221)  (var(--stroke))
width 300 x height 142     (scroll 298/298 wide, 140/140 high)
```

Capture: `settings-popover-1440.png`. The panel is now inside the shell and
matches the six-role radius set.

## 7. Bundle guard (F-28-05)

Built bundle: 2,320,637 chars, sha256
`e137ed607ff919a3b725bbbdcf04e310db110b09bde6bd09c746b61d86dcf7ec` — the
committed file is byte-identical to a fresh `scripts/build-client.mjs`.

- 23/23 token definitions present, including `--radius-pill: 999px`; every
  token is referenced by the sources.
- 0 raw size/radius literals inside the 225 `.router-*` rule bodies; no
  forbidden router literal (`#E3E3E1`, `#F0F0EE`, `--hairline`,
  `--radius-button`, `--radius-large`, `font:12px/18px`,
  `borderRadius: "5px"`, `borderRadius: "999px"`).
- The 15 raw `font-size` and 21 raw `border-radius` occurrences are vendor CSS
  (`.pause-notes`, `.corner-option`, `.row`, `.tab .pill`, ...), attributed in
  `bundle-check.json`. The new guard forbids router-only strings, so vendor CSS
  cannot trip it.
- Mutation: in a disposable git worktree at 276f62a, removing
  `--disabled: #D6D6D3` from the bundle makes the guard **fail 1/1 with exit 1**;
  restoring the file passes 2/2. The worktree was removed; the tree was not
  edited.

## 8. DevTools and gates

| Step | Round 2 |
|---|---|
| session | **mx28mxen-k1** (Overview, browser, 2 instances) |
| get_state | at=3, editor=null |
| dispatch | `OpenEditor floorTps=50` → applied 1/1, `Updated seq 4` |
| wait | since 3 → settled true, last 10 |
| diff_state | seq 4 from 3: `editor null → {key:"floorTps", draft:"50"}` |
| cross-check | editor popover radius 10px, close glyph 14/20; capture `overview-editor-1440.png` |

| Gate | Round 2 |
|---|---|
| `tsc -p tsconfig.json` / `tsconfig.test.json` | **0 / 0** |
| `scripts/build-client.mjs` | **byte-identical** (2,320,637 chars, sha256 `e137ed60…`) |
| `pnpm test` | **359/359 pass, 0 fail** |
| `scripts/run-state.mjs` | **valid** |
| `scripts/paper-sync.mjs check` | **paper matches run.json (8 nodes)** |
| `scripts/verify-ui.mjs` | **PASS** (port 52350, CDP 9414; ledgerRows 5; offset 1723240) |

## 9. Residual observations (not failures)

1. `var(--dsw-radius-md, 8px)` remains in `index.ts` (the DSH host card token
   with an 8px fallback). It is a host-token fallback, not a raw router literal;
   the guard does not and should not flag it.
2. Settings form controls (`<input>`, Save/Reset) compute `line-height: normal`;
   their labels use `--type-small-line` 18px. The section title and meta lines
   use tokens.
3. `--radius-pill: 999px` (DEC-28-08) is the composer AutoRouting switch track,
   not rendered on the five tabs or the Settings section, so it is verified in
   source/bundle and by the guard, not live.
4. `--radius-modal` 12px still has no surface to measure.
5. The first-mount Overview quirk is unchanged (`report-firstmount.json`): before
   any evidence page mounts, the Overview floor chip has no `.router-chip`
   tracking; it becomes 0.04em afterwards. Both are allowed values; pre-existing.

## 10. Captures and records

- `verify/report.json` (round-2 table), `verify/report-round1.json`,
  `verify/report-firstmount.json`
- `verify/{overview,models,routing,activity,engine}-{1440,390}.png`
- `verify/settings-1440.png`, `verify/settings-390.png`,
  `verify/settings-popover-1440.png`
- `verify/overview-editor-1440.png`, `verify/engine-disabled-chip-1440.png`
- `verify/empty-{routing,activity}-{1440,390}.png`
- `verify/settings-live.json`, `verify/round2-probe.json`, `verify/devtools.json`,
  `verify/bundle-check.json`, `verify/disabled-chip.json`,
  `verify/editor-probe.json`, `verify/empty-state.json`, `verify/probe*.json`,
  `verify/lead-verify-ui-round2.json` (the lead's preserved pre-verifier report)
- `verify-ui/report.json`, `verify-ui/build-identity.json`,
  `verify-ui/{routing,activity,engine}-{1440,390}.png`

Limits: the settings section is measured through the DSH Settings modal; the
pager/composer surfaces are not part of the five tabs. The empty-state instance
was not re-run in round 2 (unchanged code path; round-1 record kept).
