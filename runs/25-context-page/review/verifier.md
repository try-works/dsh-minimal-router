# Run 25 — independent verification (wave 2)

- Verifier: verifier (independent subagent; not the author)
- Tree verified: **c111098** "feat(run25): wave 2 — tool chips + subset editor, real add-fallback, disabled/no-telemetry states, Advisor labels, row-level errors" (clean except my own untracked captures); live build id **b4d3eacfaaac559ee09c8123e9971d773650f92a6f099de9397bb92c006a3864**
- Surface: DSH web GUI, fresh instance per probe (my own data dirs), headless Chrome over CDP
- Date: 2026-12-02 (Asia/Shanghai), third pass
- Method: every command, DOM assertion and capture below is mine.

**VERDICT: FAIL** — the wave 2 feature work is real and most requirements now pass, but two requirement scopes still fail on adversarial checks: the **no-telemetry / window wiring** (the page is permanently in the no-window state because nothing passes windowTokens) and the **disabled-state integrity** (the "spill to disk" switch is marked aria-disabled yet still toggles). One defect on the subset editor (Cancel discards earlier applied edits) and one recorded deviation (620 -> 559/353 in the Settings modal) are also listed. Details in sections 4-7.

---

## 1. Gates (my run)

    $ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.json            exit=0
    $ $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json       exit=0
    $ FILES=$(find packages scripts -type f -name '*.test.*' | sort)    # 51 files
    $ $NODE --experimental-strip-types --test $FILES
    ℹ tests 555
    ℹ pass 553
    ℹ fail 0
    ℹ cancelled 0
    ℹ skipped 2        (unrelated TensorFold catalogue checks)

Run-25 settings suites all pass (store, loader, budget, boot, route, API, page rows and the new Scene suite covering the subset editor, empty fallback, no-window and disabled sections). **PASS.**

## 2. UI harness (my run, --settings)

    $ node scripts/verify-ui.mjs --run runs/25-context-page/run.json --settings
    [verify-ui] instance up on 52281
    [verify-ui] host build id b4d3eacf...3864 === served client build id b4d3eacf...3864
    [verify-ui] layout check: layout PASS — 100 probes ... 1440 ... 390
    [verify-ui] PASS — three tabs rendered on a new instance, layout check green
    [exit 0]

Settings block in report.json: openers [{More,open:false},{Account menu,open:false},{Settings,open:true}], openedBy "Settings", contextVisible true, interaction {toggled:true, dirtyShown:true, resetShown:true}, mobile {scrollW:390, clientW:390, overflows:false}. Five settings-*.png captures were written. This confirms the author's claim. Note for the harness owner: the opener loop passes **by luck** — the account-menu click leaves the menu open, and clickExact("Settings") matches the inner span of the "Settings⌥⌘," menu item. The deterministic sequence (Account menu -> [role=menuitem] starting with "Settings" -> dialog with "Built-in plugins" -> its Router button) is still the better encoding; see my previous report.

## 3. Host API contract (re-run on wave 2)

Fresh instance, cookie bootstrapped from /?token=...:

| Request | Result |
|---|---|
| GET with no cookie | **401** unauthorized |
| GET with cookie | 200, rev 1, defaults (11 tools; 20000/10000/4000; floors 35/45/40/30; advisor disabled, parent l1) |
| PUT If-Match 1, prune.spill=false | 200, **rev 2** |
| PUT stale If-Match 1 | **409** {ok:false,conflict:true,current:{rev:2},error:{field:"rev",message:"settings changed elsewhere"}} |
| PUT If-Match 2, head+tail > trim | **400** context.prune.keepTail |
| PUT If-Match 2, duplicate fallback | **400** roles.l1.fallbacks.1 |
| PUT If-Match 2, unknown key | **400** bogus |
| PUT no If-Match | **400** if-match |
| PUT If-Match 2 with duplicate expectedRev body | 200, **rev 3** |

**PASS.**

## 4. Live UI — Context (1440 and 390)

Path: sidebar Router -> [aria-label="Account menu"] -> [role=menuitem] "Settings⌥⌘," -> dialog containing "Built-in plugins" -> nav Router.

At 1440 (dialog left 320 w 800, content right edge 1120):

