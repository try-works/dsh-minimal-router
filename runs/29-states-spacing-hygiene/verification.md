# Run 29 — states-spacing-hygiene · independent verification (S6)

Verifier: **ver29** (not the author, not the lead). Verified **95a85c5**
(`docs(run29): mirror the SM3 guards and record the visual check`) on a fresh
instance; the code under test is unchanged from **10ed0c2** (HEAD moved during
the run with a docs-only commit: `sm3-after.jpg` + `run.json`). Data dir
`/tmp/r29v`, instance port **52352**, CDP 9415, DevTools 4774 (`--dispatch`),
DevTools session **mx2bla3n-k3**.

**Verdict: changes required — 2 blocking and 3 non-blocking findings.** The
empty state with its dynamic hint line and the three error fidelities all work
live; the committed `verify-ui` harness crashes, and R-29-02's documentation
correction was not made.

## 1. Verdict per acceptance item

### Run acceptance

| Run acceptance | Verdict |
|---|---|
| All five tabs captured in empty, loading and error states | **partial** — Routing and Activity empty (1440/390), Overview loading + error (1440/390), Routing error (network/401/decode) captured live. Models error is live-covered by the patched verify-ui sweep; Models empty is unreachable in this profile (a remote catalog makes Models `partial`, not empty), Engine states were not captured. |
| spacing table in the review | **pass** — §5, `verify/report.json` field `spacing`. |
| verify-ui report attached | **fail as committed** — the committed script throws `TypeError` in the forced sweep (F-29-V1) and writes no report; a verifier-local copy with the two missing invocations PASSES and its report is in `verify-ui/` with `NOTE.md`. |

### R-29-01

| Acceptance | Verdict |
|---|---|
| all five tabs, including Overview, render EvidenceStatus for loading, empty and error | **partial** — Overview renders the shared loading + error (live); it has no empty surface (no Overview empty exists; `s2b.verifyUi` says so). Models/Engine mounts were not captured live; they use the same component and Scene tests. |
| Routing and Activity no longer special-case their empty state | **pass** — live zero-row Routing/Activity render the shared `.router-state` card; `RouterPage.ts:281` guard gone; source guard in `EvidencePages.scene.test.ts:195`; inline `.router-empty` blocks deleted. |
| a decode failure names the field that diverged and reads differently from a network failure | **pass** — decode: field line `evidence.policy.mainModel`, authored copy, Reload DSH; network: offline notice ("No current decision" / "Offline: routing falls back to remote. No edits.") with Retry. |
| a state replaces the tab content, not the whole page | **fail** — see F-29-V3: the tab row and shell stay, but the state swaps the page skeleton (variant `railless`, footer `snapshot — · policy —`) instead of keeping the tab's frame (split + live snapshot footer), contrary to DEC-29-06. |
| Story/Scene tests cover null payload, rejected fetch and schema mismatch; the live instance exercises a forced failure | **pass with gap** — tests exist and 366/366 pass; forced failures exercised live. Gap: the `retryable:false` → Reload DSH branch has no Scene test (F-29-V4). |

### R-29-02

| Acceptance | Verdict |
|---|---|
| F-22-05 is corrected as a documentation change (min-height, not height) | **fail** — `docs/AUDIT-2026-11-29-ui-consistency.md` is unchanged at F-22-05: line 33 still reads `44/44/52px`, §F-22-05 (126-131) still says `.router-gate` `height 52px`; no rendered-heights correction or `ui-review.md:154` citation (F-29-V2). |
| F-22-08 is moved to F-29-02 with the reason recorded | **pass (record only)** — `run.json` followUp F-29-02 carries the reason; the audit doc still lists F-22-08 as open rather than deferred. |
| no spacing value changes in this run beyond the state cards it touches | **pass** — `tokens.ts` and `PageFrame.ts` are untouched between f4f5ad2..95a85c5; the CSS diff is the new `.router-state-field` line plus deletion of the inline-empty blocks. |

## 2. Environment and commands

| Fact | Value |
|---|---|
| Instance | fresh `dsh --profile router-test --no-open --port 52352` (pid from `/tmp/r29v/state.json`) |
| Data dir | `DSH_ROUTER_DATA_DIR=/tmp/r29v`, rm -rf'd; `OMLX_*` unset. First boot had **zero** ledger rows |
| Browser | headless Chrome, CDP 9415, fresh profile; `localStorage.routerDevtools="1"` then reload |
| DevTools | 4774 already up with `--dispatch` |
| Seeds | 0 rows at first boot; then 5 rows with the host schema and a host restart (the ledger is read once at startup, `index.js:374`) |
| verify-ui | committed script on ports 52354/9416 (**crash**); verifier-local copy on 52360/9419 (**PASS**) |

