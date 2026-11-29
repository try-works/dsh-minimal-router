# Run 30 — independent review (T-035, host-client build-id handshake)

- Reviewer: rev30 (subagent; not the author, not the verifier)
- Reviewed at: 49731d4 (the Run 30 review point). Working tree is one commit past that
  (a24880c, a Run-24 docs/evidence commit touching only runs/24-tool-result-pruning/), so
  every Run 30 file is byte-identical to 49731d4.
- Scope: R-30-01 (host exposes the id), R-30-02 (client compares and reports),
  R-30-03 (verify-ui fails on a mismatch), plus scope/record and the gates.
- Verdict: **APPROVE** — no blocking findings. Three non-blocking fixes to complete
  before Done, one of which (F-30V-02 wording) the run already owes.

## Per-requirement assessment

### R-30-01 — Host exposes its build id: PASS (honest)

The build id is a sha256 over a fixed ordered 15-file list (9 plugin lib + 6 domain
contract sources), computed at BUILD time, written to a generated-and-committed
packages/plugin/lib/build-id.js, stamped into the client via esbuild --define, and read
by the host as a module import (no boot hashing). HealthSchema.buildId is
Schema.optional, so a pre-handshake host decodes cleanly.

What the list covers, checked independently (not via scripts/build-id.mjs):

- lib non-test .js files on disk: backend, build-id, capability-sync, engine-adapter,
  evidence, host, index, route-application, routing, telemetry. build-id.js is the
  artifact itself and is correctly excluded; the other 9 are all hashed. **All shipped
  host code is covered.**
- domain non-test .ts files on disk: Policy.aggregate, evidence, ledger, policy-rules,
  policy, routing — all 6 hashed. **The shared contract (both halves: lib JS port +
  domain TS schema) is covered**, which is what closes the Run 26 blind spot
  (DEC-30-01). The evidence.ts HealthSchema file is in the list.

My independent recomputation (my own 15-line implementation of the documented
serialization) returned f7feba4645c02f5f3d11f699062a58feb659699579d4438e218f4913a9010b5e,
equal to the committed artifact and the client stamp.

What the list **misses** (non-blocking, deliberate or config-boundary):

1. **cordis.patch.yml** (shipped in files[], NOT hashed) — holds
   localSelectionProvider: engine and policy.floorTps: 30. A change here changes host
   config/behaviour without moving the id. It is config, not the wire decode contract
   the handshake detects, so this is defensible — but it is a real "behaviour changes,
   id does not" gap and should either be added to the list or recorded as a deliberate
   config-vs-contract boundary in a DEC.
2. **package.json** (always shipped, NOT hashed) — files[], dsh.bundle.patch,
   dsh.client.inject all affect packaging/client injection. Same class as cordis.patch.yml.
