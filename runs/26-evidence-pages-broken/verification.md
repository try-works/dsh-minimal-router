# Run 26 verification — 26-evidence-pages-broken (T-031)

Verifier: **ver26**, independent subagent (not the author, not the lead)
Date: 2026-11-29 (Asia/Shanghai)
Commit under verification: **7b011fc** (HEAD). Fix commit: **22d3503**
(`fix(run26): upgrade a pre-Run-23 host payload at the client boundary`).
Scope: R-26-01, DEC-26-01, E-26-01…06, plus the two claims in the S6 brief:
the three tabs render with seeded content at 1440, and the pre-Run-23
`evidence.policy.mainModel` label string is upgraded at the client decode
boundary rather than rejected.

No product code was changed by this verification. The only tracked additions
are this file, `evidence/verification/` (6 captures + 12 data/record files) and
the run.json `verification` + `E-26-07` record.

**Follow-up round (2026-11-29, at the lead's request).** F-26V-01 was decided
and recorded as **DEC-26-02** (keep the engine-save helper as dormant
protection; Run 26 is GET-only in the live app) with an S5 scope note, and the
limits of this verification now also live in
`run.json verification.limits` so the JSON alone cannot be over-read. No
product code changed in this round, so no rebuild or suite re-run was needed.

## 1. Environment and commands (separate from the author's and the lead's)

    rm -rf /tmp/r26v
    mkdir -p /tmp/r26v/ledger
    node /tmp/r26v-verify/seed-ledger.mjs                # 4 rows, see below
    env -u OMLX_API_KEY -u OMLX_BASE_URL \
        -u DSH_ROUTER_OMLX_API_KEY -u DSH_ROUTER_OMLX_URL \
        DSH_ROUTER_DATA_DIR=/tmp/r26v \
        "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
        --profile router-test --no-open --port 52294
    # dsh web: http://127.0.0.1:52294/?token=…   (token redacted)

    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
      --remote-debugging-port=9366 --user-data-dir=/tmp/cdp-r26v --no-first-run about:blank

- Own data dir, own port (52294), own Chrome profile (/tmp/cdp-r26v) and CDP
  port (9366). The lead's instance (49163), the desktop process and the
  author's 52292/52293/9364 were not touched.
- `OMLX_*` unset: the engine's telemetry read fails against the default
  `http://127.0.0.1:8000`, which is why Engine shows `unreachable` and 0
  models. That is the real state of this host, not an empty state.
- Seeded ledger (`/tmp/r26v/ledger/ledger.jsonl`, 4 rows, all decode with
  `decodeLedgerRow` → 0 bad):

  | id | decision | model | gate | policyRev | latencyMs | applied |
  |---|---|---|---|---|---|---|
  | l-r26v-1 | local | deepseek-flash | floor | 2 | 812 | true |
  | l-r26v-2 | remote | deepseek-v4-pro | floor | 2 | 135 | true |
  | l-r26v-3 | local | deepseek-flash | residency | 2 | 640 | true |
  | l-r26v-4 | remote | deepseek-v4-pro | scope | 2 | 210 | false (deferred) |

  The app loads them at boot from `<dataDir>/ledger/ledger.jsonl`
  (`packages/plugin/lib/index.js:332,368`), so these are the same rows the
  evidence routes serve, not a mocked API.
- All page work was done through CDP (`Page.navigate`, `Runtime.evaluate`,
  `Page.captureScreenshot`), never a preview harness.

## 2. HEAD: Routing, Activity and Engine at 1440 with real content

Driver: `node /tmp/r26v-verify/capture.mjs <token-url> /tmp/r26v-verify/out`
(one CDP session: 1440x900, dsf 1, open Router, click each tab, screenshot,
read the tab wrapper and the live API body).

Viewport reported by the page: `[1440, 900, 1]`. Router opened from the
sidebar. All three wrappers visible; **no** "did not match the shared schema"
text and no error state anywhere; 0 console errors/warnings.

| tab | wrapper text | API body | shell health | capture |
|---|---|---|---|---|
| Routing | 888 chars: "Current decision / req-r26v-4 / Remote · deepseek-v4-pro / DEFERRED", gate ladder 1–5, "Escapes · 2 of 4 · 50%", context bands | 200, 3,541 B | healthy | `evidence/verification/routing-1440.png` (1440x900) |
| Activity | 933 chars: "4 rows", "Ran locally 50% 2 of 4", "Remote 50% 2 of 4", "Tokens 180k", the four request rows and the joined-record panel | 200, 4,119 B | healthy | `evidence/verification/activity-1440.png` (1440x900) |
| Engine | 467 chars: "Adapter / CURRENT · oMLX 0.8.3", oMLX/mtplx/mlx-serve chips, "Connection / bearer auth · config", "Models / 0 resident" | 200, 3,029 B | healthy | `evidence/verification/engine-1440.png` (1440x900) |

The only notices are the designed `partial` banner on Routing
("Adapter metrics unavailable — Gates and decisions render; adapter metrics are
missing") and Engine's `failed · oMLX <backend>/admin/api/stats request failed:
fetch failed`, both caused by the deliberately unset backend. They are not the
schema error and do not replace the content. API bodies are committed as
`evidence/verification/api-{routing,activity,engine}.json`.

## 3. Legacy payload: pre-Run-23 label string → upgraded at the client boundary

### 3.1 Method (stated explicitly)

This was **not** a second booted old-host process. I replayed the
pre-Run-23 frame at the wire boundary the client actually reads: CDP
`Fetch.enable` at the Response stage on the live instance, take the real
`/api/router/{routing,activity,engine}` body, set
`evidence.policy.mainModel = "deepseek-v4-pro"` (the value the old host
sends), add a visible marker, and `Fetch.fulfillRequest` it back to the page.
Then the shell's own Refresh triggers `fetchEvidence`, whose
`decodeEvidencePayload` must accept and render it. The old host shape itself
was confirmed independently from source: at c035335 `initialPolicy()` has
`mainModel: "deepseek-v4-pro"` (a string) and `evidence()` returns
`policy: readPolicy()`; at HEAD `initialPolicy()` is `null` and the struct
is required. The author's real pre-Run-23 bodies were also decoded by me (3.3).

Driver: `node /tmp/r26v-verify/capture3.mjs <token-url>` (fresh navigate,
1440x900, interception for all three tabs, marker asserted in the rendered
text, screenshot).

### 3.2 Result — all three tabs render the intercepted legacy body

The bundle the page loaded is the combined plugin bundle
(`/plugins/??…@dsh-local-router/plugin/client.js`, 4,340,954 chars, rev
`b82e4654a75b`) and it **contains** `upgradeLegacyEvidencePayload`
(`evidence/verification/served-bundle.json`). `build-client` reproduces the
committed `packages/plugin/client/index.js` byte for byte (9b6fd02a…), so this
is the fixed client.

| tab | intercepted body | marker in the rendered page | schema message | capture |
|---|---|---|---|---|
| Routing | 200, `priorMainModel: null` → `"deepseek-v4-pro"` | "req-R26V-LEGACY" shown as the current decision | absent | `legacy-routing-1440.png` (1440x900) |
| Activity | 200, same rewrite | "req-R26V-ACT-LEGACY" in row 1 and the join panel | absent | `legacy-activity-1440.png` (1440x900) |
| Engine | 200, same rewrite; `adapter.version` set to `0.8.3-legacy-probe` as the marker | "CURRENT · oMLX 0.8.3-legacy-probe" | absent | `legacy-engine-1440.png` (1440x900) |

0 console errors/warnings. The bodies the client received are committed as
`legacy-{routing,activity,engine}.json`; the session record is
`report-legacy-1440.json`. The marker proves the rendered payload is the
intercepted one (a stale page or a silently dropped interception would not
show it).

### 3.3 Red → green at the decode boundary (real bodies, pre-fix module vs HEAD)

`node --experimental-strip-types /tmp/r26v-verify/unit-check.mjs` imports the
HEAD `evidence-client.ts` and a copy of the pre-fix file
(`git show 22d3503^:packages/plugin/client/evidence-client.ts`) with its
domain import rewritten. Inputs: (a) the three legacy-shaped bodies from 3.2,
(b) the author's committed real pre-Run-23 bodies
`evidence/legacy/{routing,activity,engine}.json`.

| input | pre-fix decode | HEAD decode |
|---|---|---|
| my routing legacy body | `SchemaError: Expected object | null` at `["evidence"]["policy"]["mainModel"]` | ok → `{provider:"", model:"deepseek-v4-pro", label:"deepseek-v4-pro"}` |
| my activity legacy body | same SchemaError | ok, same struct |
| my engine legacy body | same SchemaError | ok, same struct |
| author's legacy routing/activity/engine bodies (all three) | same SchemaError | ok, same struct |

Additional boundary checks on the same captured body:
- `mainModel: ""` → HEAD `null` (no model selected); the new test's claim holds.
- `mainModel: 42` → still rejected (`Expected object | null`), so the upgrade
  is not a blanket coercion.
- Replace the string with the struct and the **pre-fix** decoder accepts the
  same body, so `evidence.policy.mainModel` is the only field that rejects it.
- `view.policy.mainModel` is a display string in both host generations and is
  untouched (routing still shows ""/label from the view, not the evidence
  struct).

This is the same failure mode the run records (E-26-02) and the same message
the user saw; I reproduced it from code and from a real captured body rather
than trusting the record.

## 4. Engine save (POST) decode path

`saveEngineConnection` applies the same upgrade, so I checked both the module
and the live save.

- **Live UI Save** (Engine tab → Save, real POST): `POST /api/router/engine`
  → 200; the shell then re-reads `GET /api/router/engine` → 200 (3,029 B,
  `kind: engine`, `health.status: "unreachable"`), Engine re-renders, no
  schema message, no alert. A direct page fetch of the same POST returns
  200 / `kind: engine` / policy `mainModel: null`. (`engine-save.json`.)
- **Legacy-shaped save response**: intercepting that POST at the Response stage
  and rewriting `evidence.policy.mainModel` to the string (saved as
  `legacy-engine-save-response.json`) leaves the UI exactly as before (467
  chars, no error) — because the live Engine page does not decode the POST
  response at all (see F-26V-01). The follow-up GET is what decodes.
- **Client module**: HEAD `saveEngineConnection` with the legacy engine body
  returns ok, `payload.kind === "engine"`, mainModel upgraded. The pre-fix
  module on the same body returns `{ok:false, message:"Cannot reach the router
  host."}` (the schema throw lands in the outer transport catch), so the
  branch is red before and green after — but see F-26V-01/F-26V-02.

**The POST path is not live-verified.** Only the module is exercised; the live
save path never decodes the POST body. The user-facing save works because the
shell re-reads evidence with GET after the save, and that GET carries the
upgrade. Nothing above should be read as a live POST-decode proof.

**Disposition (F-26V-01 / DEC-26-02): keep the upgrade; Run 26 is a GET-only
fix in the live app.** Wiring `EngineSave` through `saveEngineConnection` would
make `packages/ui` depend on `packages/plugin/client` (the plugin already
depends on ui) and would require Story+Scene coverage for a changed Effect UI
component; deleting the helper would be a product-code change with a rebuild
for no user-visible gain and would leave a latent trap for the next save-path
change. Keeping it is inert, correct and unit-tested. The wiring-or-delete
decision is a recorded follow-up, not part of this P0; the S5 scope note
(`S5-2`) and `run.json verification.followUps` carry it.

## 5. Gates (run by me, at HEAD 7b011fc)

Full transcript: `evidence/verification/gates.txt`.

| gate | command | result |
|---|---|---|
| source tsc | `node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0 (evidence-client.ts is reached through RouterPage.ts; `--listFiles` confirms) |
| test tsc | `node_modules/typescript/bin/tsc -p tsconfig.test.json` | exit 0 |
| bundle | `node scripts/build-client.mjs` | wrote 2,316,058 chars; hash 9b6fd02a… identical before/after; `git status` clean → byte-identical |
| suite | `node --experimental-strip-types --test <31 files>` | **325 tests / 325 pass / 0 fail**, exit 0 |
| run-state | `node scripts/run-state.mjs runs/26-evidence-pages-broken/run.json` | valid, exit 0 (at verification time `in_progress`, S6/S7 pending; re-validated after this follow-up at `review`, S6 done, S7 in_progress — the lead advanced it after my record) |
| paper-sync | `node scripts/paper-sync.mjs check` for runs 20, 21, 23 | all "paper matches run.json (24 nodes)", exit 0 |
| paper-sync 26 | — | no `paper-map.json`; run.json says `paperSync.status: "pending"`. Expected before S7, not a gate failure of the fix. |

## 6. Findings (none blocks the verified claim)

- **F-26V-01 · MEDIUM · the engine-save upgrade is not on the live path.**
  `saveEngineConnection` (the only POST decode in the client) has no call site
  in `packages/` outside its own tests; `EnginePage`'s `EngineSave`
  (`packages/ui/src/EvidencePages.ts:1321`) does its own `fetch` and ignores
  the body. Proven live: a legacy-shaped POST response changes nothing. So the
  three tabs are fixed by the GET upgrade, while the POST branch protects a
  function the UI never runs. Non-blocking, but the S7 wording must not claim
  the live save was exercised through that branch. **Disposition: DEC-26-02 —
  keep the helper as dormant protection, record Run 26 as GET-only in the live
  app, and carry wiring-or-delete as a follow-up (S5-2).**
- **F-26V-02 · LOW · the save path masks schema failures as transport
  failures.** A schema mismatch in `saveEngineConnection` returns "Cannot
  reach the router host." (pre-fix legacy body did exactly that; the catch is
  the same at HEAD for any non-legacy mismatch). The new test pins only the
  success case, so it cannot catch a wrong failure message. Pre-existing, not a
  regression of this fix.
- **F-26V-03 · LOW · the fix commit message contains literal `\n`
  sequences.** `git log 22d3503` shows the whole body on one line with
  backslash-n escapes; the message was passed quoted. Cosmetic/process only.
- **F-26V-04 · INFO · method limitation.** I did not boot a second old
  checkout; the old-host frame was replayed at the real HTTP/decode boundary
  with the served bundle (3.1) and the old payload shape was confirmed from
  c035335 source and from the author's real captured bodies (3.3). That is
  stronger than a unit-only check at the boundary the failure happens at, but
  it is not an independent old-host boot.
- **F-26V-05 · INFO · Overview is not upgraded.** `RouterPage` fetches
  `/api/router/overview` raw; with a legacy string policy it still renders
  (no throw, no schema message) but the main-model chip is blank — the same
  blank null already showed before Run 26. Out of this run's scope; noted so
  nobody assumes the upgrade covers every read.

## 7. Limits of this verification (also in `run.json verification.limits`)

1. **No independent old-host process was booted.** The pre-Run-23 payload was
   replayed at the HTTP response/decode boundary against the served HEAD
   bundle, and the old shape was confirmed from c035335 source and the
   author's real captured bodies. The author's own legacy-host captures remain
   E-26-03, not this verification.
2. **The engine-save POST path is not live-verified.** `saveEngineConnection`
   has no app call site; the live `EngineSave` ignores the POST response and
   the shell re-reads via GET. My save check exercises the module, not the
   running UI (F-26V-01 / DEC-26-02).
3. **The upgrade covers the four evidence GETs only.** `/api/router/overview`
   is fetched raw; a legacy policy string still renders without error but the
   main-model chip is blank, the same as null (F-26V-05, out of this run's
   scope).

## 8. Verdict

**PASS for the claim under test.** On HEAD 7b011fc, in an isolated instance,
with four real ledger rows and a 1440x900 browser: Routing, Activity and Engine
render content with no schema error; the served bundle contains
`upgradeLegacyEvidencePayload`; the pre-Run-23 label string is accepted and
upgraded to `{provider:"", model, label}` at the decode boundary for all three
tabs (live interception) and for the author's real legacy bodies, while the
pre-fix decoder rejects the same bodies with exactly the reported
`SchemaError`; the empty label becomes null and an unknown shape is still
rejected. The engine save module behaves as claimed too, but it is not the
live save path (F-26V-01).

The POST path is explicitly not live-verified (F-26V-01 / DEC-26-02), and the
three limits above bound what this verification actually shows.

This does not approve the run. After my first record the lead advanced it to
`status: review` with S6 done and S7 in progress; S7 review by someone other
than the author and the Paper mirror of p-11-0 are still open, and Owner's
approval remains the gate.

## 9. Artifacts (all under `runs/26-evidence-pages-broken/evidence/verification/`)

| file | what |
|---|---|
| `routing-1440.png`, `activity-1440.png`, `engine-1440.png` | HEAD live tabs, 1440x900, seeded rows |
| `legacy-routing-1440.png`, `legacy-activity-1440.png`, `legacy-engine-1440.png` | same tabs rendering the intercepted pre-Run-23 body, marker visible |
| `api-{routing,activity,engine}.json` | the real 200 bodies served to the page |
| `legacy-{routing,activity,engine}.json` | the exact intercepted bodies (mainModel string + marker) |
| `unit-decode-report.json` | pre-fix vs HEAD decode, empty/invalid, sole-field, save |
| `served-bundle.json` | served bundle path/rev/size and the upgrade marker |
| `report-legacy-1440.json` | interception + rendered-marker record |
| `engine-save.json`, `legacy-engine-save-response.json` | live save and the legacy-shaped POST response |
| `gates.txt` | the gate transcript |
