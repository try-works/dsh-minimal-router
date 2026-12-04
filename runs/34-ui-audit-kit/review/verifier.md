# Run 34 · Independent verification (ver34)

Verifier: ver34 (independent subagent; not the author of any phase).
Method: fresh DSH instance booted by me on my own port/profile via
`scripts/devtools-session.mjs` — dsh web port **52391**, DevTools MCP 4774,
headless Chrome CDP 9431, profile **router-test**, page opened with
`localStorage.routerDevtools = "1"`.
Repo state verified: HEAD at P5 commit `9c1f9a1` (P1 95c9115 · P2 9078184 · P3 443947f · P4 7214729 · P5 9c1f9a1).
All live input was trusted CDP input (`Input.dispatchMouseEvent` / `Input.dispatchKeyEvent`).
Date: 2026-12-04 (Asia/Shanghai).

## 1 · Gates (commands + exact results)

Node for every command: `export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"` (node v24.21.0; pnpm/npx unavailable in this environment; tsc via `./node_modules/.bin/tsc`).

| Gate | Command | Result |
|---|---|---|
| Typecheck app | `./node_modules/.bin/tsc -p packages/ui/tsconfig.json --noEmit` (app project) | PASS — exit 0, no diagnostics |
| Typecheck tests | same with test project | PASS — exit 0, no diagnostics |
| Client build | `node scripts/build-client.mjs` | PASS — build-id `7b76274b783781e7066ce7e1514a7665d344230072c9da5e6bdfae115909a19d` |
| Full suite | `node --experimental-strip-types --test $(find packages scripts -type f -name "*.test.*" | sort)` | tests 724 · pass 717 · **fail 5** · skipped 2 |
| Suite failure attribution | per-file inspect | All 5 failures are in `scripts/model-config.test.mjs`, all "tensorfold provider missing" — caused by an external rewrite of `~/.dsh/profiles/desktop/cordis.patch.yml` (providers map now only `mlxs:`). **Nothing else fails.** |
| Layout check | `node scripts/layout-check.mjs --run runs/25-context-page/run.json` | PASS — 100 probes, 0 violations (`runs/25-context-page/evidence/layout/layout.json`) |
| Verify UI | `node scripts/verify-ui.mjs --run runs/25-context-page/run.json --settings` | PASS — `failures: []`; settings sameMax/samePadding/sameGap true; footer ["Reset","Save changes"]; state {dirty:false,status:"idle",rev:"1",inFrame:true}; devtools.context chain Update RequestedSave→SaveSettings→SaveSucceeded (rev 2); devtools.roles l1Slot picked=documentModel=saved; 390 no overflow; 1728 centred. Report: `docs/assets/runs/25-context-page/verify-ui/report.json` |

## 2 · Tabs at 1440 and 390 vs approved boards (p-1A-0 / p-1B-0)

Captures (mine): `verifier-captures/{overview,models,routing,activity,engine,context,roles}-{1440,390}.png` (fold set) and `verifier-captures/full/{same}.png` (1440×1900 / 390×2400 full height).
Boards read via Paper MCP with screenshots: p-1A-0 13RR-0/13RS-0/13RT-0/13RU-0; p-1B-0 1440: 15UX-0, 17Q9-0, 15UZ-0, 16S6-0, 17RD-0, 15UY-0, 16BI-0; 390: 16X5-0, 180Y-0, 16GZ-0, 16Y4-0, 17VD-0, 1678-0, 16NZ-0.

### Board-vs-live differences and DEC justification