```bash
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
rm -rf /tmp/r29v
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/boot.mjs --port 52352 --cdp 9415
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/empty.mjs            # zero-row empty state
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/seed-restart.mjs     # 5 rows, empty gone
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/forced.mjs           # network / 401 / decode + overview
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/overview-390.mjs     # overview 390
$NODE docs/assets/runs/29-states-spacing-hygiene/verify/devtools.mjs         # get_state -> dispatch -> diff_state
$NODE scripts/verify-ui.mjs --run runs/29-states-spacing-hygiene/run.json --port 52354 --cdp 9416   # FAILS (F-29-V1)
```

## 3. The empty state — first boot with zero ledger rows

`fetch('/api/router/health')` answered `{"ledgerRows":0,"policyRev":1}` before
the captures. Routing and Activity render the shared `EvidenceStatus` empty
card **and** the dynamic hint line:

| Tab | Title | Hint (rendered) | Class | Computed style |
|---|---|---|---|---|
| Routing | No routing evidence yet | `policy r1 · 5 gates · ledger 0 rows` | `.router-empty-hint` | "Geist Mono", ui-monospace, monospace · 10px/13px · rgb(119,119,119) · padding-top 2px |
| Activity | No activity evidence yet | `last 24 h · 0 rows · policy r1` | `.router-empty-hint` | same |

All 12 empty-state checks pass at 1440 and 390 (shared card, shared title, hint
present + matching, hint mono 10/13, inside a page frame, five tabs, no page
overflow, nothing clipped): `verify/empty.json` → `checks`.

![Empty Routing at 1440](../../docs/assets/runs/29-states-spacing-hygiene/verify/empty-routing-1440.png)

**Two seeds, identical code.** After seeding 5 rows with the host schema and
restarting the host, the empty state is gone: Routing shows 1 decision + 5 gates
and "verify-29:5"; Activity shows 5 rows ("5 rows · page 1 of 1"), "verify-29:1";
`pageHealth.ledgerRows = 5`. The ready frame is `split` with footer
`snapshot 20:53 · policy r1` — the empty/error frame is `railless` with
`snapshot — · policy —` (F-29-V3).

## 4. Forced failures (CDP Fetch interception)

| Scenario | Interception | Rendered | Recovery |
|---|---|---|---|
| (a) network reject | `Fetch.failRequest` on `*api/router/routing*` | offline notice: tag `offline`, title **No current decision**, "Offline: routing falls back to remote. No edits."; cached routing content stays | **Retry** + Open Engine; reads differently from a decode failure |
| (b) HTTP 401 | `Fetch.fulfillRequest` 401 `{}` | shared error card: **Routing evidence is unavailable**, "Unauthorized — reload the DSH page to restore the browser session." | **Retry** + Open Engine; no Reload DSH |
| (c) 200, wrong body | 200 with the real routing payload and only `evidence.policy.mainModel = 42` | shared error card: authored copy "The host answered but its evidence body did not match the shared schema.", **non-empty mono field line `evidence.policy.mainModel`** | **Reload DSH** + Open Engine; **no Retry**; 390 has no clipping |
| Overview read fails | `Fetch.requestPaused` on `*api/router/overview*` (paused), then `Fetch.failRequest` | first **Reading overview evidence** (shared loading, hairline skeleton), then **Overview evidence is unavailable** / "Cannot reach the router host." | **Retry** re-reads and recovers to the real Overview page |

The shell maps a null status to SM3's **offline** state (cached rows + notice +
Retry), not to the error card — so (a) is retryable, but its card is the offline
notice. That is a designed state, and it reads differently from (c), which is what
Run 26 lacked.

![Decode error at 1440](../../docs/assets/runs/29-states-spacing-hygiene/verify/forced-decode-1440.png)
![Overview error at 1440](../../docs/assets/runs/29-states-spacing-hygiene/verify/overview-error-1440.png)

## 5. State-card spacing (measured, 1440 and 390)

All values are **literals** — there is still no spacing token layer (F-29-01).
`.router-state` has no min-height of its own (`auto`); the dashed
`.router-state-box` renders 36px (34px CSS + 1px border each side); the
`.page-frame` supplies the page min-height.

