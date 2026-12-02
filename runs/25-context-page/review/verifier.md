# Run 25 — independent verification (re-verification after the mount fix)

- Verifier: `verifier` (independent subagent; not the author)
- Run: `25-context-page` (T-030), surface: the DSH web GUI (fresh instances, my own data dirs)
- Tree verified: HEAD `ff954aec493f15a96d66ca2687d4fc63a61390e8` plus the uncommitted repair set (sources, tests and the rebuilt bundle in the working tree); live host build id **b4d3eacfaaac559ee09c8123e9971d773650f92a6f099de9397bb92c006a3864** (verified through `/api/router/health` on my own instance)
- Date: 2026-12-02 (Asia/Shanghai), second pass
- Method: every command and capture below is mine; the author's evidence is not used as proof.

**VERDICT: FAIL** — the mount fix is real and the pages now work, but six of the seven requirements still have an unmet acceptance item. The blocking issues are no longer "unreachable": they are the **620 px column clipping inside the Settings dialog** (worse at 390), the **inert Edit subset / + add fallback** controls, the **missing no-telemetry state**, the **missing off-disables-rows state**, and the **Advisor copy** ("strong", "spawned on demand"). Details per requirement in section 8.

---

## 0. What changed since the first verification

The blocking mount bug is **fixed and confirmed live**: `settings.section` now registers `SettingsSection` (`packages/plugin/client/index.ts:534`), and the served bundle contains the page (the settings section renders Context/Roles). The route gate, strict body, 409/400 payloads, boot load, shared store/pruner budget, token gate, and `--danger: #B4261A` are in the working tree and verified below. Building the page inside the DSH Settings modal exposed a layout problem that a full-page design did not have (section 6).

## 1. EXACT path to DSH Settings → Router (what you need for `verify-ui.mjs`)

The account menu is the missing link. The settings entry does **not** exist in the DOM until that menu is open, which is why your /settings|preferences/ enumeration only finds the Router tabbar (`Router views`) and the gear popover (`Router settings`). My working sequence:

1. Open the Router page: click the sidebar item whose trimmed text is exactly `Router`.
2. Click the element `[aria-label="Account menu"]` — it is the bottom-left avatar/"More" button of the sidebar.
3. Wait ~1 s. The menu now contains `[role=menuitem]` whose text is exactly `Settings⌥⌘,` (the shortcut shown is **⌥⌘,** / Alt+Cmd+Comma). Click the first `[role=menuitem]` whose `textContent.trim().startsWith("Settings")`. An exact-text search for `Settings` fails because of the shortcut glyphs.
4. Wait ~2.5 s. The DSH Settings dialog is the `[role=dialog]` whose `innerText` includes `Built-in plugins`. (There is a second dialog with `aria-label="Router settings"` — that is the gear popover; do not scope to it.)
5. Inside that dialog, click the left-nav item whose trimmed text is exactly `Router` (a `<button>`; nav is General / Models / Built-in plugins / Agent presets / Router). Wait ~2.5 s. The section mounts Context (default tab).

Snippet you can drop into `scripts/verify-ui.mjs` (it replaces the `openers` loop):

```js
// 1. sidebar Router page
await ev("(()=>{const n=[...document.querySelectorAll('button,a,li')].find(x=>(x.textContent||'').trim()==='Router');if(!n)return 0;n.click();return 1})()")
await sleep(3000)
// 2. account menu (bottom-left)
await ev("(()=>{const m=document.querySelector('[aria-label=\"Account menu\"]');if(!m)return 0;m.click();return 1})()")
await sleep(1000)
// 3. the Settings menu item; text is "Settings⌥⌘," so match by prefix
await ev("(()=>{const hit=[...document.querySelectorAll('[role=menuitem]')].find(x=>(x.textContent||'').trim().startsWith('Settings'));if(!hit)return 0;hit.click();return 1})()")
await sleep(2500)
// 4+5. scope to the real Settings dialog (the one with "Built-in plugins"), click its Router nav
await ev("(()=>{const d=[...document.querySelectorAll('[role=dialog]')].find(x=>x.innerText.includes('Built-in plugins'));if(!d)return 0;const b=[...d.querySelectorAll('button')].find(x=>(x.textContent||'').trim()==='Router');if(!b)return 0;b.click();return 1})()")
await sleep(2500)
```

Why the current loop fails (all verified by reading the current diff):
- `clickExact("More")` hits the first sidebar "More" row (the collapsible panel header), not the account menu.
- `clickAria("Account menu")` does open the menu, but the loop then checks `dialogOpen()` before selecting Settings, sees false, and calls `clickAria("Close")` (no such button) — the menu stays open and the loop moves on; the `Settings` opener then fails on exact text.
- The post-open fallback that searches for a "Router" element "inside the dialog" matches the **gear popover** first, not the settings dialog.
- `overflow390` uses `document.body.scrollWidth`, which is 390 even when the 620 px column is clipped by the dialog — it cannot catch the mobile defect in section 6. Check the column's right edge against the dialog/viewport instead.

