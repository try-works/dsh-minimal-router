# Run 12 review — Effect UI effects: policy writes as Commands (re-audit)

Reviewer: `run12-reviewer` (independent; no code changes)
Task: T-017 · Run: `12-effect-ui-effects` · Requirements: R-12-01…03
Commits under review: `dc8b979` (feature) + `27b84ed` (docs) + `c1394f2` (repairs)
Date: 2026-11-28
Verdict: **APPROVE** (with two residual LOW items recorded, none blocking)

## What the repairs changed and how I verified

Read the full `c1394f2` diff; re-ran the suite and both typechecks myself on the committed tree:

    node --experimental-strip-types --test <27-file list>   # 258/258 pass, 0 fail (4.6 s)
    tsc -p tsconfig.json                                    # exit 0
    tsc -p tsconfig.test.json                               # exit 0
    grep -c saveResult packages/plugin/client/index.js      # bundle rebuilt (3 hits)
    git status                                              # clean

Independently checked each repair claim:

| # | Repair claim (lead) | Evidence | Result |
| --- | --- | --- | --- |
| 1 | Duplicate Scene error test removed; Story asserts `model.saveError` for 409 | `Overview.scene.test.ts` ends at the floor-bar test; new `test` in `Overview.test.ts:50-66` asserts `saveError` copy; the `policyError` prop scene test (:42-52) still exercises the prop path | PASS |
| 2 | `patchFor`/`saveResult` extracted and unit-tested | `Overview.ts:111-143`: both exported; test asserts 200 success (rev 2 decoded), 409 conflict (`policy.rev` 7), invalid-200 (policy not decoded), patch keys, `advisoryModel` → `{}` | PASS |
| 3 | 409 adopts conflict policy; message says "the latest policy has been loaded"; pending guard; payload decoded via `PolicySchema` | `saveResult` decodes `record.policy` with `Schema.decodeUnknownSync(PolicySchema)` (`:122-128`); `PolicySaveFailed` message at `:246-249`; `pending: false` in both `PolicySaved` and `PolicySaveFailed`; handlers bail out when `$.model.pending` (`:216-239`); conflict policy adopted via `...(policy === null ? {} : { policy })` | PASS |
| 4 | R-12-02 acceptance narrowed to Story assertion | `run.json` R-12-02 acceptance now reads "Story asserts the error state (Scene cannot seed model state)"; tests list updated | PASS (narrowed, honest) |

## Requirement verdicts (re-audited at c1394f2)

| Req | Verdict | Basis |
| --- | --- | --- |
| R-12-01 | PASS | Single `fetch` inside the `SavePolicy` body (`:150-160`); handlers issue `.run(SavePolicy.make(...))` with `expectedRev` from the live Model (`:216-239`); `init` is a plain object; the fetch-not-called Story still proves `update` purity; bundle rebuilt and synced |
| R-12-02 | PASS | Success: Model unchanged until `PolicySaved`, server policy replaces local (rev 2 adopted). Failure: 409 keeps rev, sets inline copy, adopts the conflict policy, clears `pending`. `saveResult` mapping is directly unit-tested (200 / 409 / invalid-200). Story asserts `saveError` copy (not just the prop path). Inline slot is visible in the committed 1440 capture from the original live run |
| R-12-03 | PASS | No `CustomEvent`/`dispatchEvent`/`router:policy-save-failed` anywhere in source or bundle (verified at dc8b979; unchanged since). The bundle was rebuilt in c1394f2 and confirmed fresh |

## Residual items (non-blocking)

### F-12-01 (LOW, view-level) — `router-save-error` has no `role="alert"`
`Overview.ts:382` renders `<div class="router-save-error">` with no ARIA role, so the 409 copy is not announced to assistive tech (flagged V-12-04 in verification; unchanged by c1394f2). Cheap fix; fold into the follow-up card.

### F-12-02 (LOW, guard semantics) — silent drop of a second write while in flight
The pending guard (`$.model.pending`, `:216-239`) drops a second write message silently when one is in flight: the chip value is bound to the Model, so a rapid second pick shows neither the pick nor an error until the first save resolves. No test asserts the guard (`grep pending packages/ui/src/*.test.ts` → no hits). This is a deliberate simplicity/robustness tradeoff, not a defect, but a Story asserting "a second CommittedScope while pending issues nothing" would lock it in. If the run owner accepts silent drop, record it in S5; otherwise add the Story.

### F-12-03 (LOW, UX copy) — overlapping user picks
With the pending guard, a second pick while in flight is dropped; the user who picks "Local and remote models" inside a round-trip sees no feedback. If this proves annoying, queue a second issue on resolution instead of dropping.

### F-12-04 (INFO, carry-over) — dead `policyError` plumbing
`policyError` is still declared on `Overview` props and `RouterPage` state but only set to `null` (`RouterPage.ts:208`); kept for compat. Already deferred to the follow-up card in run.json (LOW, H). Accept as-is.

### F-12-05 (INFO, carry-over) — `PolicySaved`/`PolicySaveFailed` naming
Vendor naming table prefers `Succeeded`/`Failed` + definition (`SucceededSavePolicy`); kept for symmetry. Non-blocking.

## Evidence on the record

- `runs/12-effect-ui-effects/verification.md` (run12-verifier) — PASS for all three requirements at dc8b979: live 200 write → rev 2 adopted, chip changes only after response; live 409 probe (out-of-band POST then UI pick) → `.router-save-error` renders inline copy, chip unchanged, retry still sends `expectedRev:2`, server stays rev 3; `router:policy-save-failed` count 0 across success and two failures. Concurrency caveat in the file names the uncommitted-tree window (259 tests / 257 pass); the current committed tree at c1394f2 is 258/258 clean and is what I verified.
- Live capture `docs/assets/runs/12-effect-ui-effects/policy-command-write-1440.png` (1440×900) — shows the updated sentence and the open select; the same post-write state as the verifier's `/tmp/run12-verify-policy-command-1440.png` (sha256 0315f371…). The capture is from the pre-repair tree, but the repair changes only `saveError`/`pending` plumbing, not the sentence render path; no re-capture is required for APPROVE.
- `run.json` reviewRegister (REV-12-01, verdict `revise`) is stale relative to this APPROVE; the lead should flip it to `approve` when closing the review stage, with this review.md as the basis.

## Verdict

**APPROVE.** All three requirements pass at c1394f2; the two repairs that matter (testable mapping + 409 recovery + pending guard) are correctly implemented and tested; the Scene claim is narrowed honestly. Nothing blocks Owner approval. Remaining items are LOW and folded into the follow-up card.

---

`REV-12-01` (re-audit) · reviewer `run12-reviewer` · scope code+tests+live · commit `c1394f2` · verdict APPROVE · 0 blockers, 4 non-blocking findings (3 low, 1 info)
