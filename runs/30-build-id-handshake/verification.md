# Run 30 — independent verification (host/client build-id handshake)

- Verifier: ver30 (subagent; not the author and not the lead)
- Verified at: HEAD 05287ed (06:39–06:56 Asia/Shanghai, 2026-11-30)
- Scope: R-30-01 (host exposes the id), R-30-02 (client compares and reports), R-30-03 (verify-ui fails on a mismatch)
- Result: **PASS** on all seven acceptance checks plus the eight verification items assigned to this session. Four findings, none blocking (F-30V-01..04).
- Method: read the derivation, recomputed the id with an independent 15-line implementation, proved sensitivity/stability in a throwaway copy (/tmp/r30v-derivation), checked the build-time wiring in code, then ran two fresh DSH instances (52330 matching, 52331 forced) in headless Chrome with the Effect UI DevTools MCP driving a real message, plus the committed verify-ui harness on its own instance (52340/52380).

No tracked source file was modified by this verification. The only writes are this report, the harness reports/captures it regenerated, the new verify/ captures, and run.json.

## 1. Derivation (R-30-01)

### 1.1 Independent recomputation

I did not call scripts/build-id.mjs for the value. I recomputed the digest with my own implementation of the documented serialization (relPath + NUL + UTF-8 byteLength + NUL + content):

    node --input-type=module -e '... createHash("sha256"); for each of the 15 files: h.update(relPath + "\u0000" + Buffer.byteLength(c,"utf8") + "\u0000" + c) ...'

    recomputed: f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    count: 15 lib: 9 domain: 6
    artifact:  f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    node: v24.21.0

It equals the committed packages/plugin/lib/build-id.js value.

### 1.2 Canonical list — exactly 9 lib + 6 domain, domain included

BUILD_ID_FILES (script:24-40) is:

    packages/plugin/lib/index.js
    packages/plugin/lib/host.js
    packages/plugin/lib/evidence.js
    packages/plugin/lib/routing.js
    packages/plugin/lib/route-application.js
    packages/plugin/lib/backend.js
    packages/plugin/lib/engine-adapter.js
    packages/plugin/lib/capability-sync.js
    packages/plugin/lib/telemetry.js
    packages/domain/src/policy.ts
    packages/domain/src/policy-rules.ts
    packages/domain/src/routing.ts
    packages/domain/src/ledger.ts
    packages/domain/src/evidence.ts
    packages/domain/src/Policy.aggregate.ts

That is 9 lib + 6 domain = 15. build-id.js itself and every *.test.* file are excluded. The domain six are what close the Run 26 blind spot (a policy.mainModel schema change without any lib change); scripts/build-id.test.mjs:37-56 asserts this exact ordered list, and I re-ran it:

    node --experimental-strip-types --test scripts/build-id.test.mjs
    tests 4, pass 4, fail 0
      ✔ computeBuildId is deterministic for identical bytes
      ✔ computeBuildId changes when any listed file changes by one byte
      ✔ the canonical BUILD_ID_FILES list is exactly the 9 lib and 6 domain sources, in order, and excludes build-id.js and all test files
      ✔ the committed lib/build-id.js equals recomputing over the current bytes (freshness guard)

### 1.3 Sensitivity and stability in a throwaway copy (tree untouched)

Copied the 15 files plus scripts/build-id.mjs to /tmp/r30v-derivation and ran the real script there:

    identical bytes, run 1:  f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    identical bytes, run 2:  f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    one byte appended to lib/index.js:        d2cedfbc4adab92d410d9d4a900a0811106f8d3415fd5024a38b8c9defd629ee
    restored:                                 f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    one byte appended to domain/src/policy.ts: 980564c8338fe2f4ada4f02d35001e7ba192ca8a13757962331231c0b730d368
    restored:                                 f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    one comment line added to domain/src/policy.ts: 671c470a2221182e1ad91b7ed87297c7c1d6f83aa0e9706cf200b7baddaffee7
    restored:                                 f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e

Identical bytes are stable across runs; a single byte in a lib file or in a domain source changes the id; restoring the bytes restores the id. The comment-only domain edit also moves the id, which DEC-30-08 explicitly accepts. The checkout stayed clean for the hashed trees (git status --short -- packages scripts printed nothing), so nothing in the repo was mutated by this proof.

## 2. Build-time property (R-30-01, DEC-30-06/07)