| State / viewport | `.router-state` rect | padding | gap | max-width | min-height | box | actions gap / pad-top | frame | frame padding / gap / min-height |
|---|---|---|---|---|---|---|---|---|---|
| empty Routing 1440 | 620 × 217 @ (312, 88) | 28 0 8 0 | 8 | 620 | auto | 36 | — | railless | 32 / 28 / 856 |
| empty Activity 1440 | 620 × 217 @ (312, 88) | 28 0 8 0 | 8 | 620 | auto | 36 | — | railless | 32 / 28 / 856 |
| empty Routing 390 | 350 × 235 @ (20, 157) | 28 0 8 0 | 8 | 620 | auto | 36 | — | railless | 20 / 20 / 800 |
| empty Activity 390 | 350 × 235 @ (20, 157) | 28 0 8 0 | 8 | 620 | auto | 36 | — | railless | 20 / 20 / 800 |
| loading Overview 1440 | 620 × 162 | 28 0 8 0 | 8 | 620 | auto | — | — | railless | 32 / 28 / 856 |
| loading Overview 390 | 350 × 162 | 28 0 8 0 | 8 | 620 | auto | — | — | railless | 20 / 20 / 800 |
| error Overview 1440 | 620 × 156 | 28 0 8 0 | 8 | 620 | auto | — | 10 / 2 | railless | 32 / 28 / 856 |
| error Overview 390 | 350 × 156 | 28 0 8 0 | 8 | 620 | auto | — | 10 / 2 | railless | 20 / 20 / 800 |
| error 401 Routing 1440 | 620 × 156 | 28 0 8 0 | 8 | 620 | auto | — | 10 / 2 | railless | 32 / 28 / 856 |
| error decode Routing 1440 | 620 × 177 | 28 0 8 0 | 8 | 620 | auto | — | 10 / 2 | railless | 32 / 28 / 856 |
| error decode Routing 390 | 350 × 195 | 28 0 8 0 | 8 | 620 | auto | — | 10 / 2 | railless | 20 / 20 / 800 |

At 390 every measured state has `documentElement.scrollWidth === clientWidth ===
390` and no element extends past the viewport (`clipped: []` in all captures).
The 620px card becomes 350px inside the 20px gutter; nothing clips.

## 6. DevTools (get_state → dispatch → wait → diff_state)

Session **mx2bla3n-k3** (fresh, app Overview, browser). `get_state` at=3,
editor null. Dispatched `{_tag:"OpenEditor", key:"floorTps", value:"50"}`
(1 applied, `Updated seq 4`), `wait` since 3 settled, `get_state` at=10 →
`{key:"floorTps", draft:"50"}`. `diff_state` seq 4 from 3:

```json
{"instance":0,"path":"/Overview","from":3,"to":4,"changes":[{"kind":"changed","path":["editor"],"before":null,"after":{"key":"floorTps","draft":"50"}}]}
```

DOM cross-check: the editor popover is visible ("Floor × 50 tps Save Cancel") and
the close glyph is visible; captured in `verify/devtools-editor-1440.png` and
`verify/devtools.json`.

## 7. Gates

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` / `tsc -p tsconfig.test.json` | **0 / 0** |
| `scripts/build-client.mjs` | **byte-identical** — sha256 `47fa1a2e…a748d` before and after; 2,322,064 chars |
| `pnpm test` (package.json script) | **366/366 pass, 0 fail**, exit 0 |
| `scripts/run-state.mjs runs/29-states-spacing-hygiene/run.json` | **valid** |
| `scripts/paper-sync.mjs check runs/29-states-spacing-hygiene/run.json` | **paper matches run.json (8 nodes)** |
| `scripts/verify-ui.mjs` (committed) | **FAIL, exit 1** — F-29-V1 |
| `verify-ui` verifier-local copy | **PASS** — 5 ledger rows, no failures, report + 6 captures |

`run.json`'s S3/S4/S6 stage records were still `pending` at HEAD (F-29-V5); I
did not touch the Paper-mapped fields (`stages.*.status`, `agentsReconciled`) so
the 8-node paper-sync gate stays green. The lead must flip the stage rows on
Paper and in `run.json` together.

## 8. Findings

### F-29-V1 — blocking · the committed verify-ui failed-failure sweep crashes; no report

`scripts/verify-ui.mjs:173,175,195` evaluate `(()=>document.body.innerText)`
without the trailing `()`. CDP evaluates the arrow function itself
(`Runtime.evaluate` raw: `{"type":"function","value":{}}`), so `text` is a
function and `text.includes` throws at line 162:

```
TypeError: text.includes is not a function
    at Object.ok (scripts/verify-ui.mjs:162:24)
    at scripts/verify-ui.mjs:196:29