## 2. Repo gates (my run, repaired tree)

```
$ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
$ $NODE node_modules/typescript/bin/tsc -p tsconfig.json
exit=0
$ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json
exit=0

$ FILES=$(find packages scripts -type f -name '*.test.*' | sort)   # 51 files
$ $NODE --experimental-strip-types --test $FILES
ℹ tests 545
ℹ pass 543
ℹ fail 0
ℹ cancelled 0
ℹ skipped 2
tests exit=0
```

The 2 skips are the unrelated TensorFold catalogue checks (endpoint not reachable). Run-25 tests pass, including the new store/route suites and the settings scene tests:

```
✔ roles: defaults match the approved page (35 / 45 / 40 / 30 tps)
✔ settings store: roles missing l2 or l3 are refused, not skipped
✔ settings: invalid roles are rejected with the field
✔ tokens.ts carries the Run 25 row-error red
```

`packages/ui/src/SettingsPages.scene.test.ts` now exists (4 Scene tests: Context spec rows; toggle → dirty → Reset; Roles L1/L2 no switch plus Advisor; tools row). Gate result: **PASS**.

## 3. Host API contract — curl with the real session auth

The route is now gated by `authorize()` (`connection.requestRejection`). A Bearer token is **not** accepted; the app authenticates with the HttpOnly cookie set when the page bootstraps from `/?token=…`. I bootstrapped a cookie jar and replayed the contract:

```
$ curl -s -c jar -o /dev/null "http://127.0.0.1:52322/?token=<TOKEN>"   # 303, sets dsh-auth-…
$ curl -s -b jar http://127.0.0.1:52322/api/router/settings/pages
200  {"context":{…11 tools, trimAbove 20000, keepHead 10000, keepTail 4000, spill true…},
      "roles":{l1 deepseek-flash [deepseek-v4-pro, flash-next] 35, l2 flash-next [deepseek-flash] 45,
               l3 flash-next [] 40, advisor deepseek-v4-pro [] enabled:false parent:"l1" 30},
      "rev":1}
```

| # | Request | Status | Response |
|---|---|---|---|
| 1b | GET with **no cookie** | **401** | `unauthorized` (the gate works) |
| 2 | PUT `If-Match: 1`, `context.prune.spill=false` | 200 | same doc, **`rev:2`** |
| 3 | GET after write | 200 | `rev:2`, `spill:false` |
| 4 | PUT **stale** `If-Match: 1` | **409** | `{"ok":false,"conflict":true,"current":{…rev:2…},"error":{"field":"rev","message":"settings changed elsewhere"}}` |
| 5 | PUT `If-Match: 2`, head+tail > trim | **400** | `{"ok":false,"error":{"field":"context.prune.keepTail","message":"head + tail exceed trim above"}}` |
| 6 | PUT `If-Match: 2`, duplicate fallback | **400** | `{"ok":false,"error":{"field":"roles.l1.fallbacks.1","message":"already in this chain"}}` |
| 7 | PUT `If-Match: 2`, unknown top-level key | **400** | `{"ok":false,"error":{"field":"bogus","message":"unknown field"}}` |
| 8 | PUT with **no If-Match** | **400** | `{"ok":false,"error":{"field":"if-match","message":"If-Match must carry the rev the page loaded"}}` |
| 9 | PUT `If-Match: 2` with the page's own duplicate `expectedRev` in the body | 200 | `rev:3` (duplicate tolerated, header authoritative) |

API contract: **PASS**. `/api/router/health` on a fresh instance (port 52325) reports `buildId b4d3eacf…3864`, matching `packages/plugin/lib/build-id.js`.

## 4. Live UI — DSH Settings → Router

Using the path in section 1 on my own instance (port 52323), the section now mounts:

- Tabs: **Context** (active), **Roles**, **Connection**.
- Context rows (direct DOM children of `.router-settings`, in order): TOOL SUBSET FOR SUBAGENTS · restrict child tools · Edit subset · 11 of 26 · measured note · PRUNE TOOL RESULTS AT APPEND · prune at append · mode/trigger selects · trim above · keep head · keep tail · spill to disk · post-execute note · LAZY LOCAL SUMMARY · summarise locally · model · reserve · per result · identifiers · note · footer. **No header band**; page starts on the first eyebrow.
- Initial values read from the host document: trim 20000 / head 10000 / tail 4000; reserve 4096; per result 1; mode `reference`; trigger `auto`; summary model `agent`; identifiers `index`; 4 switches all `aria-pressed="true"`.
- Controls are h26: measured select height 26 px, number height 26 px. Column width 620 px.
- Roles rows: L1 CONTROLLER — ALWAYS ON, L2 WORKER — ALWAYS ON, L3 ASSISTANT (**active**), ADVISOR — OUTSIDE THE LEVELS (**active**, off), each with model, three fallback slots, + add fallback, floor. Only **two** `active` switches exist (L3 + Advisor), so **L1 and L2 render no switch**. Sliders: 35 / 45 / 40 / 30. Advisor: `called by` = Controller, no L4 anywhere. No depth component.
- Connection tab: the pre-existing S5 panel (Router defaults / Endpoint / ledger / poll / advisory), Context rows absent.
- Console errors on the whole session: none.