- Tabs **Context / Roles / Connection**; no header band; page starts on the TOOL SUBSET eyebrow.
- **11 chips** (read, write, edit, bash, grep, glob, todo_write, working_directory, subagent, code_run, list_tools), ink #111111.
- **Edit subset opens an inline editor** with 11 checkboxes (all checked) + Apply/Cancel. Uncheck bash -> Apply -> chips drop to 10, label "Edit subset · 10 of 26", hint **unsaved changes**. Capture verifier3-context-subset-applied-1440.png.
- **Row-level error**: uncheck all tools -> Apply -> "choose at least one tool" appears **under the Edit subset row** and in the footer alert, both computed **rgb(180,38,26) = #B4261A**; Save click writes nothing (API rev stays 1). Capture verifier3-context-invalid-1440.png.
- **No-window state**: the fresh instance reports no oMLX window, so the page renders "window unknown — prune stays disabled until the host reports the model window"; mode, trigger, trim above, keep head, keep tail have real disabled=true; the "spill to disk" switch has aria-disabled=true. Capture verifier3-context-no-window-1440.png.
- **Off section**: toggling "summarise locally" off leaves its switch live (aria-disabled=false) while model, reserve, per result and identifiers are disabled=true. Toggling "restrict child tools" off disables the Edit subset button (disabled=true) and dims the chips to #AAAAAA; clicking the disabled button does not open the editor. Captures verifier3-context-section-off-1440.png, baseline verifier3-context-1440.png.
- Tokens: eyebrow computed **rgb(180,180,180) = #B4B4B4**, note computed **rgb(163,163,163) = #A3A3A3**; controls h26; column **559 px** (right edge 1091 < dialog 1120) — no clipping.
- **390**: column **353 px** (left 16, right 369 < 390); chips wrap; every switch/select/number/value visible. **The subset editor at 390 is usable**: editor 16-369, 11 checkboxes at x20, Apply/Cancel at y 526-552 inside the 844 viewport. Captures verifier3-context-390.png, verifier3-context-editor-390.png, verifier3-context-editor-1440.png.
- Console errors: none.

## 5. Live UI — Roles (1440 and 390)

- L1/L2 **no switch**; L3 and Advisor have one (two "active" switches, L3 on, Advisor off). No L4; no depth block.
- **One select per existing fallback**: L1 has fallback 1/2, L2 has fallback 1, L3 and Advisor have none — matching the saved chain.
- **+ add fallback appends an empty slot**: on L3 it adds fallback 1 with value choose, a row error "roles.l3.fallbacks.0 — choose a model" in **#B4261A**, hint unsaved; clicking Save writes nothing (API rev unchanged). Choosing deepseek-flash clears the error and Save succeeds -> "saved · rev 2", API l3.fallbacks=["deepseek-flash"]. Adding again and choosing none removes the empty slot and returns the page to "no changes". Captures verifier3-roles-empty-fallback-1440.png, verifier3-roles-added-fallback-saved-1440.png, verifier3-roles-added-fallback-removed-1440.png.
- Floors are sliders with the tps value visible (35 / 45 / 40 / 30) — the previous clipping is gone.
- **L3 off** disables its model/fallback/floor controls (disabled=true) while its switch stays live. Capture verifier3-roles-l3-off-1440.png.
- Advisor: eyebrow "ADVISOR — OUTSIDE THE LEVELS", model row sub **"strong — the best you have"**, "called by" with sub **"spawned on demand"**, own floor 30, off by default.
- 1440 column 559; **390 column 353**, all selects/switch/tps visible. Captures verifier3-roles-1440.png, verifier3-roles-390.png.

## 6. Connection tab regression check

Clicking Connection shows the pre-existing S5 panel: "Router defaults", Endpoint, Ledger directory, Poll interval, Advisory, Save/Reset, read-only policy; **no Context rows**; the tab row is still present. No regression. (DOM-checked; no console errors.)

## 7. Adversarial findings

1. **The "spill to disk" switch is marked disabled but still toggles under the no-window state.** Live: aria-disabled="true", then a click changed aria-pressed **true -> false** (the draft changed). switchSuppressed only suppresses when prune.enabled is false; it does not check windowTokens === null, which is what sets aria-disabled on this row. A user can therefore change a control the page says is disabled. **This is the "disabled not actually disabled" miss.**
2. **Cancel in the subset editor discards earlier applied edits.** After Apply (10 tools, dirty), reopening the editor and clicking Cancel restores the **saved** tools (11) and the hint becomes "no changes", not the pre-open draft (10). CancelSubset resets to model.doc, not to the draft at open time. Data-loss bug for an unsaved Apply.
3. **The window is never supplied to the page.** SettingsSection mounts SettingsPage with { doc, page: tab } only (packages/plugin/client/index.ts:69), and the host route creates the store without a window (createSettingsStore in lib/index.js), so windowTokens is always null. The no-telemetry state is therefore unconditional: on a host that does report a window, the prune rows can never re-enable, and the "reserve caps at a quarter of the model window" rule can never fire. Spec 14 card 05 requires "controls re-enable when a window is reported again"; there is no path for that. P1.
4. **Recorded deviation: 620 px is now a max-width.** Inside the 800 px Settings dialog the column is **559 px at 1440** and **353 px at 390**. This is what removes the clipping and makes 390 usable, but the spec's literal "one 620 px column at x 278" is not met in the mounted surface (x is the dialog content origin, 532). This needs a recorded decision (responsive max-width vs. a wider surface), not a code tweak.
5. Minor: the harness opener loop passes by accident (section 2); keep the deterministic path.

