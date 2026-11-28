# Run 12 review — Effect UI effects: policy writes as Commands

Reviewer: `run12-reviewer` (independent; no code changes)
Task: T-017 · Run: `12-effect-ui-effects` · Requirements: R-12-01…03
Commit under review: `dc8b979` (feature) + `27b84ed` (docs/evidence)
Date: 2026-11-28
Verdict: **REVISE** — the Command architecture is right and the live write is proven, but one claimed acceptance item is not covered by the test that claims it, and the Command failure contract has three unguarded edges.

## Scope and method

Read the full diff of `dc8b979` /`27b84ed`; re-ran the full suite and both typecheck configs myself; grepped the source and the shipped client bundle for the removed bridge and stray fetches; read the vendor `@effect/ui` Command/Scene internals the implementation relies on; inspected the live capture. No files other than this review were written.

Commands and results (my run, not the author's):

    node --experimental-strip-types --test <package.json test list>   # 258 tests, 258 pass, 0 fail (612 ms)
    tsc -p tsconfig.json                                             # exit 0
    tsc -p tsconfig.test.json                                        # exit 0
    grep -n 'fetch(' packages/ui/src/Overview.ts                     # 1 hit, line 129 (SavePolicy body only)
    grep -n 'CustomEvent|dispatchEvent|router:policy-save-failed' packages/ui/src/Overview.ts packages/plugin/client/RouterPage.ts
                                                                     # no hits
    grep -n 'PolicySaved|PolicySaveFailed|SavePolicy' packages/plugin/client/index.js
                                                                     # bundle rebuilt: 46260-46284, 46332-46348
    inspect docs/assets/runs/12-effect-ui-effects/policy-command-write-1440.png
                                                                     # 1440x900; sentence reads
                                                                     # "Subagents can use remote models only."

## Requirement verdicts

| Req | Claim | Verdict | Basis |
| --- | --- | --- | --- |
| R-12-01 | Writes are Commands; `init`/`update` pure | PASS | Single `fetch` is in the `SavePolicy` body (Overview.ts:122-146); all four handlers issue `SavePolicy.make` via `$.evolve(...).run(...)` (195-211); story test asserts `fetch` not called from `CommittedScope` (Overview.test.ts:34-48). |
| R-12-02 | Typed success/failure, server policy replaces local, no rev drift | **PARTIAL** | Success: model unchanged until `PolicySaved`, then policy + rev from server (test 8-22; live capture rev 2). Failure: 409 keeps rev and sets copy (test 24-32), but the *rendered* failure is untested (F-12-01), the Command's own status/body mapping runs in no test (F-12-02), and a 409 discards the server policy it receives (F-12-03). |
| R-12-03 | Untyped bridge removed | PASS | Listener deleted from RouterPage.ts (diff hunk at old lines 298-305); no `CustomEvent`/`dispatchEvent` remains in Overview.ts; bundle has no `router:policy-save-failed`. |

## Findings

### F-12-01 — HIGH: the "Scene" evidence for the error render asserts the dead prop path, not the new `saveError` slot

`Overview.scene.test.ts:112-123` (`"scene: the inline error slot renders the conflict copy"`) passes `policyError: "Policy changed elsewhere — reopen the editor"` in props, clicks `Edit floorTps`, and expects that text. That text is rendered only by the **prop** branch inside the editor popover (`Overview.ts:358-360`). The slot this run added is `model.saveError` (`Overview.ts:181, 375-382`, class `router-save-error`), sourced from `PolicySaveFailed`.

Two problems:

1. The new test is a byte-for-byte duplicate of the pre-existing `scene: a policy error prop renders the conflict note in the editor` (`Overview.scene.test.ts:42-52`): same props, same click, same assertion. It adds no coverage.
2. The prop path it exercises is now **production-dead**: after removing the `router:policy-save-failed` listener, nothing sets `policyError` to a non-null value. `RouterPage.ts:158` declares the state and :208 is the only caller, `setPolicyError(null)`. So the only error surface a user can ever see is the untested `model.saveError` slot.

A Scene cannot reach the new slot: `vendor/effect-ui/src/testing/Scene.ts:8` — "A scene has no `send` and doesn't show the Model" — and `HtmlScene.make` seeds the Model only through `init(props)`. So "Scene asserts the error render" (run.json acceptance, R-12-02) is not met by the test as written, and cannot be met while the error lives only in the Model.

Repair (pick one, record the decision in S5):
- move the failure display to something a Scene can seed (a prop derived by the shell, or shared state), then assert both copy and absence of the stale-rev drift;
- or keep the Model field, drop the "Scene" wording, and replace the duplicate with a test that does prove something — e.g. a Story asserting the exact copy for 409, 0 and a generic status (three cases), plus a named follow-up task for view-level error coverage.

### F-12-02 — MEDIUM: the Command body is untestable by design, so `patchFor` and the status mapping run in no test

`SavePolicy` is `Command.make` + `Effect.tryPromise(() => fetch(...))` (`Overview.ts:122-146`). `vendor/effect-ui/src/Command.ts:1099-1101` (repeated 1142-1144) states the gotcha directly: "Effect.tryPromise(() => fetch(...)) compiles with R = never, but a Command written that way can't be faked. Put I/O behind a Service."

Consequences I could verify:
- `patchFor` (`Overview.ts:111-120`), the `response === null` → status 0 branch, the `body.ok === true && body.policy !== undefined` acceptance, and the 409/other-status mapping never execute in the suite. Both Story tests hand-build the result message (`Overview.test.ts:28, 43`), so they validate `update`, never the Command.
- Nothing asserts the issued args either (no `expectExact(SavePolicy.make({...}))` anywhere), so `expectedRev: $.model.policy.rev` is only proven by reading the code.
- Live evidence covers only the success path (capture, E-12-02); no capture or transcript shows a real 409 reaching `PolicySaveFailed`.

Repair: either declare a `Command.Service` with `success: OverviewMessage` and fake it with `toLayer` (the documented shape), or extract the pure pieces (`patchFor`, `parsePolicyResponse(status, body)`) and unit-test them — the second is the cheap, high-value half and closes the `{}`-for-unknown-key hole too.

### F-12-03 — MEDIUM: a 409 throws away the server policy it is given, and two quick chip edits produce a spurious "changed elsewhere"

The host returns the winning policy on conflict: `packages/plugin/lib/index.js:753-755` responds `409 {ok:false, conflict:true, policy: current}`. `SavePolicy` maps any non-`ok` body to `PolicySaveFailed({ key, status })` and drops `body.policy` (`Overview.ts:141-145`), so the UI cannot resynchronise: the only recovery is a reload, and the Story 409 test cannot catch this because it resolves a message with no policy.

Related race introduced by this change: handlers read `$.model.policy.rev` at issue time and the Model no longer advances optimistically (`Overview.ts:195-197, 199-211`). Two edits that overlap in flight both carry the pre-save rev; the server 409s the second (`packages/plugin/host/policy-api.ts:50`) and the user is told "Policy changed elsewhere — reopen the editor" for a conflict they caused themselves. Chip-to-chip editing (scope, then main scope) inside one save round-trip is enough to hit it. The previous optimistic bump hid this by accident — at the cost of the rev drift this run fixed.

Repair: on 409 with `body.policy`, adopt it (`PolicySaved`-like evolve to the server policy) and keep an "out of date, reload to continue" note; and keep a `saving` field in the Model so a new command isn't issued while one holds — `Command.ts` says there is no mode that ignores a run in flight and directs the Model flag.

### F-12-04 — LOW: the server payload is trusted without a Schema decode

`body.policy` is assigned straight into the Model typed as `Policy` (`Overview.ts:141-142`). The runtime does not decode command results before `update`: `vendor/effect-ui/src/internal/commandRun.ts` has no decode path, and `Overview.ts:213` evolves the Model with the raw value. A drifted or partial policy from the server therefore lands in `project()`, `sentence()` and the floor bar with no failure signal (e.g. a missing `floorTps` renders "undefined TPS FLOOR"). Decoding through `PolicySchema` and mapping a decode failure to `PolicySaveFailed` closes this at the boundary the message schema already implies.

### F-12-05 — LOW: leftover dead error channel and message naming

- `policyError` props survive on `Overview` (`Overview.ts:175`), `mount.ts:27,35` and `RouterPage.ts:158,208,259,286` with no non-null writer; it is dead state, and it is the only path F-12-01's test covers.
- `PolicySaved` / `PolicySaveFailed` break the documented message naming: a Command result is `Succeeded`/`Failed` + the definition (`SucceededSavePolicy` / `FailedSavePolicy`), per `vendor/effect-ui/AGENTS.md` (naming table). `SavePolicy` (imperative) is correct.

## Evidence gaps on the record (not code defects)

- `runs/12-effect-ui-effects/verification.md` did not exist when this review closed; `run12-verifier` was still running and only `verification-brief.md` is present. S6 evidence is therefore not yet reviewable; my PASS/PARTIAL line for the live path rests on the committed capture and on my own re-run of the suite.
- `docs/assets/runs/12-effect-ui-effects/policy-command-write-1440.png` is taken mid-interaction with the select popup open, so it shows the updated sentence ("Subagents can use remote models only.") but not the settled UI, the rev, or the POST response. The rev-2 claim is textual (E-12-02) and should be backed by the verifier's curl transcript; consider re-capturing after the popup closes and after a fresh GET.

## Verdict

**REVISE.** The core of the change is correct and well targeted: `init`/`update` are pure, the Command is issued from every write path, success adopts the server policy and rev, failure keeps the rev, and the untyped event bridge is gone (bundle included). Required before Erik approval:

1. F-12-01 — stop claiming Scene coverage for the error render; either make it Scene-testable or narrow the claim in run.json/verification and replace the duplicate with tests that prove the copy mapping (409/0/other).
2. F-12-02 — cover the Command's pure mapping (`patchFor` + response→message), by `Command.Service`/fake or by extracting and testing the pure functions.
3. F-12-03 — decide and implement the 409 recovery (adopt `body.policy`) and the in-flight guard; otherwise record the spurious-conflict behaviour as an accepted decision in S5 with a follow-up card.

F-12-04 and F-12-05 may be deferred to the same follow-up card if S5 records them.

---

`REV-12-01` · reviewer `run12-reviewer` · scope code+tests+live · commit `dc8b979`+`27b84ed` · verdict REVISE · 5 findings (1 high, 2 medium, 2 low)
