# Run 08 — independent review (spec compliance, p-2-0 S1–S5)

- Reviewer: `run8-reviewer-d` (independent: did not write this code)
- Scope: `runs/08-spec-compliance/reviews/reviewer-brief.md` — S1–S5 contracts, endpoints, page regions, tests, live behaviour
- Commit reviewed: `fd9c253` (working tree clean, `git status --porcelain` empty)
- Date: 2026-11-28
- Re-audited: **2026-11-28, post-repair at `2d609f1`** — see [Re-audit after repairs](#re-audit-after-repairs-head-2d609f1).
- Re-audited again: **2026-11-28, `026a01e` + capture set `149bc53`/`c1c3035`** — see [Third pass](#third-pass-after-026a01e-and-the-capture-set-head-c1c3035).
- Final: **2026-11-28, HEAD `49f394d`** — see [Fifth pass — final verdict](#fifth-pass--final-verdict-head-49f394d). **APPROVE**, with P2 follow-ups listed as non-blocking.

## Verdict: **REVISE**

The endpoint contracts are in good shape — all five live surfaces answer with the
required keys, the ETag/304 pair and the If-Match 409 path are real, the 10 s
overview cache is real, and 230/230 tests plus `tsc -p tsconfig.json` pass.

The pages are where the spec is not met. One S1 acceptance path is unusable in
the shipped UI (the global 1–5 shortcut eats the digits the floorTps chip editor
needs), the LIVE/STALE badge is inverted on real data, S1 headroom ignores the
domain's own ceiling rule, S3's "ceiling by context" is not implemented at all,
S5's settings values are accepted and then never used, and the S2/S3/S4 "contract"
fields the run added are dead payload that the pages re-derive differently. No UI
captures exist for this run, so the design half of every requirement is
unevidenced.

| Spec | Verdict | One-line reason |
| --- | --- | --- |
| S1 Overview | **PARTIAL** | endpoint + shapes + ETag/304/cache PASS; LIVE/STALE inverted (P1-2), headroom not the canonical ceiling (P1-3), keyboard breaks the floor chip editor (P0-1) |
| S2 Models | **PASS** (2 × P2) | contract keys live-verified, KPI row / pressure strip / Ttft column render; Ttft column untested |
| S3 Routing | **PARTIAL** | five gates + sources, escapes, contract limits, pinned render; ceiling-by-context missing and the invented 0–1.6× range (P1-4); contract vs page divergence (P1-6) |
| S4 Activity | **PASS** (2 × P2) | contract, filters, KPIs, table, joined record, filter-parity CSV all present and tested; "Decode" is decision latency (P2-13), join can never link (P2-14) |
| S5 Settings | **PARTIAL** | GET/PUT/409/no-policy-write all verified live; pollSeconds/advisory/ledgerDir are stored and never consumed (P1-5); Open Overview not verified in the real panel |

## What I ran

```
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
"$NODE" --experimental-strip-types --test <the 23 files listed in package.json scripts.test>   -> 230/230 pass, 0 fail
"$NODE" node_modules/typescript/bin/tsc -p tsconfig.json                                     -> exit 0 (clean)
```

The brief's test command as written fails in this shell (`bash: node: command not
found` — the inner `$(node -e ...)` substitution needs a PATH `node`); I ran the
explicit list instead and got the same 230/230. That is a brief/tooling defect,
not a code defect (P2-18).

Live verification: separate DSH instance `--profile router-test --port 52185`
(oMLX at `http://127.0.0.1:8000`, token cookie jar), instance killed afterwards.
I also mounted the real page components against the recorded live payloads in
happy-dom (the same harness the repo's own tests use) to see what the page would
render for those payloads. I did **not** run a browser at 1440/390 — see P1-7.

## Live evidence (instance 52185)

| Probe | Result |
| --- | --- |
| `GET /api/router/overview` | 200, keys `ctxBucket,fetchedAt,floorTps,headroom,policy,recent,staleAt`; `headroom {used:0, atFloor:1, engineMax:8}`; `etag "2a811c50"` |
| `GET overview` + `If-None-Match: "2a811c50"` | **304**, `etag` echoed |
| 10 s cache | `POST /api/router/policy {expectedRev:1, patch:{floorTps:45}}` → 200 rev 2; immediate `GET overview` still `floorTps 30 rev 1` (etag "fbd05db5"); after 11 s `floorTps 45 rev 2` (etag "468de4f2") |
| `HEAD overview` / `POST overview` | 200 / **405** |
| `GET /api/router/settings` | 200 `{endpoint:"http://127.0.0.1:8000", ledgerDir:"", pollSeconds:2, advisory:false, version:1}` (no secret) |
| `PUT settings` `if-match: 99` | **409** + current view |
| `PUT settings` `if-match: 1` `{pollSeconds:5,advisory:true}` | 200 `version 2` |
| `PUT settings` same `if-match: 1` again / no If-Match / `pollSeconds:9999` | **409** / **409** / **400** `pollSeconds must be 1..3600` |
| `GET /api/router/models` | view keys `kpis,models,pool,preferredModel,pressure,remoteModels,residents,selected,selectedModel,staleAt`; `pool {models:1,residents:1,remote:2}`, `pressure "ok"` |
| `GET /api/router/routing` | view keys `ceiling,contextBuckets,counts,current,escapes,gates,limits,order,pinned,policy,policyRev`; `order` = 5 gates with sources policy/adapter/adapter/derived/router; `contextBuckets` = 5; `limits {floorTps:30, engineMax:8, memoryMaxBytes:245503266318}` |
| `GET /api/router/activity?range=24h` | view keys `joined,kpis,nextCursor,rows`; `nextCursor null` |
| Any route without the session cookie | **401**, `x-router-auth: connection` (auth is enforced) |
| happy-dom mount of the live payloads | Overview / Models / Routing / Activity all mount; Overview text begins `STALE · showing last known`; Models shows `PRESSURE OK … ENGINE MAX 8` and the Ttft column; Routing shows `Ceiling … pool · 0–61 tps` and `Concurrent 0 active · limit —` |

## Findings

### P0

**P0-1 — The Router page's global 1–5 shortcut swallows the digits the S1 floor chip editor (and the Engine endpoint field) need.**
`RouterPage.ts:314-329` registers `window.addEventListener("keydown", …)` with no
`event.target` guard and no `defaultPrevented` check:

```ts
if (/^[1-5]$/.test(event.key)) { const entry = TABS[Number(event.key) - 1]; if (entry !== undefined) setTab(entry.id) }
```

The S1 floorTps editor is a text input rendered inside the same page
(`Overview.ts:330-334`, `.router-edit-input`), and the Engine endpoint field is
also an `<input>` in the same RouterPage subtree. Keydown is composed and bubbles:
typing `3` in the floor editor switches to the Routing tab and destroys the editor.
That makes two S1 acceptance items (`chips … editing policy` for `floorTps`, and
the Engine connection form) unusable with a keyboard. The commit that added it
(`483f12a`) also added no test for the shortcut, so nothing caught it.
Fix: bail out when `event.defaultPrevented`, when the target is an
`input/textarea/select` or `isContentEditable`, and when an editor is open; add a
test that types a digit into the floor editor and asserts the tab did not change.
(The brief does require 1–5, so keep the shortcut — just scope it.)

### P1

**P1-2 — Overview LIVE/STALE badge is inverted on real data.**
`Overview.ts:218` renders STALE whenever `overview.staleAt !== null`. But
`staleAt` is a *freshness deadline* (`readAt + cacheMaxAgeMs`, `evidence.js:205-207`),
and the domain contract says so explicitly (`packages/domain/src/evidence.ts:15-17`:
"the UI compares it with the envelope `fetchedAt`"). Live payload:
`staleAt 2026-11-28T03:02:00.883Z` vs `fetchedAt 2026-11-28T03:01:52.476Z` — the data
is *fresh*, and the mounted page still rendered **"STALE · showing last known"**.
The only test (`Overview.scene.test.ts:59-74`) passes `staleAt: null`, so it asserts
LIVE for the no-telemetry case and never exercises stale. Fix: `Date.parse(staleAt) <= Date.parse(fetchedAt)`,
and add both cases with a fixed clock.

**P1-3 — S1 `headroom.atFloor` is not the domain's ceiling rule.**
`evidence.js:258-268` computes `ceiling = floor(observedTps / floorTps)` and
`atFloor = min(engineMax, ceiling)`, then the page labels it "slots used"
(`Overview.ts:377-385`). A throughput ratio is not a concurrency slot count, and
the repo already owns the rule: `policy-rules.ts:13 headroomCeiling(contextTokens) -> 1|2|3`
("Longer contexts reduce the number of local slots") — which is used *only* by its
own test (`policy-rules.test.ts:11-16`), nowhere in the host or UI. Live: ctxBucket
`≤8k` (canonical ceiling 3) yet the endpoint says `atFloor: 1`. Fix: derive
`atFloor` from `headroomCeiling(ctxTokens)` clamped by `engineMax` (or rename the
field and stop calling it slots); test both the rule and the projection.

**P1-4 — S3 "ceiling by context" is not implemented; the ceiling card invents a range.**
The acceptance is "five gates + ceiling by context". The Routing page's ceiling
card shows `` `${snapshot.preferredModel ?? "pool"} · 0–${Math.round((snapshot.observedTps ?? 0) * 1.6)} tps` ``
(`EvidencePages.ts:856-859`) — the 1.6 multiplier has no source anywhere in the
repo — and "Concurrency ceiling … active · limit —" (`EvidencePages.ts:870-874`).
`headroomCeiling` is never called, and `view.ceiling` / `view.contextBuckets` are
not read by the page. Live render: "Ceiling … pool · 0–61 tps" (61 = 38 × 1.6).
That contradicts the project's own "never invent a number" note in the same file
(`EvidencePages.ts:20-25`). Fix: render the ceiling from the domain rule (per
context band), or show "not captured" — never a fabricated multiplier.

**P1-5 — S5 settings are accepted and then not used.**
`index.js:372-421`: `settingsSave` validates `pollSeconds`, `advisory`, `ledgerDir`,
stores them in `settingsState`, bumps `version`, and returns them on GET. Nothing
else in the host reads them: the telemetry poll interval is fixed at boot
(`index.js:192-201`), the ledger store is built once, and there is no persistence.
So `PUT {pollSeconds:5, advisory:true}` → 200/version 2 (live) and the behaviour
is unchanged; after a restart the values are back to boot config and `version`
resets to 1. Only `endpoint` has an effect. Fix: wire pollSeconds/advisory/ledgerDir
into their consumers (and persist `version`), or mark them read-only in the page
and in R1c.

**P1-6 — The S2/S3/S4 contract fields are dead payload; the pages re-derive them differently.**
`fda4660` added `pool/models/selected/pressure/staleAt` (`evidence.js:314-338`),
`policy/order/escapes/ceiling/contextBuckets/limits/pinned` (`evidence.js:382-426`) and
`rows/joined/nextCursor` (`evidence.js:429-447`). No UI code reads any of them —
`grep -rn "view\.(order|escapes|ceiling|contextBuckets|limits|pinned)" packages/ui packages/plugin/client`
is empty; the pages read `evidence` and hardcode their own maps. They already disagree:

- *Context bands*: contract = 5 buckets (`≤8k,≤32k,≤128k,≤256k,>256k`, `evidence.js:26-32`)
  counting **all** rows in `(min,max]`; page = 3 bands (`0-8k,8-32k,32k+`, `EvidencePages.ts:737-748`)
  counting only `applied === true` rows in `[min,max)`. A 8 000-token applied row is
  "8-32k" on the page and "≤8k" in the contract.
- *Escapes*: contract = per-gate counts for all five gates; page = three relabelled
  gates plus a hardcoded `["evicted, retried", 0]` (`EvidencePages.ts:779-784`).
- *`staleAt`*: `evidence.staleAt` is the deadline (`readAt+10s`); `view.staleAt` is
  `readAt` itself (`evidence.js:338`) — same name, two meanings, and the documented
  comparison against `fetchedAt` gives "stale" for the view on every read.
- *`rows`*: the full ledger is serialised twice per `/activity` response.

Fix: one source of truth. Either the pages consume the view contract (and the
divergences above are bugs to fix), or the contract fields are dropped and R1c
says the page derives from `evidence`. Do not ship both.

**P1-7 — No UI captures for S1–S5, so the "page" half of every requirement is unevidenced.**
`run.json` lists `planned: docs/assets/runs/08-spec-compliance/ui/r-08-0N-{1440,390}.png`
for R-08-01…R-08-05. `docs/assets/runs/08-spec-compliance/` contains only
`decisions/`; there is no `ui/` directory. Nothing in the run shows the pages
running in the host at 1440/390, and nothing compares them with the p-2-0
artboards. My happy-dom mount is code-level evidence, not acceptance evidence.
This is a collection/DoR gap, not a code defect: either produce the captures or
write an explicit scope cut in S5 with an approver.

### P2

**P2-8 — The 10 s cache has no test.** `evidence.test.js:612-630` asserts ETag + 304
only. The cache window (which I verified live) is untested; a regression to
"no cache" or "cache forever" would pass.

**P2-9 — `RouterPage.ts` (header, tabs, keyboard, settings popover, Open Overview
listener, policy-failure listener) has no tests at all.** S1 lists "header
(breadcrumb, title)" and "Cmd+R and 1-5" as acceptance; neither is asserted
anywhere (`mount.test.ts` only mounts the page content). This is why P0-1 slipped
through.

**P2-10 — S3 contract `ceiling` and `contextBuckets` are untested.**
`evidence.test.js:213-237` asserts `order`, `escapes`, `limits`, `policy`, `pinned`;
the two fields the brief names explicitly (`ceiling`, `contextBuckets`) are only
observed live.

**P2-11 — S2 Ttft column is untested.** The header exists (`EvidencePages.ts:657`)
and every cell is hardcoded `"—"` (`EvidencePages.ts:683`); no scene test asserts
it. Given the brief's wording ("— because oMLX exposes none") a test that the
column is present and cell-wise dash is cheap and would lock the intent.

**P2-12 — Chip write failures are only half-surfaced.** `CommittedScope`
(`Overview.ts:138-150`) fires the POST, ignores the response, and bumps `rev`
optimistically: a 409 leaves the sentence showing the value the server refused and
the client's `rev` permanently ahead. `SaveEditor` (`Overview.ts:155-192`) treats
*any* `!ok` as a conflict — the copy says "Policy changed elsewhere" even for a
400 — and leaves the invalid draft in the model (e.g. `floorTps: NaN` renders
"NaN TPS FLOOR"). Client-side validate + distinguish 400/409 + refetch on failure.

**P2-13 — S4 "Decode" is the router decision latency.** `EvidencePages.ts:1053`
renders `${Math.round(selected.latencyMs)} ms` under the label "Decode";
`latencyMs` is measured around the decision itself (`routing.js:331`), and the KPI
directly above says "P50 decode — not captured" (`EvidencePages.ts:1090`). Two
lines of the same page disagree about whether decode time exists. Also
`activityKpis.medianDecisionMs` is computed and never rendered.

**P2-14 — The oMLX join can never link in production.** `omlxRequestId` is only
taken from a caller of `decide` (`routing.js:340`); `route-application.js` never sets
it, so every production row is `null` and the joined record always reads
"oMLX join → join missing". The badge is honest, but S4's "joined record" is
permanently degraded; either wire a producer or record it as a limitation in R1c.

**P2-15 — `nextCursor` advertises pagination that does not exist.** `evidence.js:433`
always returns `null`, while the page pages client-side at 5 rows
(`ACTIVITY_PAGE_SIZE`) over the whole ledger. Drop the field or implement it.

**P2-16 — `version` is in-memory only.** After a restart the server is at version 1
while a client may hold 2 → permanent 409 until reload. The page reloads on mount
so impact is low; document it or persist it (see P1-5).

**P2-17 — `atFloor` / `slots` wording.** Even after P1-3, the Overview prints
"0 of N slots used · engine max 8" where `used` is `activeRequests` and `N` came
from tps math; the two numbers are not commensurable. One wording/plumbing pass.

**P2-18 — Run-state drift and brief tooling.** `run.json` still says S3-2 and S3-4
`pending`, S4/S5/S6/S7 `pending`, while the evidence list claims those commits and
live probes; `requirements[0/1].status` is `partial` while the notes say the work
is done. `reviews[0]` is still `verdict: pending` with `reviewer: run8-reviewer`.
Also the brief's test command needs a PATH `node` to expand its own
`$(node -e …)`. Reconcile before closeout; see the R6b note below.

## What holds up (credit where due)

- Endpoints: all five contracts answer with the required keys live, auth is
  enforced (401 without the cookie, `x-router-auth: connection`), `POST overview`
  is 405, `HEAD` keeps headers and drops the body.
- ETag/304 + 10 s cache are real and behave exactly as spec'd (proved by the
  policy-write/11-second probe above).
- S5 If-Match/409/400 are correct, the 409 body is the current view (which the
  page uses to recover), and the settings page genuinely never writes policy
  (`grep api/router/policy packages/plugin/client/index.ts` → none; it reads
  `/overview` for the read-only policy summary).
- S2 and S4 pages render their required regions from live payloads, and S4's CSV
  export is the filtered set (`activityCsv(rows)`, unit-tested), not the page.
- 230/230 tests, clean `tsc -p tsconfig.json`, working tree clean, every commit
  cited in run.json exists.
- The committed client bundle `packages/plugin/client/index.js` is in sync with
  the current TS for these changes (badge at line 46044, settings page at 48265+),
  so the shipped surface is the reviewed one.

## Fix list (ordered)

1. **P0-1** Guard the 1–5 handler against inputs/contenteditable/editor-open + test. (S1)
2. **P1-2** Fix the LIVE/STALE comparison (`staleAt` vs `fetchedAt`) + two scene cases. (S1)
3. **P1-3** Derive `atFloor` from `headroomCeiling` (or rename it), and use the rule in the page copy + tests. (S1)
4. **P1-4** Implement ceiling-by-context on Routing (or "not captured"); delete the 1.6× range. (S3)
5. **P1-5** Wire or read-only `pollSeconds`/`advisory`/`ledgerDir`; persist `version`. (S5)
6. **P1-6** Pick one source of truth for the S2/S3/S4 contracts and align band/escape/staleAt semantics. (S2/S3/S4)
7. **P1-7** Capture S1–S5 at 1440/390 in the running host (or record the scope cut with an approver). (Evidence)
8. **P2-8…P2-17** Test gaps (cache, RouterPage/keyboard, ceiling/contextBuckets, Ttft), chip failure handling, decode label, nextCursor, join producer, wording.
9. **P2-18** Reconcile run.json stage/requirement/review state before S7.

## R6b note for the lead

- This review is independent (`run8-reviewer-d`). Record it as its own register
  row with verdict **REVISE** at commit `fd9c253`; do not fold it into REV-08-01,
  which was a lead self-audit (its `repairs` entry `fda4660` is what created the
  dead-payload problem described in P1-6).
- The run cannot leave Review on this verdict, and Erik's approval still gates Done.

---

## Re-audit after repairs (HEAD `2d609f1`)

Re-audit by `run8-reviewer-d` (independent). Commits reviewed: `cbd2d2b`
(keyboard guard, stale deadline, context slots, contract-driven bands/escapes,
live pollSeconds), `34d84db` (models `staleAt`), `2d609f1` (run.json bookkeeping).
The round-1 sections above stay as written; this section supersedes the verdict.

### Verdict after repairs: **REVISE (narrow)**

Five of the seven blockers are genuinely fixed and I verified them live. Two
must-fix items remain (one new code regression from the repair itself, one
evidence gap), plus the acknowledged inert settings fields and the test debt.
Nothing here is architectural — this is close.

### Re-audit method

```
"$NODE" --experimental-strip-types --test <23 configured files>   -> 231/231 pass, 0 fail
"$NODE" node_modules/typescript/bin/tsc -p tsconfig.json         -> exit 0 (clean)
```

Live instance `--profile router-test --port 52186` (oMLX 127.0.0.1:8000), killed
afterwards; plus happy-dom mounts of the Overview and Routing pages against the
recorded live payloads.

### Per-finding status

| Round-1 finding | Status | Evidence |
| --- | --- | --- |
| **P0-1** keyboard eats digits | **FIXED** (inspection + shipped bundle) | `RouterPage.ts:315-331` adds `isTyping` (INPUT/TEXTAREA/SELECT/contentEditable) before both branches; built bundle in sync (`client/index.js:48062-48069`). No test — REV-2-05. |
| **P1-2** LIVE/STALE inverted | **FIXED, verified both directions** | `Overview.ts:207-213` compares parsed `fetchedAt > staleAt`; schema gained optional `fetchedAt` (`Overview.ts:111`). Instance 52186: `fetchedAt 03:10:11.564Z < staleAt 03:10:20.248Z` → page renders **LIVE**; synthetic past deadline → **STALE · showing last known**; `staleAt:null` → LIVE. Test added, LIVE branch only — REV-2-06. |
| **P1-3** `atFloor` not the ceiling rule | **FIXED, live-verified** | `evidence.js` `headroomCeiling(ctxTokens)`; overview `headroom {used:0, atFloor:3, engineMax:8}` for ctxBucket `≤8k`; page prints "0 of 3 slots used · engine max 8". Caveats REV-2-07/08. |
| **P1-4** S3 ceiling by context | **FIXED, live-verified** | `routing.view.ceiling {model:null, observedTps:38, active:0, waiting:0, slots:3, contextBucket:"≤8k"}`; page renders "Ceiling … pool · 3 slots"; context bands now the 5 contract labels ("≤8k … >256k", "N decisions"); escapes now the 5 gate names and the invented "evicted, retried 0" is gone. New branches untested — REV-2-09. |
| **P1-5** S5 settings inert | **PARTIAL (pollSeconds fixed)** | `index.js:192-208` setTimeout scheduler + reschedule in `settingsSave` (`index.js:420-423`). Live: PUT `pollSeconds:60` → telemetry `readAt` frozen over 3 s; PUT `pollSeconds:1` → `readAt` advanced over 2.6 s; `version` 1→2→3→4. `advisory`/`ledgerDir` still inert — REV-2-03. |
| **P1-6** contract fields dead | **MOSTLY FIXED** | Routing consumes `view.ceiling/contextBuckets/escapes`; Activity consumes `view.rows` (`EvidencePages.ts:1055`). Models page still reads only the legacy fields — REV-2-04. |
| **P1-7** no UI captures | **OPEN** | still no `docs/assets/runs/08-spec-compliance/ui/` — REV-2-02. |
| **P2** `staleAt` contract | **REGRESSED** | the fix reads the wrong path and now always yields `null` — REV-2-01. |

### New / remaining findings

**REV-2-01 (P1, new regression) — `models.view.staleAt` is now permanently `null`.**
`34d84db` changed `evidence.js:355` to `staleAt: isoFromValue(model.telemetry.staleAt)`,
but the deadline is on the evidence envelope, not inside `telemetry`
(`evidence()` builds `{staleAt: telemetry.staleAt, telemetry: {snapshot, error, readAt}}`,
`evidence.js:240`). So the lookup is always `undefined`. Live instance 52186:
`view.staleAt = null` while `evidence.staleAt = "2026-11-28T03:10:20.248Z"` — the
field is worse than before (it used to carry `readAt`). It passes because
`evidence.test.js:203` was relaxed to `null || typeof === "string"`.
Fix: `isoFromValue(model.staleAt)`, and assert
`models.view.staleAt === models.evidence.staleAt` instead of the null-or-string check.

**REV-2-02 (P1, unchanged P1-7) — no UI captures at 1440/390.**
`docs/assets/runs/08-spec-compliance/` still holds only `decisions/`. The "page"
half of S1–S5 has no acceptance evidence yet; my happy-dom mounts are code-level.
Produce the captures in the running host (or record an approved scope cut in S5).

**REV-2-03 (P1 remnant) — `advisory` and `ledgerDir` are still accepted and inert.**
`grep` shows both only stored and echoed back (`index.js:388, 390, 412, 429`);
nothing consumes them, and `advisory` has no effect on policy or routing. Since
`pollSeconds` is now live, a settings row that looks identical but does nothing is
worse, not better. Wire them (advisory → policy `advisoryModel` handling; ledgerDir →
the ledger store) or render them read-only.

**REV-2-04 (P2) — Models page still ignores its contract fields.** `pool`,
`models[]`, `selected`, `pressure` are still returned but unread by `ModelsPage`
(it renders from `view.residents`/`view.remoteModels`/`view.kpis`). Lower risk than
before (values agree for the live data) but the S2 contract is still two
implementations. Either wire the page or drop the fields.

**REV-2-05 (P2) — the P0 keyboard fix has no test.** `RouterPage.ts` is still
untested end to end; a regression of the guard would be silent again. A test that
dispatches `keydown` on an `input` and asserts the tab did not change is cheap
(and would need react-dom or a small extracted `isTyping` helper — extracting it
also makes the guard testable without a DOM renderer).

**REV-2-06 (P2) — only the LIVE branch of the badge is tested.** The new scene
test covers a fresh `staleAt`; the branch that was broken (fetchedAt past the
deadline) is still untested. Add the STALE case and the `staleAt:null` case.

**REV-2-07 (P2) — slots are no longer clamped by `engineMax`.** `atFloor =
headroomCeiling(ctxTokens)` (∈ {1,2,3}) ignores `engineMax`; the line still reads
"… · engine max N". On this engine (8) it is harmless, but a 1–2-slot engine would
print more slots than the engine has. Clamp (`Math.min(atFloor, engineMax)`) or
separate the two words. Also: with no telemetry at all the page now claims
"0 of 3 slots used" (previously `atFloor` was null) — say "capacity" so 0-used is
not read as measured.

**REV-2-08 (P2) — `headroomCeiling` is duplicated.** `evidence.js` ports the rule
(`≤32 000 → 3, ≤128 000 → 2, else 1`) rather than importing/deriving it from the
shared domain module; nothing asserts the two stay equal. A one-line parity test
(or a shared constant) removes the drift risk.

**REV-2-09 (P2) — the new contract-driven routing branches are untested.**
`evidence.fixtures.ts` routing views carry no `contextBuckets`/`ceiling`/`escapes`,
so `EvidencePages.scene.test.ts` exercises only the fallback path; the live path I
verified by hand has no test.

**REV-2-10 (P2, unchanged) — cache, RouterPage/keyboard, Ttft column, chip
409/400 handling** still have no tests (round-1 P2-8/9/10/12).

**REV-2-11 (P2, unchanged) — S4 "Decode" is decision latency, the oMLX join can
never link, `nextCursor` is always null** (round-1 P2-13/14/15).

### Fix list (after repairs)

1. **REV-2-01** `isoFromValue(model.staleAt)` + assert equality with `evidence.staleAt`. (1 line + 1 assertion)
2. **REV-2-02** Capture S1–S5 at 1440/390 in the running host (or an approved scope cut).
3. **REV-2-03** Wire or read-only `advisory`/`ledgerDir`.
4. **REV-2-05/06/09/10** The test debt: keyboard guard, STALE badge branch, contract routing branches, cache window, Ttft, chip errors.
5. **REV-2-04/07/08/11** Contract consolidation, slot clamp/wording, rule parity, decode/join/cursor labels.

### R6b note

`2d609f1` records REV-08-02 (verdict REVISE, commit `fd9c253`) and the repair
commits accurately. Add this re-audit as its own register row (same reviewer,
commit `2d609f1`, verdict **REVISE**, open items REV-2-01/02/03) rather than editing
REV-08-02 in place, and do not mark the run Done before Erik's approval.


---

## Third pass — after `026a01e` and the capture set (HEAD `c1c3035`)

Re-audit by `run8-reviewer-d`. Commits reviewed: `026a01e` (models `staleAt` from the
envelope, settings read-only fields), `149bc53` (PNG captures), `c1c3035`/notes.
**Verdict: REVISE (narrow)** — one live UI defect plus capture completion;
everything I previously flagged as a code defect is now fixed.

### Verified this round

| Item | Status | Evidence |
| --- | --- | --- |
| **REV-2-01** `models.view.staleAt` | **FIXED, live-verified** | `evidence.js:355` now reads `model.staleAt`; instance 52188: `view.staleAt == evidence.staleAt == "2026-11-28T03:17:56.100Z"` (= `readAt` 03:17:46.100Z + 10 s). Test now asserts equality (`evidence.test.js:203`), not null-or-string. |
| **REV-2-03** `ledgerDir`/`advisory` | **ADDRESSED (read-only)** | Live CDP inspection of DSH Settings → Router: "Ledger directory (stored only)" `disabled` (opacity 0.6, placeholder "in-memory (stored only — not used by the host yet)"), "Poll interval (s)" editable = 2, "Advisory (stored only)" `disabled`, Policy (read-only) summary + "Open Overview". Honest and safe; the inertness stays a written limitation. |
| **REV-2-02** captures | **PARTIAL** | 8 PNGs present; S1/S2 evidenced at both widths, S3/S4 only as empty states, S5 missing (audit below). |
| Suite | clean | 231/231 pass, 0 fail; `tsc -p tsconfig.json` exit 0. |

### Capture audit (read_image; 1440×900 and 390×844 confirmed)

| Capture | Judgment |
| --- | --- |
| `overview-1440.png` | **Evidences S1**: shell breadcrumb "DSH / Router", title + subtitle, five tabs (Overview active), healthy status, Refresh + gear, LIVE badge, the four statement chips, floor bar with "30 TPS FLOOR", headroom "0 of 3 slots used · engine max 8", "No calls yet". |
| `overview-390.png` | **Evidences S1 at 390**: same regions, tabs wrap, sidebar collapses to the hamburger, floor bar and headroom intact. |
| `models-1440.png` | **Evidences S2**: KPI row (Pool 1 of 3 · Memory 15.6/227.9 · Concurrent 0 of — · Evicted —), pressure strip (PRESSURE OK · HEADROOM 93% · ACTIVE 0 · WAITING 0 · ENGINE MAX 8), table with the Ttft column, detail panel, footer. |
| `models-390.png` | **Evidences S2 at 390**: KPI 2×2 grid, wrapped pressure strip, collapsed mobile rows, detail below. |
| `routing-1440/390.png` | **Empty state only** — "No routing evidence yet". The S3 regions (five gates with sources, escapes, ceiling, context bands, contract limits, pinned) are **not evidenced**. |
| `activity-1440/390.png` | **Empty state only** — "No activity evidence yet". Filters, KPIs, table, joined record and CSV are **not evidenced**. |
| Settings | **No capture in the repo** (I verified the section live; see REV-2-03). |

### New finding

**REV-3-01 (P1) — the three S1 policy chips render white-on-white; the values are invisible.**
`overview-1440.png` and `overview-390.png` show "Main agents can use [ ]",
"The minimum local speed is [ ]" and "Main model is [ ]" as empty bordered boxes with
only the caret. CDP inspection of a live instance (52188) proves the DOM is correct —
text nodes `"remote models only"`, `"30 tps"`, `"deepseek-v4-pro"` — but
`getComputedStyle(chip).color = rgb(255,255,255)` on a white card, so the glyphs are
painted white. The chip's inline style (`Overview.ts:225-234`) sets no `color`; the
DSH shell styles bare `button`s for its dark chrome, and the chip is the only
statement control that does not set one (the ui-select chip sets
`color: "inherit"` at `Overview.ts:251` and renders correctly). Consequences: the S1
acceptance "chips for … editing policy" displays no current value, and it is a
WCAG 1.4.3 contrast failure. Fix: add `color: "#111111"` (or `inherit`) to that
button's style and audit any other chrome-less `h.button` in the Overview the same
way; then re-capture 1440/390. This is exactly the class of defect the live
capture was needed to find — the happy-dom mounts and `textContent` assertions
cannot see paint colour.

### Remaining

**REV-3-02 (P1) — finish the capture set: populated Routing/Activity and the
Settings section.** S3/S4 need at least the 1440 capture with data; one ledger row
is enough. In the isolated instance, enable auto-routing for a session and drive
one turn, or have an agent in that instance call the `router_route` tool, then
capture Routing and Activity. Add `settings-router-1440.png` (and 390) — the
section renders correctly today (verified live).

**REV-3-03 (P2) — the test debt from REV-2-05/06/09/10 is unchanged:** keyboard
guard, badge STALE branch, contract-driven routing branches (fixtures still carry
no `contextBuckets`/`ceiling`/`escapes`), 10 s cache window, Ttft column, chip
400/409 handling.

**REV-3-04 (P2) — slots are not clamped by `engineMax`** (`atFloor` is 1–3
regardless), and with no telemetry the page reads "0 of 3 slots used" as if
measured. Clamp or re-word.

**REV-3-05 (P2) — the `headroomCeiling` port has no parity test** against
`policy-rules.ts`.

**REV-3-06 (P2) — unchanged S4 labels/limits:** "Decode" is decision latency, the
oMLX join can never link, `nextCursor` is always null, Models page still ignores its
contract fields.

**REV-3-07 (P2) — bookkeeping.** The capture commit is `149bc53` (+ `c1c3035` record);
`4ef5b0e` is not an object in this repo (`git cat-file -t 4ef5b0e` → "Not a valid
object name"), so do not cite it in S3/S6. `run.json` requirements still list
`planned: docs/assets/runs/08-spec-compliance/ui/r-08-0N-{1440,390}.png`, which are
not the files that exist — point them at the real names (and at the new S3/S4/S5
captures once produced).

### Fix list (third pass)

1. **REV-3-01** chip `color` (one line) + re-capture overview 1440/390. Blocks S1 acceptance.
2. **REV-3-02** populated Routing/Activity captures + Settings section capture.
3. **REV-3-03/04/05/06/07** test debt, slot clamp/wording, rule parity, S4 labels, paths/hashes.

### R6b note

Record this pass as its own row (same reviewer, `026a01e` + `149bc53`, verdict
**REVISE**, open REV-3-01/02). REV-08-03 as recorded is accurate for the previous
round; do not rewrite it.


---

## Fourth pass — after `d4701c7` / `8627aa7` (HEAD `322ce85`)

**Verdict: REVISE — REV-3-02 is the only outstanding blocker.** No new code defects.

1. **Chip contrast — FIXED.** `Overview.ts:237` (and the bundle at
   `client/index.js:46052`) now sets `color: "#111111"` on the non-editable chip.
   Refreshed `overview-1440.png` / `overview-390.png` (read_image, 1440×900 and
   390×844) show "remote models only", "30 tps" and "deepseek-v4-pro" in dark text on
   white, readable at both widths. REV-3-01 closed.
2. **New tests — 233/233 pass, `tsc -p tsconfig.json` exit 0.** Judgment:
   - `keys.test.ts` is real and useful: it pins `isTypingTarget` for
     INPUT/TEXTAREA/SELECT/contentEditable plus null/undefined/{}/BUTTON/DIV, the
     predicate is extracted (`keys.ts`) and wired at `RouterPage.ts:320`, and it is in
     the `scripts.test` list. It tests the predicate, not that the handler changes
     tabs — acceptable for the regression class.
   - `Locator.text("Ttft")` is minimal but real: the column header is now asserted.
   - The "409 conflict note" scene test is **mislabelled**: it injects
     `policyError` as a prop and asserts the note renders. It never simulates a 409
     or the `router:policy-save-failed` event, so the conflict flow (dispatch →
     RouterPage sets `policyError` → note) is still untested. Rename it to what it
     tests, or mock `fetch` in `SaveEditor` and assert the note appears after a 409.
3. **REV-3-02 remains the only blocker** — populated Routing/Activity captures and
   the committed S5 Settings capture:
   - *Settings capture:* the automation failed because the sidebar's "Router" entry
     matches first and navigates away. Open the account menu → "Settings ⌥⌘," → click
     the `Router` nav cell **inside `[role=dialog]`**. My CDP walk rendered it
     correctly: Endpoint editable, "Ledger directory (stored only)" disabled
     (opacity 0.6), "Poll interval (s)" = 2, "Advisory (stored only)" disabled,
     Policy (read-only) + "Open Overview".
   - *Populated Routing/Activity:* one ledger row is enough — in the isolated
     instance enable auto-routing for a session and drive one turn, or have an agent
     there call `router_route`, then capture 1440 (390 optional for these two).
4. **Still open P2s (unchanged):** badge STALE branch, contract-driven routing
   branches (fixtures still carry no `contextBuckets`/`ceiling`/`escapes`), 10 s cache,
   chip 400/409 flow, slots not clamped by `engineMax` and the "0 of N slots used"
   wording, `headroomCeiling` parity, S4 decode/join/`nextCursor`, and `run.json`
   requirements still listing `planned:` capture paths instead of the real files.

**Condition for APPROVE from the review side:** the two capture families exist
(populated Routing/Activity at 1440; Settings at 1440, 390 optional) and no new
live defect appears in them. Erik's approval still gates Done.


---

## Fifth pass — final verdict (HEAD `49f394d`)

Re-audit by `run8-reviewer-d` of commits `1e997c1` (S5 Settings 1440), `40ae099`
(Settings 390 reflow + populated Routing/Activity), `49f394d` (record). Tree clean;
233/233 tests and `tsc -p tsconfig.json` still clean as of the previous pass.

### Verdict: **APPROVE**

All ten captures were inspected with read_image and every S1–S5 acceptance region is
now evidenced live, at both widths where the item needs it.

| Spec | Capture evidence (live instance 52193/52187, real DSH shell) | Verdict |
| --- | --- | --- |
| **S1 Overview** | `overview-1440/390`: breadcrumb "DSH / Router", title + subtitle, tabs, healthy, LIVE, four chips now readable ("local and remote models", "remote models only", "30 tps", "deepseek-v4-pro"), floor bar "30 TPS FLOOR", "0 of 3 slots used · engine max 8", "No calls yet". | **PASS** |
| **S2 Models** | `models-1440/390`: KPI row, pressure strip (PRESSURE OK · HEADROOM 93% · ACTIVE/WAITING · ENGINE MAX 8), table with the Ttft column, detail panel; 390 collapses to KPI 2×2 + mobile rows + detail below. | **PASS** |
| **S3 Routing** | `routing-1440/390` **populated** (3 ledger rows): current decision "Remote · deepseek-flash · 38 tps pool" with APPLIED, five-step stepper, decision order with all five gates and sources policy/adapter/adapter/derived/router, "Escapes · 3 of 3 · 100%", Ceiling "pool · 3 slots", five contract context bands, Concurrency ceiling, "Contract limits" (Concurrent 8 · Memory guard 228 GB · Floor 30 tps). `Pinned` is below the 900 px fold at 1440 (covered by the scene test, not by a capture). | **PASS** |
| **S4 Activity** | `activity-1440/390` **populated** (3 rows): filters (Last 24 h / All decisions / All gates), "3 rows" + csv, KPIs (Requests 3 · Remote 100% · Tokens 0 · P50 decode — · Evictions —), ledger table with one deferred row, joined record with Queue/Prefill/Decode/Outcome/oMLX join missing. | **PASS** |
| **S5 Settings** | `settings-router-1440/390`: real DSH Settings dialog, Router section: Endpoint editable, "Ledger directory (stored only)" disabled, Poll interval 2, "Advisory (stored only)" disabled, Save/Reset, Policy (read-only) summary, Open Overview. | **PASS** |

Functional correctness is backed by the earlier live probes in this report (ETag/304,
10 s cache, settings If-Match 409/400, pollSeconds rescheduling, `atFloor` from the
context rule, ceiling slots, `view.staleAt == evidence.staleAt`) and by 233/233 tests.

### Non-blocking follow-ups (P2, to fix and record, not to hold Done)

1. **Joined-record rows have no label/value separation** — visible in
   `activity-1440.png`: "Queuescope · remote", "Prefillnot captured",
   "Decode18 ms · deepseek-flash", "Outcomeapplied", "oMLX joinjoin missing", and
   "OPEN DECISION →" stacks over three lines. Cause: the markup emits
   `.router-record-row` / `.router-record-label`
   (`EvidencePages.ts:1186-1187`) but the stylesheet defines only
   `.router-record`, `-head`, `-body` (`EvidencePages.ts:138-140`). The five
   fields render, so the acceptance item is met; the pairing is not legible. Fix:
   `display:flex; align-items:baseline; justify-content:space-between; gap:12px` on
   the row, a muted uppercase label, and `flex-wrap:wrap` on the head. Worth doing
   before canonical promotion (p-2-0/p-4-0) and/or explaining on R7c.
2. Contract-driven routing branches, badge STALE branch and the 10 s cache window
   are still untested (fixtures carry no `contextBuckets`/`ceiling`/`escapes`).
3. The "409 conflict note" scene test is a prop-render test, not the conflict flow
   (rename it or mock `fetch` in `SaveEditor`).
4. Slots are not clamped by `engineMax`; "0 of N slots used" reads as measured when
   telemetry is absent.
5. `headroomCeiling` is ported into `evidence.js` without a parity test against
   `policy-rules.ts`.
6. S4 copy/limits: "Decode" is decision latency, the oMLX join can never link,
   `nextCursor` is always null, Models page does not read its contract fields.
7. Context bands count `(min, max]` so 0-token rows land in no band ("—" beside
   3 decisions) — label it "context reported" or switch to `[min, max)`.
8. Bookkeeping: `run.json` requirements still list `planned:` capture paths that do
   not match the committed filenames; cite `149bc53`/`40ae099` (not `4ef5b0e`,
   which is not an object in this repo).

### R6b note

Record this pass as its own row (reviewer `run8-reviewer-d`, commit `49f394d`,
verdict **APPROVE**, follow-ups above). Approval covers the review only — Erik's
explicit approval is still required before the run moves to Done, and the P2 list
should be written into S5 follow-ups rather than parked silently.

