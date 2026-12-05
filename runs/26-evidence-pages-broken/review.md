# Run 26 review — 26-evidence-pages-broken (T-031)

Reviewer: **rev26** (independent of author and verifier)
Date: 2026-11-29
Reviewed: fix **22d3503**, verification **581a062**, record at **8e6d8cc** (the
task's stated HEAD). The lead has since advanced the tree to 8810e90 (three
Paper-mirror/paper-sync commits: 9dbff24, c0a8688, 8810e90); those touch only
the run record, not the fix or verification under review. This review is of the
fix + verification + record as they stood at 8e6d8cc, with the newer record
edits noted where they change a finding.

## Verdict

**APPROVE.**

The fix is at the right boundary (client decode, host contract strict), the
empty-provider upgrade cannot leak into a picker or policy write, the regression
tests genuinely fail on the pre-fix payload, the root cause is recorded honestly
(including the run's own earlier wrong analysis), and all gates are green. No
blocking findings.

---

## 1. Is the fix at the right boundary, and is the empty provider safe?

**Right boundary — yes.** `upgradeLegacyEvidencePayload` runs inside
`decodeEvidencePayload` and `saveEngineConnection` (packages/plugin/client/evidence-client.ts:47-81,297).
The domain `PolicySchema.mainModel` stays `Schema.NullOr(MainModelSchema)`
(packages/domain/src/policy.ts:30), and packages/plugin/lib/evidence.js is
unchanged (it has emitted the struct since c1a4fec). The host contract is not
weakened.

**Empty provider is safe — traced to the end.** The upgraded
`{provider:"", model:label, label}` lives only in the decoded
`evidence.policy.mainModel` of the four evidence payloads. I traced every
downstream consumer:

1. **The three broken tabs never touch it.** Routing/Activity/Engine render via
   packages/ui/src/EvidencePages.ts, which has **zero** references to
   `mainModel` (`grep -c mainModel` = 0). The struct is decode-only and
   inert on those surfaces.
2. **The picker/write path does not read it.** The main-model chip, editor and
   policy write live on the Overview tab, which fetches `/api/router/overview`
   raw (F-26V-05), not through `fetchEvidence`, so it is not upgraded. Its
   write path is `patchFor("mainModel", value, models)` =
   `models.find(m => m.model === value) ?? null` (packages/ui/src/Overview.ts:180-187):
   it **reconstructs** the struct from the models catalog, never from
   `evidence.policy.mainModel`.
3. **Even a hypothetical leak is refused, not accepted.** The host write
   validation `validMainModel` (packages/plugin/host/policy-api.ts:22-26 and
   packages/plugin/lib/host.js:33-41) requires `provider.length > 0`, so
   `{provider:""}` would fail as `PolicyInvalid("mainModel", …)`.

DEC-26-01's claim "the host never accepts this shape back, so it cannot leak
into a write" is **true**, and I confirmed it two independent ways (the write
path never reads the evidence struct; the host write rejects empty provider).
One precision worth recording: the *schema* (MainModelSchema) would accept an
empty provider, so the safety comes from the write path + host validation, not
from the schema. That is fine for this fix but should be noted if MainModelSchema
is ever tightened.

## 2. F-26V-01 — is the dead engine-save upgrade acceptable, and does the record overclaim?

**Acceptable for a P0, and the record does not overclaim.** The GET upgrade is
the live fix and it is what restores the three tabs; the `saveEngineConnection`
upgrade is dormant protection. I confirmed the verifier's trace:
`saveEngineConnection` has no call site outside
packages/plugin/client/evidence-client.test.ts, and `EngineSave`
(packages/ui/src/EvidencePages.ts:1321-1354) does its own
`fetch("/api/router/engine")` and on 200 only calls `announceEngineRefresh()`
+ `SaveSucceeded()` — it never decodes the POST body at all.

The record is honest rather than overclaiming:
- R-26-01 tests list "engine save decodes a pre-Run-23 host payload" as a unit
  test, not a live claim.
- verification.md §4 and E-26-07 both say the POST path is "unused by the live
  UI" and the run.json `verification.limits[1]` states it is "NOT live-verified".
- F-26V-01 is recorded as MEDIUM with disposition DEC-26-02.

The only mild criticism is that adding a tested-but-dead branch is scope creep in
a P0; the cleaner P0 would have been to omit the save-branch upgrade entirely.
This is a non-blocking follow-up, already carried as F-26V-01/DEC-26-02.

## 3. Is the regression class prevented? Can the tests fail? Would a contract test have caught the drift?

**The tests genuinely fail on the pre-fix payload.** Mutating the upgrade away:
- "a pre-Run-23 host payload is upgraded, not rejected" — without the upgrade,
  `decodeRoutingPayload` sees a string `mainModel`, `PolicySchema` throws,
  `fetchEvidence` returns `{ok:false}`, and the `ok()` assertion throws. **FAIL.**
- "legacy empty mainModel label reads as no model selected" — same path. **FAIL.**
- "engine save decodes a pre-Run-23 host payload" — without the upgrade the
  SchemaError lands in the outer catch as "Cannot reach the router host." and
  `ok()` throws. **FAIL.**
- "unknown mainModel shape is still a decode failure" (42) is a guard, not a red
  test: it passes before and after, which is its purpose (no blanket coercion).

The verifier independently reproduced red→green by importing
`git show 22d3503^:…evidence-client.ts` (verification.md §3.3).