- The host reads the artifact; it does not hash at boot. packages/plugin/lib/index.js:37 is import { buildId as committedBuildId } from "./build-id.js"; index.js:492-498 selects the committed value or the test-only DSH_ROUTER_FORCE_BUILD_ID override and passes it to createEvidenceAdapter({ buildId }). A grep for createHash / sha256 / computeBuildId over packages/plugin/lib/*.js (excluding build-id.js) returns nothing.
- Why build time is required: packages/plugin/package.json "files" ships lib + client/index.js only — the domain sources are not in the plugin package, so the running host cannot see them (the DEC-30-01 correction).
- Artifact and stamp agree, and one build writes both: packages/plugin/lib/build-id.js exports f7feba46...; packages/plugin/client/index.js contains exactly one occurrence of f7feba46... in the clientBuildId stamp; scripts/build-client.mjs:51,58 calls writeBuildIdArtifact() and passes --define:__ROUTER_BUILD_ID__=<id> in the same run.
- Reproducible rebuild: ran node scripts/build-client.mjs at HEAD and diffed pre/post sha256:

    packages/plugin/lib/build-id.js    ea819c487851b52a6d952ee0519d35d1a071dd8943305a7739053137724f5f71  (unchanged)
    packages/plugin/client/index.js    60b938196f4461b5e21cad36c721ca917d8f553c9057f5ff89e5e9520640c6d5  (unchanged)
    diff of the two hash lists: BYTE-IDENTICAL

## 3. Live matching instance — 52330

Environment: fresh /tmp/r30v; dsh --profile router-test --no-open --port 52330; OMLX_* unset; 5 seeded ledger rows; headless Chrome CDP 9461; DevTools MCP already running on 4774 with --dispatch (PID 82978, verified by a real dispatch below); localStorage.routerDevtools null then set to "1" and kept across reload.

    GET /api/router/health (200)
    ok:true name:router buildId:f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    policyRev:1 ledgerRows:5 telemetry:ok capabilities{models:true,admin:true,advertised:4}
    served client id (extracted from the served @dsh-local-router/plugin/client.js body):
    f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    build-mismatch banner: null
    tabs: Overview, Models, Routing, Activity, Engine
    console warnings mentioning "differ": none

Capture: docs/assets/runs/30-build-id-handshake/verify/live-normal-1440.png. The pixels show the five tabs, the seeded ver30:1..5 ledger rows, no banner, and the genuine "Main model is [no model selected]" danger chip — correct here because mainModel is null on a matching host (R-23-02); that is the real null state, not a skew artifact. The Overview also renders the seeded rows, so the page has content.

DevTools MCP (WORKFLOW §18 loop, real message, real Command):

    list_sessions -> connected Overview session mx2fn0lq-k3 (my page; confirmed by its ledger rows ver30:1..5)
    get_state (session mx2fn0lq-k3, instance 0) -> policy {subagentScope:localAndRemote, floorTps:30, mainModel:null, rev:1}
    dispatch [{_tag:"CommittedScope", scope:"localOnly"}] -> result {outcomes:[{_tag:"Updated", seq:4}], applied:1, of:1}
    wait -> {settled:true, last:10}
    get_state after -> policy {subagentScope:localOnly, ..., rev:2}
    diff_state seq 4 (from 2 to 4) -> [{kind:"changed", path:["pending"], before:false, after:true}]
    cross-check outside the log: GET /api/router/health policyRev 1 -> 2

This proves the page is mounted and its real Command chain writes the host policy, not just that it painted.

## 4. Forced mismatch through the real route — 52331

Environment: second fresh instance on 52331 with DSH_ROUTER_FORCE_BUILD_ID=forced-verifier-build (fresh /tmp/r30v-forced, 5 seeded rows, OMLX_* unset). No CDP rewrite of /api/router/health was used for this path; the forced id is served by the real host through the real route (DEC-30-03/05).

    GET /api/router/health -> buildId: forced-verifier-build
    served client id -> f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e
    banner text:
      Host build forced-verifier-build and client build f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e differ. Reload the page; if the mismatch persists, restart DSH.

Acceptance checks:

(a) Banner names both ids and the remedy, and cannot be dismissed. role="alert", aria-live="assertive". The banner element contains 0 button/a/[role=button]/[aria-label] dismiss controls. After clicking it, pressing Escape, switching to the Routing tab, and a full page reload + Router reopen, the same banner is still present. Captures: live-forced-1440.png and live-forced-routing-1440.png (the banner is rendered above the tab bar in the shell, so it survives tab switches).

(b) Exactly one console.warn names both ids on the inspected load. I marked the console buffer, reloaded, reopened Router, and counted warnings: 1 warning, exactly the banner copy above, naming forced-verifier-build and f7feba46... No other warning mentioned "differ".

(c) The Overview chip does NOT read "no model selected". DOM read of ui-select[aria-label="Main model"]: "Main model▾DeepSeek-V4.1-FlashDeepSeek-V4-Pro✓" (no "no model selected"); the capture shows an empty non-danger chip and the banner carrying the skew (DEC-30-04). The matching instance in §3 still shows the danger chip, so the real null state is untouched.

(d) The tabs still render: Overview, Models, Routing, Activity, Engine are all present and Routing opened with real content while the banner stayed.

## 5. Fail-open (DEC-30-02)

From code: HealthSchema.buildId is Schema.optional(Schema.String) (packages/domain/src/evidence.ts:407); evidence.js:129,597 omits the field when the adapter has no id; RouterPage.ts:278-288 returns without a banner unless compareBuildIds(...) === "mismatch"; fetchHealth failure is caught and short-circuits (RouterPage.ts:288). client build-id.ts compares ""/undefined/absent as "unknown".

Live check 1 — real health payload with buildId removed (CDP Fetch.fulfillRequest of the real body, used only to simulate a pre-handshake host, not as mismatch proof):

    decodeHealth(real payload minus buildId) -> ok:true name:router buildId:(absent)  [node --experimental-strip-types, actual domain decoder]
    live interception fulfilled:true, intercepted payload had no buildId
    banner: null; tabs: Overview, Models, Routing, Activity, Engine; page content present
    capture: live-fail-open-no-buildid-1440.png

Live check 2 — health fetch failed outright (Fetch.failRequest Failed): banner null, five tabs, page content present; capture live-fail-open-fetch-failed-1440.png. After disabling interception and reloading, the page renders with no banner.

## 6. Policy-write "restart DSH" copy — covered only by the Story test; accepted

The copy lives in Overview.ts PolicySaveFailed (buildMismatch && message === "invalid policy value" -> "Host build differs from client build — restart DSH"). It is exercised by the Story test packages/ui/src/Overview.test.ts:59-75 ("story: a 400 write against a mismatched host says restart DSH, not the bare message"), which sends OpenEditor/SetDraft/SaveEditor and resolves SavePolicy with a 400, then asserts s.model.saveError. There is no live exercise of that branch: DSH_ROUTER_FORCE_BUILD_ID changes only the reported id, so the schema still matches and a real write against the forced instance succeeds (rev 1 -> 2 in §3). Producing "invalid policy value" live would require a genuinely pre-Run-23 host, which is exactly the manufactured-stale-host situation DEC-30-03/05 rejected as proof.

I accept that coverage: the branch is a pure mapping of a 400 into copy, its input path is the same SavePolicy/PolicySaveFailed path the Story drives, and the mismatch flag it depends on is live-verified (banner/chip) on the forced instance. I record it as a stated limit rather than a failure; it should not be counted as live coverage.

## 7. Harness evidence (item 6)

Ran the committed harness once with both passes on its own instance:

    node scripts/verify-ui.mjs --run runs/30-build-id-handshake/run.json --port 52340 --force-build-id forced-verifier-build
    [verify-ui] host build id f7feba46... === served client build id f7feba46...
    [verify-ui] forced-mismatch instance up on 52380 (host reports buildId forced-verifier-build)
    [verify-ui] PASS — three tabs rendered on a new instance

- docs/assets/runs/30-build-id-handshake/verify-ui/report.json: instance.port 52340, handshake {committedBuildId, hostBuildId, clientBuildId all f7feba46..., result:"match", problems:[]}, failures: [], three evidence tabs rendered with no schema error.
- docs/assets/runs/30-build-id-handshake/verify-ui/report-forced.json: forcedBuildId "forced-verifier-build", committedBuildId f7feba46..., mismatch {bannerText (both ids + remedy), consoleWarns [1 entry], bannerOk:true, warnOk:true, chipNotDanger:true, ok:true}, failures: [].
- The two files are separate: report.json (inode 6818286, 06:54:18) and report-forced.json (inode 6831138, 06:54:30); the forced pass did not overwrite the normal handshake record (E-30-02 fix at 5b3b2a5 is effective).

Finding F-30V-01 is about report.json's devtools.sessionId: the harness takes list_sessions[0], which was a leftover connected page from an earlier run (mx2f45do-k3), not its own page. My own live report identifies the session I actually drove (mx2fn0lq-k3), so the handshake conclusion does not depend on it. Details in Findings.

## 8. Gates at HEAD 05287ed

    pnpm run typecheck                     exit 0  (tsc -p tsconfig.json then tsc -p tsconfig.test.json)
    node scripts/build-client.mjs          exit 0  (byte-identical: build-id.js ea819c48..., client/index.js 60b93819...)
    pnpm run test                          403/403 pass, 0 fail (816.8 ms)
    node scripts/run-state.mjs runs/30-build-id-handshake/run.json    valid
    node scripts/paper-sync.mjs check runs/30-build-id-handshake/run.json    paper matches run.json (8 nodes)

## Findings

- **F-30V-01 (low, harness evidence quality).** verify-ui records devtools.sessionId = list_sessions[0], which can be a connected page from another instance/run. In this run report.json names mx2f45do-k3 (a leftover 52281 page whose Overview shows verify-ui:1..5 rows) while the harness's own page sessions are mx2frdn0-k3/mx2frgpn-k7/mx2frio7-k9/mx2frkni-kd. Fix: choose the newest connected session for the page, or match by instance path. Not blocking: the handshake result comes from the HTTP buildId and the served bundle, and my independent DevTools record (mx2fn0lq-k3, ver30:1..5) is the one cited.
- **F-30V-02 (low, traceability).** R-30-02's acceptance says "a Scene test asserts the warning renders on a mismatch and not otherwise"; the committed banner test (packages/plugin/client/build-mismatch.test.ts) is a happy-dom unit test, not an Effect UI Scene test. The banner is rendered by the React shell outside Effect UI, and the live forced instance proves render/persistence; the in-Effect-UI policy copy has a Story test. Before Done, either amend the requirement wording (with the shell-boundary rationale) or add a Scene-level test for the shell.
- **F-30V-03 (info, harness assertion strength).** report-forced.json's warnOk is "some new warning names both ids", not "exactly one". My independent count on a marked load is exactly 1, which is the stronger claim; the harness assertion could be tightened to a count.
- **F-30V-04 (info, harness assertion strength).** The forced chip check only rejects the substring "no model selected"; the ui-select's hidden content contributes "No matching model." to textContent, so the harness passes on that string alone. My DOM read of the visible chip is empty/non-danger, matching the capture; no defect found, only a weaker probe than it looks.

## Verdict per acceptance item

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Derivation recomputation, sensitivity, stability, 9+6 list with domain sources | PASS | §1; f7feba46... reproduced independently; lib byte d2cedfbc..., domain byte 980564c8..., comment-only 671c470a...; 4/4 build-id tests |
| 2 | Build-time property: host imports artifact, no boot hashing, artifact == client stamp | PASS | §2; index.js:37,492-498; grep no hashing; one stamp; byte-identical rebuild |
| 3 | Live fresh instance 52330: health buildId == served client id, no banner, DevTools, ledger content | PASS | §3; health/buildId/ids equal; banner null; session mx2fn0lq-k3; rev 1->2; capture live-normal-1440.png |
| 4 | Forced mismatch 52331 through the real route: banner both ids + remedy, not dismissible, one warn, chip not danger, tabs | PASS | §4; captures live-forced-1440.png, live-forced-routing-1440.png; 1 warn; 0 dismiss controls; 5 tabs |
| 5 | Fail-open: payload without buildId decodes and no banner; failed fetch leaves page working | PASS | §5; decodeHealth ok; two live interceptions; captures live-fail-open-*.png |
| 6 | Harness reports: handshake match and forced mismatch object in separate files | PASS | §7; report.json handshake result match; report-forced.json mismatch.ok true; distinct files |
| 7 | Gates: both tsc, byte-identical build, full suite 403, run-state, paper-sync 8 nodes | PASS | §8 |
| 8 | This report, captures, run.json verification/evidence/uiEvidence updated | PASS | this file; verify/live-report.json; verify-ui/*; commit in the reply |

## Artifacts

- docs/assets/runs/30-build-id-handshake/verify/live-report.json — machine record of both live instances, DevTools session, fail-open interceptions, warnings.
- docs/assets/runs/30-build-id-handshake/verify/live-probe.mjs — the exact program that produced live-report.json (re-runnable; fixed ports 52330/52331, fixed /tmp/r30v dirs).
- docs/assets/runs/30-build-id-handshake/verify/live-normal-1440.png
- docs/assets/runs/30-build-id-handshake/verify/live-forced-1440.png
- docs/assets/runs/30-build-id-handshake/verify/live-forced-routing-1440.png
- docs/assets/runs/30-build-id-handshake/verify/live-fail-open-no-buildid-1440.png
- docs/assets/runs/30-build-id-handshake/verify/live-fail-open-fetch-failed-1440.png
- docs/assets/runs/30-build-id-handshake/verify-ui/report.json, report-forced.json, build-identity.json, build-mismatch-1440.png, routing/activity/engine 1440+390 (regenerated on 52340/52380).