### 4a. States and persistence (live)

| Interaction | Observed |
|---|---|
| toggle `prune at append` | switch `false`, footer hint **`unsaved changes`** |
| external PUT bumps rev 1 → 2, then click Save | **409** path: hint **`conflict — changed elsewhere, rev 2`**, alert `rev — settings changed elsewhere`, page still dirty (switch stays false) |
| click Reset | hint **`no changes`**, switch back to **`true`** — restores the last saved document, not factory defaults |
| toggle again + Save | hint **`saved · rev 3`**; GET confirms `rev:3`, `prune.enabled:false`, `spill:false` — the write went through with If-Match |
| invalid numbers: trim above 100 with head 10000 + tail 4000, click Save | alert `context.prune.keepTail — head + tail exceed trim above`; **no write** (rev stays 1) — validation blocks Save |

The footer hint and the alert sit below the fold in the 1440 captures; the state texts in this table were read from the live DOM at each step, not from the images.

### 4b. Still-inert controls and missing copy (live)

| Control / state | Live result |
|---|---|
| `Edit subset · 11 of 26` | click does nothing; host innerText unchanged; **0 chips** in the DOM; no editor dialog |
| `+ add fallback` (Roles) | 12 fallback selects before and after the click — no slot appended, no focus move |
| Advisor `called by` | shows `Controller`; **`spawned on demand` absent**; model row **`strong` absent**; no L4 |
| no-telemetry state | not implemented: the component receives only `{doc, page}`, the prune block never disables, no last-sample note |
| switch off → rows disabled | not implemented: turning a switch off keeps every row enabled (no `disabled` on the selects/numbers/sliders) |
| row-level error | a single footer `role=alert` in `--danger #B4261A`, not under the offending control (spec 14 states "under the control") |

### 4c. Captures (all mine, in this folder)

- `verifier2-context-1440.png`, `verifier2-roles-1440.png`
- `verifier2-context-390.png`, `verifier2-roles-390.png`
- `verifier2-context-dirty-1440.png`, `verifier2-context-conflict-1440.png`, `verifier2-context-saved-1440.png`
- (first pass, kept for history) `verifier-settings-router-1440.png` etc.

## 5. Gates that are green

Mount fix, host build/client parity (b4d3eacf…), Context/Roles rendering, L1/L2 no switch, Advisor block/off-by-default/no L4, floors 35/45/40/30, dirty/conflict/Reset/saved-rev, If-Match save, validation blocking Save, 401 gate, strict body, 400 field names, 409-with-current-document, Connection tab retained, no console errors, both typechecks and 545 tests.

## 6. The layout defect the mount exposed (new, must be fixed)

The page is a fixed `width: 620px` column. The DSH Settings dialog is 800 px wide with a ~212 px left nav, so its content area is ~588 px:

- **1440**: column `left=532, w=620` → right edge 1152; dialog right edge 1120 → **32 px clipped**. The right-aligned controls are cut: select values (`referen…`, `auto`), number values (`200…`, `100…`, `40…`), and on Roles the **floor tps value is entirely off-screen** (screenshot shows the slider but no "35 tps"). The measured "620 px" is correct; the surface is too narrow.
- **390**: column `left=16, w=620` in a 390 px viewport → **~246 px clipped**. The captures show labels only; switches, selects, number fields, tps values are invisible and unreachable. `document.body` reports no overflow because the dialog clips the column, so the harness's body-overflow check does not catch it.
- Resolution options: make the column `width:100%; max-width:620px` inside the dialog (then it is 588 at 1440, not 620 — a spec decision), or widen the Settings dialog/surface to fit 620 + gutters. This needs a design decision; it is not a code-only fix.

## 7. Token fidelity finding

The literal-colour gate is real (`tokens.test.ts` now includes `SettingsPages.ts` and asserts zero raw hexes; `--danger: #B4261A` is pinned). But the component now colours **both** the eyebrows and the notes with `var(--placeholder)` = **#AAAAAA** (live computed style `rgb(170,170,170)` for both). Spec 14 names eyebrow **#B4B4B4** and note **#A3A3A3**; neither value exists in `tokens.ts` after the change. The two spec greys were collapsed into one token. This is a token-fidelity miss for R-25-06, not a literal-colour regression.