**A schema/payload contract test would NOT have caught the original drift on its
own.** The drift was a *deployed version skew*: a host process (pid 859, started
10:57 on c035335, pre-Run-23) still emitting the string, while the browser
reloaded a rebuilt client bundle served from disk. The host *source* at HEAD has
emitted the struct since c1a4fec and the client *source* expects it, so any
source-level contract test (host-emits-struct + client-decodes-struct, exactly
what the new host struct guard and client tests pin) is green on both generations
in isolation and cannot see that a *running* process is older than a *served*
bundle. The new tests do freeze the boundary going forward — the host struct
guard prevents a source regression to the string, and the client upgrade tests
prevent a source regression that rejects it — but they are not a substitute for
the real preventive (see §4). What would have caught it: a live post-deploy smoke
that boots host+bundle together, or a host↔client build-id handshake, or the
restart-after-schema-change discipline.

## 4. Root-cause honesty — is this a codebase defect, and should a gate have caught it?

The record is **honest and accurate**: analysis[3] names the value (a string
mainModel) and explicitly corrects the run's earlier wrong address ("the run's
suspicion was right about the value … but wrong about the address …
evidence.js at HEAD already emits the struct … so there was no HEAD payload to
patch"). E-26-05 pins the mechanism with a marker probe and the c035335→HEAD
schema delta.

Is it a codebase defect? It is a **deployment/operational gap, not a source
bug**: the repo has no host↔client version agreement and no restart prompt after
a schema-affecting change, so a stale-host/fresh-bundle skew surfaces only as an
opaque "Evidence payload did not match the shared schema". Should a gate have
caught it before Owner? **Arguably yes** — every current gate (tsc, build-client,
unit suite, run-state, paper-sync) is source-level and cannot see the deployed
skew. This run documents the gap but does not close it (appropriate for a P0);
it is a genuine non-blocking follow-up.

## 5. Record and scope

- **Stages** S1–S6 done, S7 in progress; all scaffolded and filled. ✓
- **Evidence** E-26-01…07 present (captures committed under runs/26-…/evidence/,
  verification under evidence/verification/). ✓
- **Follow-ups** F-26V-01…05 recorded, honestly (the verifier's own limitations
  are carried as follow-ups). ✓
- **No unrelated edits**: 22d3503 touches evidence-client.ts(+48), its test(+74),
  the rebuilt bundle, evidence.test.js(+15), plus run captures and run.json. The
  2.3M-char bundle is the expected build artifact. ✓
- **Honesty about the earlier wrong analysis**: yes (analysis[3]). ✓
- **Minor record defects (non-blocking)**:
  - E-26-04 says "full suite 320/320"; the verifier measured 325 and I measured
    326 (the +1 is a paper-sync coverage test added in the lead's later commits).
    E-26-04 is stale against the actual suite.
  - Two evidence entries share id **E-26-07** (both verification).
  - At 8e6d8cc `paperSync` was `{status:"pending", nodes:0}`; the mirror now
    exists (paper-map/paper-snapshot, 8 nodes) and `paper-sync check` passes,
    but the note "Paper p-11-0 is not mirrored yet" (line 326) is left stale
    against the now-`synced` field — the lead updated the field while editing.
  - R-26-01 carries no architecture/UI/stack/phases/TDD (the R1c spec). For a P0
    hotfix this is understandable, but the DoR/DoD waiver the P0 corrections
    require is not recorded on the run.

## 6. Gates (run by me at 8810e90)

| gate | command | result |
|---|---|---|
| source tsc | `node node_modules/typescript/bin/tsc -p tsconfig.json` | exit 0 |
| test tsc | `… tsc -p tsconfig.test.json` | exit 0 |
| build-client byte-identical | `node scripts/build-client.mjs` before/after shasum diff | 2,316,058 chars, **byte-identical**, git diff clean |
| full suite | `node --experimental-strip-types --test <31 files>` | **326 pass / 0 fail** (task expected 325; +1 from a later paper-sync coverage test) |
| run-state | `node scripts/run-state.mjs runs/26-…/run.json` | valid, exit 0 |
| paper-sync 20/21/23 | `node scripts/paper-sync.mjs check` | each "matches run.json (24 nodes)" |
| paper-sync 26 | `… check runs/26-…/run.json` | "matches run.json (8 nodes)" (mirror now exists) |

## Blocking

None.

## Non-blocking

1. **F-26V-01 / DEC-26-02 (medium)** — dead `saveEngineConnection` upgrade; wire
   `EngineSave` through it or delete the dormant branch.
2. **Root-cause gap** — no host↔client build-id/version handshake, no
   restart-after-schema-change step, no live post-deploy smoke; a future
   schema-affecting change will surface the same way. Not fixable inside a P0,
   but should become a release-checklist item or a live smoke gate.
3. **Record hygiene** — dedupe the two E-26-07 ids, correct E-26-04's suite count
   (320 → 325/326), reconcile the stale "not mirrored yet" note with the now
   synced paperSync field, and record the P0 DoR/DoD waiver (plus
   architecture/UI/stack = none) on R-26-01. F-26V-03 (literal \n in 22d3503's
   message) is cosmetic and needs no re-commit.

## Three next fixes

1. **Wire `EngineSave` through `saveEngineConnection`** (or delete the dead
   branch) so the POST upgrade and its error mapping are actually exercised, then
   add a Scene/Story assertion for the save result — closes F-26V-01.
2. **Add a host↔client contract handshake** (a build/rev id the host exposes and
   the client asserts, or a restart-on-schema-change release step) plus a live
   post-deploy smoke that boots host+bundle and loads the Router page, so the
   stale-host/fresh-client class is caught by a gate, not by Owner.
3. **Record the P0 waiver and fix the evidence ids/counts** in run.json
   (E-26-07 dedupe, E-26-04 count, paperSync note, R1c architecture/UI/stack =
   none), then fold this verdict into `reviews[]`/`reviewRegister` (R6b) so
   the run is closed with traceability.