## 8. Requirement verdicts

| Req | Verdict | Evidence |
|---|---|---|
| **R-25-01** Context tool-subset block (switch, Edit subset, live chips) | **PASS** | Live: labelled row, 11 chips, inline editor with 11 checkboxes + Apply/Cancel, Apply -> 10 chips + dirty, note with 6,814 -> 2,970 (9-tool basis). Defect flagged: Cancel after Apply reverts to the saved doc (finding 2). |
| **R-25-02** Prune-at-append rows + validation | **PASS** | Rows are h26 mono selects/number fields; post-execute note with -44 %/-40 %/-49 % (n=3); invalid draft blocks Save and the message is now **under the named row as well as the footer** (#B4261A). Caveat: on this no-window instance the prune rows are disabled by design, so the head+tail live edit was not re-run; the rule was verified at the API level and in tests. |
| **R-25-03** Lazy local summary + no-telemetry state | **FAIL (partial)** | Summary rows/defaults correct and the no-window state renders and disables prune. But the window is never passed to the page (finding 3), so the state is unconditional, the reserve cap never applies, and the state cannot recover. |
| **R-25-04** Roles L1/L2/L3, ordered fallbacks, + add fallback, floor | **PASS** | One select per existing entry; + add fallback appends choose, blocks Save with the field error; fill -> Save rev 2; none removes the slot; floors 35/45/40/30 with values; L1/L2 no switch. |
| **R-25-05** Advisor outside the levels | **PASS** | No L4; "strong — the best you have"; called by Controller + "spawned on demand"; off by default; own fallbacks/floor; no depth. |
| **R-25-06** 08-Settings tokens, one column, no header band | **PASS (with deviation)** | #B4B4B4 eyebrow and #A3A3A3 note computed; h26; switches as row values; one column; no header band; no clipping at 1440 or 390. Deviation: 620 max-width -> 559/353 in the modal (finding 4). |
| **R-25-07** States and persistence; Save with If-Match | **FAIL (partial)** | Dirty, 409 (hint + alert, page stays dirty), Reset to last saved, saved · rev N, If-Match save all pass live. But a control the page marks disabled (spill to disk) is still operable under the no-window state (finding 1), and the no-telemetry state never recovers (finding 3). |

## 9. Verdict and fixes

    VERDICT: FAIL

The wave 2 work closes the substantive gaps: the pages fit and are usable at 1440 and 390, chips/editor/add-fallback are real, the Advisor labels are correct, the tokens match, the error colour is #B4261A and the row-level message exists, and the core states/persistence/API contract are green. Two requirement scopes still fail:

1. **R-25-07 disabled integrity**: make switchSuppressed also cover the no-window state (or set the button's real disabled and drop the click handler) so an aria-disabled control cannot change. Add a Scene test that clicks the disabled spill switch and asserts the state unchanged.
2. **R-25-03 window wiring**: pass the reported window into SettingsPage (from the host document/overview/telemetry) and into the settings store so the reserve cap applies; add a scene/story test for "window unknown -> disabled" and "window reported -> enabled/cap".
3. **R-25-01 defect**: CancelSubset should restore the draft at the moment the editor opened, not the saved document; add a Scene test for Apply -> reopen -> Cancel.
4. **R-25-06 decision**: record the 620 -> responsive max-width ruling (and the x 278 -> dialog-content origin) in the run's S5/decisions; the current behaviour is the working choice.

With those four, every requirement is satisfiable; re-run this verification (gates + API + the live path + 1440/390 captures).

## 10. Captures (mine, in this folder)

- verifier3-context-1440.png, verifier3-roles-1440.png, verifier3-context-390.png, verifier3-roles-390.png
- verifier3-context-editor-1440.png, verifier3-context-editor-390.png, verifier3-context-subset-applied-1440.png
- verifier3-context-invalid-1440.png, verifier3-context-no-window-1440.png, verifier3-context-section-off-1440.png
- verifier3-roles-empty-fallback-1440.png, verifier3-roles-added-fallback-saved-1440.png, verifier3-roles-added-fallback-removed-1440.png, verifier3-roles-l3-off-1440.png, verifier3-roles-saved-1440.png
- Harness captures (my verify-ui --settings run): docs/assets/runs/25-context-page/verify-ui/settings-context-1440.png, settings-roles-1440.png, settings-context-390.png, settings-roles-390.png, settings-context-dirty-1440.png.

## 11. Cleanup

- My probe instances (ports 52330, 52331, 52332) and their Chrome (9460-9462) are stopped; the API-contract instance (52322) and the harness instance (52281) are stopped by their scripts. No listener remains on those ports.
- Port 4774 still has the devtools server PID 63555 started at 07:54:07 by someone else; I reused it and did not kill it.
- No commits made. My report and verifier3-* captures are untracked; my verify-ui run refreshed docs/assets/runs/25-context-page/verify-ui/ (uncommitted).