## 8. Requirement verdicts

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block (switch, Edit subset, live chips) | **FAIL** | Switch is a labelled row (live), note keeps 6,814 → 2,970 and the 9-tool basis. But **Edit subset is inert and there are no chips** (live: click no-op, 0 chips, no editor) — acceptance item 2 unmet. |
| **R-25-02** Prune-at-append rows + validation | **PASS** | Live: mode/trigger h26 selects, trim/head/tail mono number fields (26 px), post-execute note with −44 %/−40 %/−49 % (n=3). Live invalid trim (100) blocks Save (rev unchanged) and names `context.prune.keepTail`. Deviation flagged, not counted: the error is a footer alert, not under the control. |
| **R-25-03** Lazy local summary + no-telemetry state | **FAIL** | Rows exist (agent model default, reserve 4096, per result 1, identifiers index). The **no-telemetry state is absent**: no window/telemetry input, prune rows never disable, no last-sample note; acceptance item 3 unmet. |
| **R-25-04** Roles L1/L2/L3, ordered fallbacks, + add fallback, floor | **FAIL** | L1/L2 render no switch (only 2 `active` switches: L3, Advisor), fallback slots ordered and unique, floors 35/45/40/30. But **+ add fallback is inert** (12 selects before and after) and the floor's tps value is clipped off-screen (section 6) — acceptance items 2 and 3 unmet. |
| **R-25-05** Advisor as a Controller-spawned subagent outside the levels | **FAIL** | No L4, block sits after L3, off by default, own fallbacks and floor, `called by` = Controller. **"spawned on demand" and "the model row states strong" are missing** — acceptance item 2 unmet. |
| **R-25-06** 08-Settings tokens, one 620 px column, no header band | **FAIL** | No header band; switches are row values with labels; h26 controls; column width 620; token gate added. But **eyebrow/note are #AAAAAA instead of #B4B4B4/#A3A3A3**, and the 620 px column is **clipped at 1440 and unusable at 390** (section 6) — acceptance items 1 and 2 unmet in the mounted surface. |
| **R-25-07** States and persistence; Save with If-Match | **FAIL (partial)** | PASS: dirty enables Save, 409 keeps the page dirty and says it changed elsewhere, Reset restores the last saved values, saved names the rev, Save honours If-Match (live rev 3). FAIL: **"off keeps the values and disables the rows"** is not implemented (rows stay enabled) and the **no-telemetry state** is missing — acceptance item 1 and the requirement's state list are unmet. |

## 9. Verdict

```
VERDICT: FAIL
```

The previous blocker is gone: the pages are mounted, reachable through DSH Settings → Router, and the core states/persistence work end-to-end (I verified dirty, 409, Reset, saved rev, If-Match, and validation blocking a write against my own instance and my own curl session). The run still fails verification because:

1. **Layout**: the fixed 620 px column is clipped inside the 800 px Settings dialog (32 px at 1440) and unusable at 390 (~246 px clipped). This is the most visible defect and needs a surface/width decision, not just code.
2. **Inert controls**: `Edit subset` (and chips) and `+ add fallback` do nothing — both named in R-25-01/R-25-04 acceptance.
3. **Missing states**: no-telemetry (R-25-03, R-25-07) and off-disables-rows (R-25-07).
4. **Advisor copy**: "spawned on demand" and "strong" missing (R-25-05).
5. **Grey fidelity**: eyebrow/note #AAAAAA vs spec #B4B4B4/#A3A3A3 (R-25-06).
6. `Edit subset`/add-fallback have no Scene coverage (consistent with being inert).

To reach PASS: choose and implement the width ruling (responsive max-width or wider surface), wire the two controls (or drop their rows from the spec contract with Erik's approval), add the no-telemetry and off states, restore the two spec greys, fix the Advisor copy, and add Scene tests for the new behaviours. Then re-run this verification with the section-1 path.

## 10. Cleanup and artifacts

- Leftovers killed: my probe dsh instances (ports 52320-52325) and their headless Chrome (9450-9453); verified no listener on 52320-52325/9450-9453 afterwards. My first pass's 4774 devtools server and 52310-52315 instances were killed after that pass.
- **Not mine, left alone**: port 4774 currently has a devtools server started at 07:54:07 (PID 63555, detached, no harness or dsh process attached to it). It was already running when this re-verification began; I did not start or kill it. If it is not yours, it is a leftover to clean up before the next harness run.
- No commits made. The working tree carries the author's repair set plus my harness/verification artifacts; this report and the `verifier2-*` captures are uncommitted.
- My captures are listed in section 4c.
