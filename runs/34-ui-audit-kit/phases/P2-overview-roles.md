# Run 34 · P2 overview-roles — one settings store for the Overview and the Roles page (T-039)

Run: **34-ui-audit-kit** · phase **P2** · area **Overview role sentence ↔ Roles page** · implementer: i34-overview-roles · date 2026-12-03
Design source: Paper **p-1B-0** boards **15UX-0** (Overview 1440) and **16X5-0** (Overview 390), plus **16BI-0 / 16NZ-0**
(Roles 1440/390) and the approved decisions **DEC-34-08** (the sentence carries the Roles page's four seats),
**DEC-34-09** (local-engine line + adapter chip), **DEC-34-10** (only the engine line and the four role lines) and
**DEC-34-13** (ONE settings store).
Rule (Owner, 2026-12-03): *"roles page and overview page needs to be changing the same settings"*.

Requirement mapping: **DEC-34-13** (the store), **DEC-34-08/09/10** (the sentence), **DEC-34-06/11** (the floor is a
Meter tick, one status graphic — unchanged), and the four acceptance tests **a–e** of the brief.

## What changed

| File | Change |
|---|---|
| `packages/ui/src/settings-save.ts` | **new** — the ONE settings write: the document schema, dotted-path edit, the byte-identical PUT request (URL + If-Match + whole-document body), the one response mapping (200 saved with the host catalogue, 409 conflict + current document, 400/network failed) and the `putSettings` Effect. Both pages call it. |
| `packages/ui/src/SettingsPages.ts` | the Roles page's `SaveSettings` is now a thin wrapper over `putSettings`; `SettingsDocSchema`/`setPath`/`pathValue` are re-exported from the shared module. No behaviour or copy change (62 settings tests stay green). |
| `packages/ui/src/Overview.ts` | the sentence is the approved five lines — local engine + Controller + Workers + Assistants (enabled **and** model) + Advisor — read from the settings document, each chip a kit Select that writes `roles.l1/l2/l3/advisor.model` or `roles.l3.enabled` through the shared write. The policy editors (`SavePolicy`, scope/main/floor/main-model/advisory chips) are deleted: the page no longer writes the policy at all. A 409 adopts the returned current document and keeps the attempt as a "Use …" retry. |
| `packages/plugin/lib/evidence.js` | the overview projection carries `settings` (the same document the Roles route serves) and `engine` (adapter kind/label/endpoint); the 10 s projection cache is invalidated by the settings rev, so a save is visible on the next read. |
| `packages/plugin/lib/index.js` | the adapter is given `getSettings: () => withPolicyMainModel(settingsStore.get())` — the DEC-25-18 mirror is defined once and used by both read paths (Roles GET, 409 payload, Overview projection). |
| `packages/ui/src/settings-save.test.ts` | **new**, 7 tests: the convergence test (byte-identical payloads), the Assistants/switch convergence, 200/409/400/network outcomes, the host catalogue retention, and a source guard. |
| `packages/ui/src/Overview.test.ts` | rewritten, 12 Story tests: document-not-policy, the five-line copy, the controller pick + loaded rev, the Assistants `roles.l3.enabled` write, a 409 that adopts the current document and keeps the attempt, a rejected save, the catalogue surviving a save, the meter (3), the engine-line formatting, a source guard. |
| `packages/ui/src/Overview.scene.test.ts` | rewritten, 9 HtmlScene tests: six kit Select comboboxes, the Assistants pair, the controller picker, the 409 notice + retry, the meter (2), the no-document state, the frame, the shared loading/error states. |
| `packages/plugin/client/mount.test.ts` | the three Overview mount tests now pass the projection with `settings`/`engine` and assert the six role comboboxes + the document's model. |
| `packages/plugin/lib/evidence.test.js` | +2: the overview projection carries the document and the engine; a settings write invalidates the cached projection. |
| `packages/plugin/lib/settings-l1-policy.test.js` | +1: the Overview's projection carries the same document the Roles route serves, and the Overview's payload moves `policy.mainModel` (test **e**). |
| `packages/plugin/client/index.js` | rebuilt (`node scripts/build-client.mjs`), build id `7b76274b783781e7066ce7e1514a7665d344230072c9da5e6bdfae115909a19d`, 2,446,802 chars / 70,526 lines. |

Not changed: copy strings (the sentence uses the approved board strings verbatim), `runs/34-ui-audit-kit/run.json`,
Paper, `packages/plugin/client/RouterPage.ts`, `packages/ui/src/PageFrame.ts`, the React shell, and `tokens.ts`.

---

## 1 · The design as implemented

```text
Local models run on [oMLX] at 127.0.0.1:8000.
Controller agent runs on [deepseek-flash].
Workers use the [deepseek-flash] model.
Assistants are [disabled] and use [deepseek-flash].
An advisory agent is available running on [deepseek-flash].
```

- The Controller chip writes **`roles.l1.model`**; the host mirrors it to `policy.mainModel` (DEC-25-18). The
  Overview never calls `/api/router/policy` (a source guard pins that).
- Workers → `roles.l2.model`; Assistants → `roles.l3.enabled` + `roles.l3.model`; Advisor → `roles.advisor.model`.
- The chips read `settings.roles.*` from the document the overview projection carries, which is the same
  `settingsStore.get()` the Roles route serves (with the same policy mirror).
- Every chip is the kit **Select** (hidden kit label names it: "Local engine", "Controller model", "Workers model",
  "Assistants", "Assistants model", "Advisor model"); the Assistants enabled chip offers `enabled`/`disabled`.
- The adapter chip offers the running adapter and the later `mtplx`/`mlx-serve` as **disabled** options
  (DEC-34-09); it has no write target today.
- A 409 adopts the returned `current` document (rev and values), shows "Settings changed elsewhere — the latest
  document has been loaded", and keeps the attempt as a **Use <value>** retry against the adopted rev, so the
  user's choice is never lost silently (the Roles page keeps its draft the same way).

---

## 2 · TDD — RED, then GREEN

### RED (recorded before the implementation)

Shared write (`settings-save.test.ts`, stubs throwing "not implemented"):

```
$ node --experimental-strip-types --test packages/ui/src/settings-save.test.ts
ℹ tests 6 · pass 2 · fail 4
✖ save outcome: a 200 adopts the saved document and carries a follow-up issue
✖ save outcome: a 409 adopts the returned current document
✖ save outcome: a rejection names its field, and a transport failure names the network
✖ source guard: both pages import the one settings write (no second path)
```

Host (the projection did not carry the document yet):

```
$ node --experimental-strip-types --test packages/plugin/lib/evidence.test.js packages/plugin/lib/settings-l1-policy.test.js
ℹ tests 46 · pass 43 · fail 3
✖ evidence adapter: the overview carries the settings document and the engine
✖ overview route: a settings write invalidates the cached projection
✖ l1 model: the Overview's projection carries the same document the Roles page serves
```

The Overview's Story/Scene tests were written before the page rewrite, but the page was replaced in a single
pass, so their own red run was not captured between the edits. A mutation check stands in for it, and is
recorded here as what it is: reducing the role-pick handler to the pre-change behaviour ("chips write
nothing") fails exactly the acceptance tests —

```
$ node ... --test packages/ui/src/Overview.test.ts packages/ui/src/Overview.scene.test.ts
ℹ tests 20 · pass 13 · fail 7
✖ scene: the Assistants chip offers enabled and disabled and writes roles.l3.enabled
✖ scene: the controller chip is the model picker over the served catalogue
✖ scene: a 409 shows the adopted document and keeps the attempt as a retry
✖ story: the controller pick dispatches the settings save with the changed role and the loaded rev
✖ story: the Assistants chip writes roles.l3.enabled
✖ story: a 409 makes the Overview adopt the returned current document and keep the attempt
✖ story: a rejected save keeps the adopted document and names the row
```

Restored: `tests 20 · pass 20 · fail 0`.

### GREEN (final)

| File | Tests |
|---|---|
| `packages/ui/src/settings-save.test.ts` | **7** · pass 7 |
| `packages/ui/src/Overview.test.ts` | **12** · pass 12 |
| `packages/ui/src/Overview.scene.test.ts` | **9** · pass 9 |
| `packages/plugin/client/mount.test.ts` | **9** · pass 9 |
| `packages/plugin/lib/evidence.test.js` | **41** · pass 41 |
| `packages/plugin/lib/settings-l1-policy.test.js` | **5** · pass 5 |
| `packages/ui/src/SettingsPages.test.ts / .scene / .play` | **27 / 28 / 7** · all pass (no behaviour change) |

### The acceptance tests, mapped

| Brief | Test |
|---|---|
| **a** · the Overview dispatches a settings save carrying the changed role and the loaded rev | `Overview.test.ts`: *"the controller pick dispatches the settings save with the changed role and the loaded rev"* — `s.expectExact(SaveSettings.make({ settings, roles: <changed>, path }))` with `settings.rev` = the loaded rev (3). |
| **b** · a 409 makes the Overview adopt the returned current document | `Overview.test.ts`: *"a 409 makes the Overview adopt the returned current document and keep the attempt"` + `Overview.scene.test.ts`: *"a 409 shows the adopted document and keeps the attempt as a retry"`. |
| **c** · the Roles page's and the Overview's payloads are byte-identical for the same change | `settings-save.test.ts`: *"convergence: the Roles page and the Overview build one byte-identical settings save"` (+ the Assistants variant). |
| **d** · the Assistants chip writes `roles.l3.enabled` | `Overview.test.ts`: *"the Assistants chip writes roles.l3.enabled"`; scene + live dispatch below. |
| **e** · the host mirror still holds | `settings-l1-policy.test.js`: *"the Overview's projection carries the same document the Roles page serves"` — the Overview's body (`{expectedRev, context, roles}`) PUT, then `GET /api/router/policy` reports the same model and the projection shows it; the document equals the Roles route's read. |

---

## 3 · Gates (exact)

| Gate | Command | Result |
|---|---|---|
| typecheck | `node_modules/.bin/tsc -p tsconfig.json` | **0 errors**, exit 0 |
| typecheck (tests) | `node_modules/.bin/tsc -p tsconfig.test.json` | **0 errors**, exit 0 |
| build | `node scripts/build-client.mjs` | exit 0 · build id `7b76274b783781e7066ce7e1514a7665d344230072c9da5e6bdfae115909a19d` · **2,446,802 chars / 70,526 lines** |
| suite | `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)` | tests **702** · pass **700** · fail **0** · skipped **2** |
| verify-ui | `node scripts/verify-ui.mjs --run runs/34-ui-audit-kit/run.json` | **PASS** — host build id === served client build id; layout PASS, 100 probes; report `docs/assets/runs/34-ui-audit-kit/verify-ui/report.json` |

---

## 4 · DevTools gate (Effect UI DevTools MCP on a live host)

Host: `node scripts/devtools-session.mjs --port 52361 --cdp 9488 --tab Overview` (profile `router-test`, DevTools
server 4774 with `--dispatch`). Raw transcript: **`phases/P2/overview-roles/devtools.json`** (14 steps).
Overview session `mx7o84dt-k3`; Roles session `mx7oad0b-k7`; the refreshed Overview `mx7oage7-k9`.

### 4.1 Forward — the Overview writes the settings document

```
get_state Overview (instance 0) → settings.rev 1, roles.l3 {model:"deepseek-flash", enabled:true},
                                 engine {kind:"omlx", label:"oMLX", endpoint:"http://127.0.0.1:8000"}
dispatch [PickedRoleSetting {path:"roles.l3.enabled", value:"disabled"}]
                                → { outcomes: [{ _tag: "Updated", seq: 11 }], applied: 1, of: 1 }
wait                            → { settled: true, last: 14 }
get_chain (the Update)          → Command SaveSettings   (the shared settings write)
get_state                       → settings.rev 2, roles.l3.enabled false, saveError null
dispatch [PickedRoleSetting {path:"roles.l3.model", value:"deepseek-v4-pro"}]
                                → { outcomes: [{ _tag: "Updated", seq: 16 }], applied: 1, of: 1 }
wait                            → { settled: true, last: 19 }
get_state                       → settings.rev 3, roles.l3 {model:"deepseek-v4-pro", enabled:false}
```

### 4.2 The Roles page reads the same document

```
click the Roles tab → a SettingsPage mounts (session mx7oad0b-k7)
get_state Roles (instance 0) → doc.roles.l3 {model:"deepseek-v4-pro", enabled:false}, doc.rev 3
```

That is the Overview's two saves arriving on the Roles page unchanged: the Assistants switch is off and its model
row reads `deepseek-v4-pro` (visible in `roles-1440.png` / `roles-390.png`).

### 4.3 Reverse — the Roles page writes, the Overview reads it back

```
dispatch Roles [PickedOption {path:"roles.l3.model", value:"deepseek-flash"}, RequestedSave]
                                → { outcomes: [{Updated seq 22}, {Updated seq 23}], applied: 2, of: 2 }
wait                            → { settled: true, last: 27 }
get_state Roles                 → doc.rev 4, doc.roles.l3 {model:"deepseek-flash", enabled:false}, status "saved"
click Overview tab + Refresh    → the shell re-reads /api/router/overview (the settings rev invalidates its cache)
get_state Overview (new mount)  → settings.rev 4, roles.l3 {model:"deepseek-flash", enabled:false}
```

### 4.4 CDP cross-check of the DOM (same session)

| Probe | Value |
|---|---|
| Overview chips, line by line | `[["oMLX"], ["deepseek-flash"], ["deepseek-flash"], ["disabled","deepseek-flash"], ["deepseek-flash"]]` |
| Assistants enabled chip | `disabled` |
| Assistants model chip | `deepseek-flash` (the value the Roles page saved back) |
| Roles L3 switch | `aria-checked="false"` |
| Roles L3 model row | `deepseek-flash` |
| Sentence text (capture script, text + values) | `Local models run on oMLX at 127.0.0.1:8000.` / `Controller agent runs on deepseek-flash.` / `Workers use the deepseek-flash model.` / `Assistants are disabled and use deepseek-flash.` / `An advisory agent is available running on deepseek-flash.` |

The shell's documented rule is that a tab does not re-read merely because it became active again (RouterPage
comment, R-20-01 region), which is why the reverse step uses the visible **Refresh** action after the tab switch —
the app's own read path.

---

## 5 · Visual captures

`runs/34-ui-audit-kit/phases/P2/overview-roles/` (sanctioned by `captures.json`: same live session, port 52361,
DevTools overlay off, state after the proof — rev 4):

| Page | 1440 | 390 |
|---|---|---|
| Overview | `overview-1440.png` 1440×900 | `overview-390.png` 390×844 |
| Roles | `roles-1440.png` 1440×900 | `roles-390.png` 390×844 |

What they show: the Overview on the approved five-line sentence, the four role chips on the document's models,
the Assistants pair reading `disabled` + `deepseek-flash`, the ENGINE STATUS meter and the recent-call tail; the
Roles page's L1 (model `deepseek-flash`, "the main model — the same slot as Overview"), L2, L3 (active switch off,
model row disabled) and the Advisor block. The 390 Overview folds each line's chip onto the next line without
painting past the gutter.

Reproduction scripts kept with the evidence: `verify.mjs` (DevTools proof), `capture.mjs` (clean captures).

---

## 6 · Open items and deviations

1. **The policy floor now has no editor.** DEC-34-10 approved removing the minimum-local-speed statement from
   the Overview; the meter still shows the floor as a tick, but `policy.floorTps` is writable nowhere on the page
   (DEC-34-10's open question). It needs a home — the Routing contract-limits row or an editable meter tick —
   before the run ships. Not in this slice: the brief is the role store.
2. **The controller "model editor" is the chip's Select.** The board's 1440 popover specimen ("controller model" +
   "Main agents always run remote.") and the 390 editor panel are not built; the Controller chip is a kit Select
   over the served catalogue like the other seats, which is the same write path. If the reviewer wants the
   popover/panel, it is a separate UI slice (copy is already on the board).
3. **The adapter chip is display-only.** Only `oMLX` is selectable; `mtplx`/`mlx-serve` are disabled options, as
   DEC-34-09 says. It writes nothing by design (there is no second adapter yet).
4. **The 390 shell header wraps the seven tabs onto two rows** (Overview…Context / Roles). That is the shell
   (`RouterPage.ts`), owned by the parallel P3 frame worker; the approved 390 header keeps one tab row. No
   page-level fix here.
5. **The in-place refresh event is retired for this page.** With no draft/editor on the Overview, a Refresh is a
   remount with the fresh projection (the shell bumps the mount key); the always-on `router:overview-refreshed`
   subscription was removed because it left a MessagePort open in tests and there is nothing to preserve. The
   shell's editor-open path is a no-op for this page.
6. **One host-side robustness fix fell out of the gate:** the Overview's view schema now accepts
   `engineTpsSource: null` (the host sends null without a telemetry snapshot). Without it the DevTools wire
   encoder could not serialise the props/model (`{"~unserialisable":"encode"}`) and the mandatory `get_state`
   gate could not read the page.

---

## 7 · Files changed

```
packages/ui/src/settings-save.ts            (new)
packages/ui/src/settings-save.test.ts       (new)
packages/ui/src/Overview.ts                 (rewritten around the settings document)
packages/ui/src/Overview.test.ts            (rewritten, 12 tests)
packages/ui/src/Overview.scene.test.ts      (rewritten, 9 tests)
packages/ui/src/SettingsPages.ts            (SaveSettings -> shared putSettings; schema re-export)
packages/plugin/client/mount.test.ts        (Overview mount fixtures + role comboboxes)
packages/plugin/client/index.js             (rebuilt)
packages/plugin/lib/evidence.js             (overview projection: settings + engine, rev-invalidated cache)
packages/plugin/lib/evidence.test.js        (+2)
packages/plugin/lib/index.js                (getSettings -> the one DEC-25-18 mirror)
packages/plugin/lib/settings-l1-policy.test.js (+1)
runs/34-ui-audit-kit/phases/P2/overview-roles/ (devtools.json, captures.json, verify.mjs, capture.mjs, 4 PNGs)
```

Not touched: `runs/34-ui-audit-kit/run.json`, Paper, `packages/plugin/client/RouterPage.ts`,
`packages/ui/src/PageFrame.ts`, `tokens.ts`. No commit.