| # | Difference (both viewports unless noted) | DEC-34-01..14 justified? | Verdict |
|---|---|---|---|
| D1 | **Global page frame**: every p-1B-0 board draws the page as a bordered rounded card (1px `--color-line-panel`, `--radius-card`, padding spacing-8); live `.page-frame` computes border 0px / radius 0 (inner panels bordered in both). | No DEC covers removing the frame (DEC-34-01..14 silent; DEC-34-12 says implementation starts from the approved page set). | **FAIL — unjustified** |
| D2 | **Models structure**: board = NOTE banner → bordered stats card → "Catalogue" panel (PROVIDER/MODEL/ROLE/STATE/CONTEXT) → full-width SELECTED MODEL below. Live = plain stats strip → 7-col table (Model/State/ROLE/Tps/Kv/T/ftt/Context) left + "Selected model" rail right, note inside rail. | No DEC; looks like the pre-34 layout retained. | **FAIL — unjustified** |
| D3 | **Context copy**: live carries Run 25 measured-arithmetic notes — `SettingsPages.ts:148` "Measured 6,814 → 2,970 tokens (−56%)…" and `:164` "…0.6s compaction" — where the approved board carries the DEC-34-07 register strings ("Can reduce context size at spawn time by >50%.", "Reduces the context size of tool results by >40%.", "Let subagents summarize their own context. Takes only around 0.6 seconds as the model is already warm."). git -S shows live copy predates Run 34 (b109dd5/92fcc1e). | No — DEC-34-07 **forbids** measured-arithmetic dumps (Erik's three Context descriptions are the reference strings) and DEC-34-12 locks the approved page set. | **FAIL — violates DEC-34-07** |
| D4 | Routing decision-order captions fragment-style ("which role allows local, remote, or both") vs board sentence form ("The role allows local, remote, or both."); source tags lowercase live (policy/adapter/derived/router) vs uppercase board (POLICY/ADAPTER/DERIVED/ROUTER); "policy r1 · dt3" on the decision-card header right side vs under the subtitle; Pinned card sits in the rail when populated vs main-column-below-Escapes on the board. | No DEC covers copy casing/placement of these; DEC-34-07 register arguably governs the captions. | **Minor drift — not covered** |
| D5 | Activity joined-record labels uppercase live (QUEUE/PREFILL/DECODE/OUTCOME/OMLX JOIN) vs board sentence-case (Queue/Prefill/…); table-header casing drift. PARTIAL notice card exists only on board (data-dependent — our adapter is healthy). | Casing: no DEC. PARTIAL card: data-dependent, acceptable. | **Minor drift — not covered** |
| D6 | Engine: live adds "CURRENT · oMLX 0.8.3" eyebrow, an extra status line ("admin API 200 · 2 of 2 models · last test …"), and puts Test/Save inside the card with a "200 · 23:27" stamp; board has page-bottom actions. | Eyebrow/status line partially data-dependent; action placement is a layout drift with no DEC. | **Minor drift — not covered** |
| D7 | Roles: "+ add fallback" is a left-aligned full-width row button live vs right-aligned on the board (both viewports). | No DEC (adjacent to F-34-11 but alignment not decided). | **Minor drift — not covered** |
| D8 | Overview: matches — five sentences, kit chips, ENGINE STATUS Meter as sole status graphic, recent calls list; no header/opener/badge (DEC-34-01/02/11 respected). | — | PASS |
| D9 | Header height at 390: live tab bar 115px (`--shell-header`) vs 59px at 1440 — exactly DEC-34-05. | DEC-34-05 | PASS |

Data-dependent content (verify-ui:* ledger rows, model names, empty rail cards) differs from board sample data by nature and is not counted.

## 3 · Behaviours (all on my live instance, rev timeline documented)

### 3a · Role chips → settings document → Roles (both directions) — PASS
- Document route: `GET /api/router/settings/pages` → flat `{context, roles, rev, windowTokens, catalogue}`; PUT with `If-Match`.
- Overview shows the six chips (engine, L1, L2, L3-enabled, L3-model, advisor); "four role chips" verified as the role-bearing controls.
- Workers chip (trusted mouse): open, click option → `PUT …/settings/pages` 200 → `rev 1→2`, `roles.l2.model = Qwen3.8-27B-oQ4e-mtp`. **Chip writes the document: PASS.**
- Invalid pick guard: selecting a model already in the role's fallback chain → `400 {"error":{"field":"roles.l2.fallbacks.0","message":"already in this chain"}}` → inline `.router-field-error` "already in this chain" shown, document unchanged (capture `overview-chip-400-error.png`). Good behaviour, verified live.
- Reverse: Roles → L1 select → Qwen, footer "Save changes" enabled only when dirty → click → `PUT` 200 → `rev 2→3`, `roles.l1.model=Qwen…` AND `/api/router/policy` mainModel mirrors `{provider:"engine", model:"Qwen3.8-27B-oQ4e-mtp"}` (**DEC-25-18 single-slot mirror: PASS**).
- Cross-page visibility: after a chip save, an already-mounted Roles tab keeps its loaded document (stale L2 shown); it adopts the change on **shell Refresh** (verified: after Refresh the L2 select shows Qwen) or remount/reload (verified). Same in reverse for the Overview controller chip. **Document-level sharing (DEC-34-13) holds; there is no automatic live invalidation between mounted tabs** — Refresh/reload is the sync point. Record as a caveat, not a DEC violation.
- Capture: `roles-after-chip-1440.png`.

### 3b · 409 adopts the current document — PASS
- Setup: page held rev4; external `PUT` (correct If-Match) bumped rev→5 (advisor model changed); then the Overview chip wrote with stale If-Match 4.
- Live result: notification **"Settings changed elsewhere — the latest document has been loaded"** + retry button **"Use Inkling-2-Mini-Uncensored-oQ8-mtp"**; the page adopted rev5 (advisor chip now shows the externally written value; server doc untouched by the conflicting attempt). Capture: `overview-409-adoption.png`.
- Retry application ("Use …") is covered by the green scene test `Overview.scene.test.ts:111 "scene: a 409 shows the adopted document and keeps the attempt as a retry"` (clicks `role=button name="Use deepseek-v4-pro"`); live retry click not exercised (notice was dismissed by later navigation).

### 3c · Settings pages mount inside the frame; actions-only footer — PASS
- verify-ui (section 1): `inFrame: true`, footer exactly ["Reset","Save changes"] (actions-only; no status text in footer — DEC-34-02 respected); same max-width/padding/gap across Context/Roles and the other pages.

### 3d · Kit control keyboard behaviour — PASS (one observation)
All via trusted `Input.dispatchKeyEvent`:
- Kit Select (role chips): opens with **Space** and **ArrowDown** (`aria-expanded true`); ArrowDown moves active option (activeElement = "Dory-4B-q8"); **Escape** closes; selecting via keyboard fires the write path. Observation: **Enter does not open the trigger** (WAI-ARIA select-only combobox normally opens on Enter) — kit-level, no DEC; record as observation.
- Floor slider (Roles): focus reaches the native `input[type=range]` inside `.router-slider`; ArrowLeft 35→34, ArrowRight→36; **Reset** appears in the footer when dirty and restores 35 on click.
- Switch (Context): `button[role=switch]` focusable; **Space** toggles `aria-checked` true→false; Reset restores; Reset/Save draft semantics correct.

### 3e · One state grammar: empty / loading / error — PASS (empty partial-live)
Live on my instance with CDP Fetch interception (driver `/tmp/ver34-cdp2.mjs`):
- **Loading**: Activity and Models with a delayed `/api/router/{tab}` → `.router-state[data-tone=progress][data-density=page]` "Reading activity/models evidence" + skeleton, page controls retained. Captures `state-activity-loading.png`, `state-models-empty.png` (mislabeled — it shows the loading frame).
- **Error (page-level)**: cold first load with `/api/router/models` failed → `.router-state[data-tone=danger][data-density=page]` "Models evidence is unavailable" / "Policy only. Remote models still routable." + [Retry][Open Engine]. Capture `state-models-firstload-error.png`.
- **Error (cached)**: refresh-failure with cached rows → offline surface per design: dot "offline" + banner "Ledger offline — Cached rows stay visible, labelled offline. [Retry][Open Engine]" (Activity) / "Local backend offline" (Models). Captures `state-activity-error.png`, `state-models-error.png`.
- **Field error**: inline `.router-field-error` (3a above).
- **Empty**: live forcing via CDP `Fetch.fulfillRequest` stubs left the page in "reading" (fulfill never resolved — harness limitation, not app behaviour; the fail path with the same plumbing worked). Empty state is proven by the green scene tests `States.scene.test.ts` (suite section 1) and the single-grammar static check — `RouterState` (`packages/ui/src/StateComponent.ts`) is the only state component; `EvidencePages.ts:396` (F-34-13) routes every page state through it; hygiene tests green. Verdict: **PASS with PARTIAL-live on the empty variant**.
- Single grammar verified: all rendered states above used `.router-state` with `data-tone`/`data-density` and the marker/title/message/code children — no second pattern found.

### 3f · One style tag per sheet — PASS
Live DOM: exactly nine `<style data-router-sheet="…">` tags, one per key: tokens, frame, overview, shell, state, evidence, settings, recipes, vendor. `--color-bg` declared in exactly one sheet.

### 3g · No legacy alias left — PASS
Static census: all 48 retired legacy alias names have **zero references** in `packages/**` sources; live computed styles resolve from the `--color-*/--space-*/--text-*` tokens only; tokens sheet matches p-1A-0 (13RR-0) families.

## 4 · Verdicts summary

| Item | Verdict |
|---|---|
| Both typechecks | PASS |
| build-client | PASS |
| Full suite (5 known model-config fails are the only failures) | PASS-with-known-external |
| layout-check | PASS |
| verify-ui --settings | PASS |
| Four role chips write the settings document | PASS |
| Roles shows Overview change + reverse (document-level; sync on Refresh/remount) | PASS (caveat: no live cross-tab invalidation) |
| 409 adopts current document (+ retry affordance) | PASS |
| Settings pages in frame, actions-only footer | PASS |
| Kit keyboard behaviour (Select/Slider/Switch) | PASS (observation: Enter does not open Select) |
| Single state grammar loading/error live; empty static+scene | PASS (empty PARTIAL-live) |
| One style tag per sheet | PASS |
| No legacy alias | PASS |
| DEC-34-05 header 59/115 | PASS |
| Board parity Overview / Roles / Context structure | PASS |
| D1 page frame border/radius missing live | **FAIL (unjustified)** |
| D2 Models layout differs from approved board | **FAIL (unjustified)** |
| D3 Context copy keeps Run 25 measured-arithmetic notes | **FAIL (violates DEC-34-07 + DEC-34-12)** |
| D4-D7 Routing/Activity/Engine/Roles minor drift | Not covered by any DEC — needs a decision or repair |

Overall: all gates and all required behaviours verified PASS on a fresh instance I booted; the implementation diverges from the Erik-approved p-1B-0 page set in three material ways (D1 frame, D2 Models layout, D3 Context copy), the worst being D3 because it violates an explicit decision (DEC-34-07), not just the mock. The closeout's claim that pages were implemented "from the approved page set" is not borne out for Models and Context.

## 5 · Repro notes
- Boot: `node scripts/devtools-session.mjs` (my instance: dsh 52391, CDP 9431, DevTools 4774, profile router-test).
- CDP driver: `/tmp/ver34-cdp2.mjs` (eval/sleep/resize/shot/reload/nav + trusted key/mouse + Fetch fail/delay/fulfill) driven by `/tmp/ver34-steps-*.json`.
- Gotchas: emulation overrides drop when the CDP socket closes — each batch starts with a resize; chip popups open on trusted mousedown (synthetic click double-toggles); `input[type=range]` is visually hidden (offsetParent null) — use `document.querySelector` for focus probes; reloading to home loses the Router page — re-open via the sidebar "Router" entry with `localStorage.routerDevtools=1`.
- No repo file, run.json, or Paper node was modified by this verification beyond writing this report and the captures under `runs/34-ui-audit-kit/review/verifier-captures/`.