3. **packages/plugin/host/*.ts** (NOT shipped, NOT hashed) — a parallel type-checked
   TS source (tsconfig noEmit:true; not in files[]). Correctly outside the id today
   because it does not ship; note for the future: if host/*.ts ever becomes the
   canonical source, the build must compile it to lib/*.js (which is hashed) or the id
   will miss host-contract changes.
4. **Dev-edit false negative** — editing lib/domain and restarting the host WITHOUT
   running build-client.mjs leaves the committed artifact stale, so host and client both
   report the old id and the skew is missed. The freshness guard (build-id.test.mjs)
   turns this into a suite failure, but only when the suite is run. Acceptable; the
   handshake is not a build-hygiene detector.

Client sources (packages/plugin/client/*, packages/ui/src/*) are correctly OUTSIDE the
list: they are served fresh from disk and are not part of the host's contract; the
client decodes against the hashed domain schema, not a private schema.

### R-30-02 — Client compares and reports: PASS (safe failure mode)

The mount effect fetches /api/router/health once ([] deps), compares via
compareBuildIds (match | mismatch | unknown), and on mismatch sets a persistent,
non-dismissible banner (role=alert, no dismiss controls) plus one console.warn.

Failure modes all leave the app usable:

- missing buildId (host or client) -> "unknown" -> no banner, no warn.
- failed health fetch -> result.ok false or .catch -> no banner; the existing
  offline/error states own the failure.
- match -> no banner.
- cached OLD client bundle -> genuine mismatch with direction-agnostic copy
  ("Reload the page; if the mismatch persists, restart DSH") — the right remedy, not a
  false fire.
- dev-mode empty id (tests / hand-inlined, __ROUTER_BUILD_ID__ absent) -> "" -> unknown.
- client-only deploy with the 15 files unchanged -> same stamp -> match -> no banner.

No loop: the effect runs once (StrictMode double-run is deduped by the per-invocation
cancelled flag, so at most one console.warn). No block: the banner is informational;
tabs still render. No false-fire path found.

### R-30-03 — verify-ui fails on a mismatch: PASS

verify-ui compares the committed lib/build-id.js id against the live /api/router/health
buildId and the served client stamp, fails on inequality, and a --force-build-id mode
boots a second real host with DSH_ROUTER_FORCE_BUILD_ID through the real route (no CDP
rewrite of /api/router/health). The normal and forced reports are separate files
(report.json / report-forced.json; the E-30-02 overwrite bug is fixed at 5b3b2a5).

### Q3 — chip suppression does not hide a REAL no-model condition in the common case

The suppression is `needsChoice = model.policy.mainModel === null && !model.buildMismatch`
(Overview.ts). On a matching host buildMismatch is false, so the danger chip is exactly
the pre-Run-30 behaviour. It suppresses only when the ids genuinely differ.

Residual risk (non-blocking, worth recording): the suppression is keyed on ANY build
difference, not on a difference that could corrupt the policy decode. A host whose build
differs only in a non-policy file (e.g. telemetry.js, engine-adapter.js) would suppress
the danger chip even though its mainModel could be genuinely null. The user is not left
blind — the persistent banner names the remedy and a restart reveals the truth — but the
granularity is coarse. The direction is correct (avoid the false "no model selected"
danger that F-30-01 documented); a finer key (domain/policy files only) would be a
refinement, not a requirement.

### Q4 — F-30V-02 is a wording fix, not a missing test (accept the wording fix)

The banner is rendered by the React shell (RouterPage.ts), outside Effect UI, so an
Effect UI Scene test is structurally inapplicable. The render behaviour IS covered:
renderBuildMismatchBanner (renders on differ, null on match/absent) and compareBuildIds
(3-branch) + buildMismatchCopy are unit-tested (happy-dom), and the full shell wiring
(fetchHealth -> compare -> setState -> banner) is live-verified by the forced-mismatch
instance (banner renders, persists, non-dismissible, one warn). The in-Effect-UI
policy-write copy has a Story test (Overview.test.ts).

One nuance the wording fix must carry: the committed build-mismatch.test.ts tests only
renderBuildMismatchBanner, not the RouterPage mount effect (the TDD plan's "mount effect
calls fetchHealth, stubbed fetch" was not implemented as written). The mount effect is
covered by live verification, not a unit test. The corrected acceptance should say
"a shell render test (happy-dom) asserts the banner renders on a mismatch and not
otherwise; the shell wiring is live-verified by the forced-mismatch instance".

F-30V-01 (harness records list_sessions[0], possibly a foreign session): correctly
characterised; non-blocking (the handshake result comes from HTTP + served bundle, not
the session id), but it weakens the evidence record and should be fixed. F-30V-03
(warnOk accepts "some" not "exactly one") and F-30V-04 (chip check substring-based, can
pass on the hidden "No matching model.") are accurately labelled info-level; non-blocking.

### Q5 — scope and record

No behaviour change beyond the handshake plus one extra health fetch on mount. On the
match path buildMismatch is false and the chip/policy-write paths are byte-for-byte the
pre-Run-30 behaviour. HealthSchema.buildId optional is backward compatible.

docs/ISSUE-model-selection.md: the Run 30 addition (the "stale host is a different cause
of the same symptom" paragraph) is accurate — it correctly frames the handshake as
surfacing a version mismatch, not fixing the two-sources logic defect, and its copy
matches the shipped banner. (Pre-existing, out of scope: the same doc's "mechanism"
section still quotes a cordis.patch.yml remoteModel/remoteProvider pin that Run 23
removed; not a Run 30 edit.)

Record is complete enough to approve: R0 requirements with per-req plan/tests/reviews,
DEC-30-01..08, E-30-01..04, verification.md, followUps F-30-01..04, reviewRegister
REV-30-01. Two record nits (non-blocking): (a) verification.commit/verifiedAt say
05287ed while the verification.md and reviewRegister are at bf3a89c — reconcile; (b)
agents[] is empty and agentsReconciled:false despite ver30/rev30 being named in evidence
and reviewRegister — fill the roster before Done.

## Gates (my own run, at current HEAD a24880c = 49731d4 + Run-24 docs only)

| Gate | Result |
|---|---|
| tsc -p tsconfig.json && tsc -p tsconfig.test.json | exit 0 |
| node scripts/build-client.mjs (byte-identical) | build-id.js ea819c48... and client/index.js 60b93819... unchanged pre/post |
| full suite (package.json test script) | 405/405 pass, 0 fail (verifier recorded 403/403 at 05287ed; git shows no test file changed 05287ed..HEAD — the +2 is run.json-driven ui-evidence counting, not new/failing tests) |
| node scripts/run-state.mjs runs/30-build-id-handshake/run.json | valid |
| node scripts/paper-sync.mjs check runs/30-build-id-handshake/run.json | paper matches run.json (8 nodes) |
| independent build-id recomputation | f7feba46... equals artifact and client stamp |

## Findings

Blocking: none.

Non-blocking:
1. (honesty, low) cordis.patch.yml and package.json ship and affect host config/behaviour
   but are not in the 15-file list — either add them or record the exclusion as a DEC.
2. (chip, low) mismatch suppresses the danger chip on ANY build difference, including
   non-policy files, which could defer a genuine null until restart; coarse but
   directionally correct.
3. (traceability, owed) F-30V-02 wording: amend R-30-02 acceptance from "Scene test" to
   "shell render test (happy-dom) + live forced-mismatch verification" and note the mount
   effect is live-verified, not unit-tested.

## Three next fixes (all non-blocking, before Done)

1. Fix F-30V-02: correct the R-30-02 acceptance wording (and followUps F-30-04) to the
   shell-render-test + live-verification statement above.
2. Fix F-30V-01: make verify-ui record its own page's newest connected session id, not
   list_sessions[0].
3. Either add cordis.patch.yml (and package.json) to BUILD_ID_FILES, or record a DEC
   stating they are a config/packaging boundary deliberately outside the contract hash.
   Tighten F-30V-03/F-30V-04 assertions (exact warn count; visible-text chip check)
   opportunistically.
