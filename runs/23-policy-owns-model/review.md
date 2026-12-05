# Run 23 review — 23-policy-owns-model (T-028)

Reviewer: rev23 (independent; not the author, not the verifier)
Date: 2026-11-29 (Asia/Shanghai)
Commit reviewed: bc47eb0 (the requested HEAD). Note: the checkout HEAD has since
advanced to 021ceee via the lead's concurrent Paper-mirror commits
(e1f19bd/bade81d "mirror run state to Paper", 021ceee "record paperSync synced").
Those commits touch only `runs/*/paper-map.json`, `paper-snapshot.json` and the
run.json `paperSync` field — no source file — so the code under review is
identical to bc47eb0. Source code last changed at b72b86f.

Scope judged: R-23-01…R-23-05, DEC-23-01/02, record honesty, gates, scope.

## Verdict: APPROVE

The run does what DEC-23-01 says. The policy is the single source of the applied
remote model and the plugin config no longer defines a provider/model; the
mapper can no longer override the policy; the record honestly labels the scripted
proof and cites a real routed row consistent with the unchanged engine code; all
gates are green. Four requirements are covered by code + a named test that
actually asserts its claim + review; the fifth is honestly partial. The findings
below are non-blocking: one mischaracterised follow-up, one test-citation gap,
and two model-naming leftovers/record-staleness items.

## Blocking findings

None.

## Non-blocking findings

### 1. [Medium] R-23-05 migration is unreachable after the repair — F-23-02 mischaracterises the gap
b72b86f strips `config.policy.mainModel` before `createRouterRuntime`
(index.js:46-48), and there is **no persisted policy store** in the plugin
(grep confirms `createRouterRuntime` is only called from index.js:50; only
`connection.json`, `session-routing.json` and `ledger.jsonl` persist). So
`runtime.legacyMainModel()` is always null in a real boot, and the migration
block (index.js:475-484) never executes. The "unambiguous legacy label resolves"
evidence (verification.md §8, instances 52292/52293) was measured in round 1 at
36ff479 *through the config seed path the repair then deleted*. F-23-02 and
R-23-05's review note ("unambiguous resolves; unknown stays null") describe
pre-repair behaviour. The truthful current state: the migration logic
(`resolveMainModel`) is correct and unit-tested, but has no reachable input in
the shipped plugin — it is dead code until a persisted policy store exists. The
fail-closed half is unaffected and holds (null → no route → applied:false).
**Fix the record**, not just the code: either re-wire migration to a real
persisted-store input, or mark R-23-05 "not delivered" and delete the dead
wiring; in both cases correct F-23-02 to say "no input path", not "poll-dependent".

### 2. [Low] R-23-02's named test "invalid mainModel field rejected" does not assert its claim
run.json R-23-02 tests[] cites `policy-api.test.ts — invalid mainModel field
rejected`, but that file's "invalid scope/model fields are rejected" test
(policy-api.test.ts:47-62) exercises only `subagentScope: bogus`,
`mainScope: nope`, `advisoryModel: 42` — never an invalid `mainModel`. The
host runtime's equivalent (host.test.js:66-75) is the same. The Effect
`validMainModel` and host `validMainModel` write rejection are verified live
(verification.md §4, POST bad references → 400) but not by a named unit test.
Add an invalid-mainModel case to both tests, or drop/rewrite the citation.

### 3. [Low] A model-naming default is left in the shipped client's loading path
`packages/plugin/client/mount.ts:64` falls back to `fixturePolicy` for the
Overview's `initialPolicy` while `overview` is null, and `fixturePolicy`
(policy.ts:56) / the aggregate initial state (Policy.aggregate.ts:17) hardcode
`{provider:"deepseek-official", model:"deepseek-flash", …}`. This is a display
placeholder only — it never reaches `decide()` — but it still names a provider
and model in the client bundle, contrary to DEC-23-01's "the plugin defines no
providers or models". Make the placeholder model-agnostic (null mainModel).

### 4. [Low] `remoteReasoningEffort` is silently ignored, not warned
The stale-key guard (index.js:55) covers `remoteProvider`, `remoteModel`,
`remoteModels` and (added by the repair) `policy.mainModel`, but not
`remoteReasoningEffort`, which is also no longer read. R-23-01's implementation
text claims the guard "logs and ignores" remoteProvider/remoteModel/
remoteReasoningEffort. A stale config carrying the key is ignored silently. Add
it to the guard list (or fix the implementation text).

### 5. [Low] Record staleness: "310/310" vs the actual 313/313
verification.md §12.1 and run.json verification.note still report "310/310".
The suite at HEAD is **313/313** (the +3 are the Paper-mirror commits' new
`paper-sync` "matches run.json exactly" tests for runs 20/21/23). Harmless but
worth reconciling when the review register is recorded.

## Per-requirement assessment