exit 1 — no report.json
```

Repair: append `()` at the two occurrences. With only that change the same
command **PASSES** (port 52360/CDP 9419, 5 ledger rows, `failures: []`, forced
network/401/decode all `ok: true`). The patched report is in
`verify-ui/report.json` with `verify-ui/NOTE.md`; the committed harness remains
broken, so the "verify-ui report attached" acceptance is not met as committed.
Also note the suite never executes `verify-ui.mjs`, so 366/366 did not catch this.

### F-29-V2 — blocking · R-29-02's F-22-05 correction was not made

The required documentation change is absent from f4f5ad2..95a85c5:
`docs/AUDIT-2026-11-29-ui-consistency.md` line 33 still lists
"Three table/row primitives (44/44/52px)" and §F-22-05 (126-131) still calls
`.router-gate` `height 52px`, with no "min-height 44/44/52 — rendered heights
vary (Models 73/53/45/45, Activity 45, Routing 53)" correction and no
`runs/22-ui-consistency-audit/ui-review.md:154` citation. F-22-08's deferral is
recorded only in `run.json` followUps (F-29-02), not in the audit doc. R-29-02
should stay `partial`.

### F-29-V3 — medium · no frame invariance (DEC-29-06 / "not the whole page")

`EvidenceStatus` hardcodes `variant: "railless"` and footer
`"snapshot — · policy —"` for **every** state (`packages/ui/src/EvidencePages.ts:361-365`).
Live, the state therefore swaps the tab's page skeleton:

| Surface | Variant | Footer left |
|---|---|---|
| Routing empty / error | railless | snapshot — · policy — |
| Routing ready (5 rows) | **split** | **snapshot 20:53 · policy r1** |
| Activity empty | railless | snapshot — · policy — |
| Activity ready | split | snapshot 20:53 · policy r1 |
| Overview loading / error | railless | snapshot — · policy — |
| Overview ready | railless | router policy |

The tab row and shell survive (good), but the rail disappears and the footer
degrades to placeholders — a visible fidelity loss vs the deleted inline-empty
footer. DEC-29-06 asked the state to keep the tab's variant + footer; the
component takes no variant/footer props and the frame scene test only counts one
frame + "read-only · five tabs" (`EvidencePages.scene.test.ts:272-290`). Fix:
pass the tab's variant + footer (or mount the card inside the page's own frame).

### F-29-V4 — low · the Reload-DSH branch has no Scene test

`EvidencePages.scene.test.ts:173-186` mounts the decode state with
`retryable: true` and asserts **Retry**. The `retryable === false` →
`Reload DSH`, no-Retry branch is covered only by the live CDP check (and by the
broken verify-ui sweep), so the plan's T3 red/green is not pinned by a test.
Add both branches to the scene (and assert no Retry in the false branch).

### F-29-V5 — low · the run record is stale at HEAD

`run.json` still says `status: in_progress`, S3/S4/S6 `pending`, requirement
`implementation: ["pending — S3"]`, `tests: ["pending — S2B"]`,
`reviews: []`, `paperSync: {status:"pending", nodes:0}`, and DEC-29-08 (named in
the HEAD code commit) is not in `decisions`. Also "all five tabs ... empty"
overstates coverage: Overview has no empty surface, and Models cannot be empty
while a remote catalog is configured. Reconcile at S5/S7; the paper-sync gate
passes only because no mapped field was touched.

## 9. Captures and records

- `verify/{empty,seeded,forced,overview-390}.json`, `verify/devtools.json`,
  `verify/report.json` (consolidated)
- `verify/empty-{routing,activity}-{1440,390}.png`
- `verify/seeded-{routing,activity}-1440.png`
- `verify/forced-{network,http401,decode}-1440.png`, `verify/forced-decode-390.png`
- `verify/overview-{loading,error,recovered}-1440.png`,
  `verify/overview-{loading,error}-390.png`
- `verify/devtools-editor-1440.png`
- `verify-ui/report.json` + `NOTE.md` (verifier-local copy; committed script fails)
- `verify-ui/{routing,activity,engine}-{1440,390}.png`

Limits: Models empty is unreachable in this profile (remote catalog ⇒
`partial`), so the "all five tabs in empty" acceptance cannot be exercised live;
Engine empty was not captured. The verify-ui report is from a patched copy and is
labelled as such. The instance and Chrome were left running only until the
captures were complete.