| Req | Status | Code + test + review verdict |
|---|---|---|
| R-23-01 config carries no model identity | covered — with finding 4 | cordis.patch.yml clean; host `initialPolicy()` mainModel null; index.js strips `config.policy.mainModel` and warns on remoteProvider/remoteModel/remoteModels. Test "stale config model identity is ignored with one warning" (index.test.js:230) and "config.policy.mainModel is dropped, not seeded" (index.test.js:241) assert the behaviour (the latter is uncited in tests[] — the verifier's §12.7 #1). Finding 4: remoteReasoningEffort unguarded. |
| R-23-02 policy {provider,model,label} + label/no-model fallback | covered — with finding 2 | MainModelSchema + NullOr; project() renders label or "no model selected"; policy-api validMainModel. Scene test "null mainModel renders 'no model selected'" asserts the fallback (Overview.scene.test.ts:198); routing.test "remote decisions use mainModel" asserts provider+model. Finding 2: the "patch API validates" item lacks an asserting unit test. |
| R-23-03 picker writes discovered ref | covered | patchFor resolves value→{provider,model,label} (Overview.test.ts:122 asserts the mapping); draftError refuses unknown; RouterPage sources remoteModels from runtime discovery. Test "picking a discovered model writes the provider/model/label reference" (Overview.test.ts:214) + patchFor assertion. |
| R-23-04 remote route applies the policy ref, no override | covered | route-application map() returns `{provider: decision.provider, model: decision.model}` with no session/config pin or baseline (grep: remoteFixed/remoteSelection/captureRemote/currentSelection all gone). remoteDecision emits provider/model from policy.mainModel. Tests "a flash policy never yields the session's other remote model" (route-application.test.js:138), "a remote decision records the policy's model, not the session's" (:162) and "after a local turn, remote applies the policy model" (:405) assert it. |
| R-23-05 legacy label migration | partial — with finding 1 | resolveMainModel unique/ambiguous/unknown unit-tested (host.test.js:277-300); "partial" is honest in letter but its rationale now describes dead code (finding 1). |

## Gate output (own run, HEAD 021ceee = bc47eb0 code)

```
tsc -p tsconfig.json          -> exit 0
tsc -p tsconfig.test.json     -> exit 0
node scripts/build-client.mjs  -> exit 0 (wrote client/index.js; git status clean —
                                  committed bundle matches source; pre-existing
                                  import.meta/cjs esbuild warning)
node --experimental-strip-types --test <30 files>
                              -> 313 tests, 313 pass, 0 fail, exit 0
                                 (task expected 310; +3 = the concurrent Paper-mirror
                                  commits' paper-sync tests for runs 20/21/23)
node scripts/run-state.mjs runs/23-policy-owns-model/run.json
                              -> exit 0, "valid" (status review; S1–S5 done 1/1,
                                  S6 in_progress 0/2, S7 pending 0/1)
```

## Record honesty (question 4)

Honest. run.json evidence[] now (a) labels the scripted harness proof as "a
simulation, not a routed session" and (b) cites the real routed row
(session-49b3ff96-…:2, 2026-11-29T10:54:05.660Z, deepseek-flash over a session's
deepseek-v4-pro, applied:true, gate scope). Confirmed: the repair (6d00498..
bc47eb0) changed only index.js, index.test.js, Overview.ts, Overview.scene.test.ts
and the rebuilt client/index.js — **no mapper (route-application.js) or engine
(routing.js/host.js/policy-api.ts/domain routing.ts) file** — so the cited row is
consistent with the engine code at this commit. The only caveat (already recorded
in verification.md §12.5) is that the row's policy was seeded through the
now-dropped config path, so it cannot be regenerated on this commit without a
working provider credential.

## Scope (question 6)

In-scope ripple: domain schema/aggregate/routing, plugin host policy-api, lib
(host/index/route-application/routing/evidence), client (RouterPage/mount),
UI (Overview + scene/story tests), cordis.patch.yml, run.json. The evidence.js
DEFAULT_REMOTE_MODELS (deepseek-v4-pro fallback) removal and the
selectedModel/mainModel string→`.model` change are consequences of the schema
change and consistent with intent. No unrelated file touched. The one unrecorded
behaviour delta worth noting: the evidence adapter now reports the model *id*
(`mainModel?.model ?? ""`) where it previously reported the label — correct, but
not called out in the record.

## Three things I would fix next

1. **Retire or re-wire R-23-05** — add a persisted policy store that migration can
   read, or mark the migration dead and delete the wiring; correct F-23-02 and the
   verification note to state the input path is gone, not merely poll-dependent.
2. **Add the missing invalid-mainModel unit tests** in policy-api.test.ts and
   host.test.js, and fix R-23-02's tests[] to cite an asserting test.
3. **De-model the client placeholder** — replace mount.ts's `?? fixturePolicy`
   with a model-agnostic null placeholder, and add `remoteReasoningEffort` to the
   stale-key guard.

The lead should record this verdict in run.json `reviewRegister` (reviewer rev23,
commit bc47eb0, verdict APPROVE) per R6b; `agentsReconciled` is still false and
closeout/Paper architecture remain for S7/Done.

---

## Re-review (repair round, after rev23 APPROVE)

Reviewed: 7a06381 ("retire unreachable migration, add invalid-mainModel tests,
de-model the client placeholder") and the follow-up run.json edits through HEAD
8f0b735. Source unchanged between bc47eb0 and HEAD except the repair files.

### Verdict: APPROVE stands

All five repair points are correctly implemented and do not invalidate the
approval. Gates re-run green at HEAD (see below).

### Point-by-point confirmation

1. **R-23-05 retired — correct.** index.js no longer imports `resolveMainModel`
   and the discovery migration block is deleted; host.js drops the
   `legacyMainModel` getter and normalises any non-applicable mainModel to null
   with a "no persisted store / dropped config seed" comment; `resolveMainModel`
   remains an exported pure helper with an explicit "NOT WIRED" comment.
   Grep confirms `legacyMainModel` appears nowhere and `resolveMainModel` is
   referenced only in host.js:61 (definition) + host.test.js (tests). F-23-02 is
   corrected from "poll-dependent" to "no reachable input … wiring retired".

2. **Invalid-mainModel tests — correct.** policy-api.test.ts and host.test.js now
   each exercise four invalid mainModel shapes (bare string, label-less ref,
   empty-label ref, empty provider/model/label); host.test.js adds a per-case
   assertion message. R-23-02 tests[] now cites the two asserting tests.

3. **De-model — correct, and present in the committed bundle.** mount.ts replaces
   the `fixturePolicy` fallback with a model-agnostic `noModelPolicy`
   (mainModel null) and drops the fixturePolicy import. Committed
   `packages/plugin/client/index.js` contains `noModelPolicy` (2×) and zero
   occurrences of `fixturePolicy`, "DeepSeek 4.1 Flash", "deepseek-official" or
   "deepseek-flash"; `build-client.mjs` reproduces it byte-identically
   (git status clean after rebuild), so the earlier bundle caveat is resolved.
   policy.ts:56 and Policy.aggregate.ts:17 still hardcode deepseek-flash, but these
   are domain fixtures that never reach the client bundle or `decide()` — acceptable.

4. **remoteReasoningEffort guard — correct.** index.js stale-key list now includes
   `remoteReasoningEffort`, and the stale-config test asserts it (one warning).

5. **Counts — correct.** verification.md §12.1 and run.json verification.note read
   313/313 with the +3 explanation; the suite at HEAD is now 315/315 (other runs'
   tests) and green.

### On the R-23-05 status

`uncovered` / "NOT APPLICABLE in this build" is the honest status — better than
`partial`, which implied a delivered resolve-half that was in fact unreachable.
The rewritten acceptance ("if a persisted store or legacy seed is ever introduced,
re-open with that source named; until then the fail-closed null path is the
behaviour under test") is accurate: the fail-closed safety property is genuinely
delivered by R-23-02, and the run no longer claims migration it cannot exercise.

One remaining record-completeness note (non-blocking): retiring R-23-05 is a scope
cut from the original option-A plan (whose ISSUE analysis included migration).
Per the workflow ("every scope cut is written into S5 with reason and approver"),
it should also be recorded as an S5/R5 scope cut with Owner as approver (ideally a
DEC-23-03), not only in the R-23-05 fields and F-23-02. The reviewer register entry
REV-23-01 already cites finding 1 and the repair, so traceability back to this
review is intact.

### Gates (own run, HEAD 8f0b735)

```
tsc -p tsconfig.json          -> exit 0
tsc -p tsconfig.test.json     -> exit 0
node scripts/build-client.mjs  -> exit 0 (git status clean — bundle matches source)
node --experimental-strip-types --test <30 files>
                              -> 315 tests, 315 pass, 0 fail, exit 0
node scripts/run-state.mjs runs/23-policy-owns-model/run.json
                              -> exit 0, "valid" (status review; S1–S5 done 1/1,
                                  S6 in_progress 0/2, S7 pending 0/1)
```

### Remaining non-blocking items for S7/Done

1. Record the R-23-05 retirement as an S5/R5 scope cut with Owner as approver
   (DEC-23-03), not just in the requirement fields + F-23-02.
2. `agentsReconciled` is still false; the reviewer row should be added to R8 and
   reconciled before Done.
3. (Optional) Drop the deepseek-flash name from the two domain fixtures
   (policy.ts:56, Policy.aggregate.ts:17) if fixture purity matters; it is not a
   client or routing leak.
