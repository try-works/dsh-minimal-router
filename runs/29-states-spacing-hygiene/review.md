# Run 29 — states-spacing-hygiene · independent review (rev29)

Reviewer: **rev29** (independent of author and verifier). HEAD **bda07e6**, code
under review **c1a6a10** (repair) + **f071693** (P0-P2) + **101ecb8** (P3-P4) +
**10ed0c2** (hint). Scope: code, states, harness, record.

## Verdict: APPROVE

No blocking findings. The error-fidelity implementation is correct, the forced
sweep cannot trivially false-pass, frame invariance is sufficient, the SM3 mirror
matches the code, and every gate is green (389/389). The five non-blocking items
below are record-hygiene and one UX-label issue; none undermines the run's claim.

---

## Blocking

None.

## Non-blocking

### N1 — DEC-29-08 is referenced but not recorded (record)
S5-1 claims "decisions DEC-29-01..08"; the code comment
(evidence-client.ts:140), the emptyHint commit (10ed0c2) and the empty-hint unit
test all cite DEC-29-08, but run.json's `decisions[]` stops at DEC-29-07. The
decision (restore the dynamic empty-state hint line lost by the empty
unification) is implemented and tested but absent from the decisions array.

### N2 — followUp numbering gap (F-29-03 / F-29-04) (record)
`followUps[]` jumps F-29-01, F-29-02 → F-29-05, F-29-06. The deletion of the two
now-dead scene tests ("scene: routing shows a defined empty state" / "scene:
activity shows a defined empty state") is only recorded inside the S2B T4 refactor
step; there is no F-29-04 followUp naming the deletion, and F-29-03 is also
unaccounted for. The replacement test ("scene: routing and activity empty states
use the shared wording", EvidencePages.scene.test.ts:203, with a source guard at
:210) is present and correct — only the record is incomplete.

### N3 — F-29-V6 is fixed but still listed open (record)
S6-1 says "F-29-V6 (wording) fixed" and the audit now reads
"min-height 44/44 · height 52" (docs/AUDIT-2026-11-29-ui-consistency.md:33,
fixed at 1940df4), but `verification.findings[]` still carries F-29-V6 and
`verification.closedFindings[]` omits it. Move it to closed.

### N4 — "Reload DSH" is a page reload, not a host reconcile (UX)
`data-router-reload` → `location.reload()` (RouterPage.ts:675-678). For a
contract/decode failure the recovery is a reload of the client bundle, not the
DSH host: if the skew is in the host's loaded modules, the page reloads and fails
again (a loop for the user). The core decision is right — Retry would be a
guaranteed no-op for a deterministic schema mismatch, so not offering it is
correct — but the label overpromises and the recovery path is only partial.
Suggest labelling "Reload page" (or wiring a real restart/reconcile signal).

### N5 — R-29-01 partial lacks an explicit S5 waiver (record)
"partial" is honest and well-justified (Models-empty is unreachable while the
remote catalog is configured — classifyEvidence evidence-client.ts:105-107 — and
Engine states were not captured live). But the acceptance "all five tabs captured
in empty, loading and error states" is unmet, and that gap is recorded only in
F-29-05 and verification.md, not as an S5 scope-cut with reason + approver as the
workflow requires. Add the waiver (or reword the acceptance to the verifiable
subset).

---

## Per-requirement assessment

### R-29-01 — every tab has loading/empty/error; an error says what failed (partial)

**Error fidelity — correct.** `schemaIssuePath` (evidence-client.ts:171-196)
walks the verified effect 4.1.6 issue tree (vendor/effect/dist/SchemaIssue.d.ts:
`Pointer`/Composite`/`AnyOf`/`Filter`/`Encoding` + leaves). It:

- **cannot loop** on a library-produced tree — each step descends into
  `record.issue` or `record.issues[0]`, both strictly nested and finite; no
  cycle exists in Schema's output (a defensive visited-set would be nice-to-have,
  not required).
- **cannot mis-attribute a field in this path** — fetchEvidence decodes through
  `decodeModelsPayload`/etc. (structs, not the `AnyOf` union), so the walk
  descends Pointer→Composite→Pointer and correctly accumulates the full dotted
  path. The unit test pins `field === "evidence.policy.mainModel"`
  (evidence-client.test.ts:215); the harness decode body `{kind:"models"}`
  correctly names the first missing key `backend`.
- **leaks no internals** — the message is the authored `DECODE_COPY` constant;
  the field is built only from string/number `path` segments joined with ".";
  `error.message` is never parsed or rendered (asserted by
  `assert.doesNotMatch(message, /Expected/)`, evidence-client.test.ts:217).

**"Reload DSH instead of Retry on retryable:false"** — directionally correct
(Retry is a no-op for a deterministic mismatch); see N4 for the label/recovery
gap. The non-retryable branch is Scene-tested (EvidencePages.scene.test.ts:188)
and mutation-proven by the verifier.

**State coverage** — honest partial; see N5.

### R-29-02 — audit measurements corrected (covered)
F-22-05 now reads min-height with rendered heights (audit:33, 133-134);
F-22-08 moved to F-29-02 with reason; no card/detail/record padding changed (the
R-29-02 guard holds — only state-card CSS/props touched).

### Frame invariance (DEC-29-03/06, F-29-V3)
`frameFor` (RouterPage.ts:117-127) supplies the tab's variant + live footer from
`lastGood`; EvidenceStatus consumes `variant`/`footer` (EvidencePages.ts:365-366).
The only placeholder-footer path is the honest "no payload yet" case (first-load
loading/error, frameFor:126), which is exactly what the tab would show before its
first successful read — sufficient, no wrong-footer path exists.

### SM3 mirror (p-G-0 GKB-0)
Accurate against the code: the empty guard widening (RouterPage.ts:281 special-case
removed; source guard at EvidencePages.scene.test.ts:210) and the overview
"loading → error on !ok read, error → loading on Retry" transition (RouterPage.ts
324-389, 429-430) both match the mirror; the "no field; retryable" row matches the
overview mount (retryable:true, no field).

---

## Gate output (rev29, at bda07e6)

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` | pass (0 errors) |
| `tsc -p tsconfig.test.json` | pass (0 errors) |
| `scripts/build-client.mjs` | **byte-identical** — sha256 `5bfba03a…48e4` before == after; `git status` clean |
| `pnpm test` (package.json script) | **389 pass / 0 fail**, exit 0 |
| `scripts/run-state.mjs` | **valid** |
| `scripts/paper-sync.mjs check` | **paper matches run.json (8 nodes)** |

Note: run.json `verification.gates.test` and verification.md §2.5 record
"387/387"; the current suite is 389 (the two are the syntax-gate parse tests from
c299eb7, in scope). Trivial record drift, not a gate failure.

---

## Three next fixes

1. Record **DEC-29-08** in `decisions[]` and add **F-29-03/F-29-04** (name the two
   deleted scene tests) to `followUps[]`, closing the numbering gap.
2. Move **F-29-V6** from `verification.findings[]` to `closedFindings[]` (fixed
   at 1940df4).
3. Add an explicit **S5 waiver** (reason + approver) for Models-empty-unreachable
   and Engine-states-not-captured — or reword the acceptance — and consider
   relabelling **"Reload DSH" → "Reload page"** (N4).

---

## Re-check (rev29, HEAD 22505f8 — post-repair)

All five findings from the first pass are closed; APPROVE stands.

- **N4 (label) — fixed at ffa2c16.** The action reads "Reload page"
  (data-router-reload → location.reload()); a new caption under the field line reads
  "Reloading only re-reads this client bundle — if the mismatch persists, restart DSH."
  (EvidencePages.ts RELOAD_HINT + .router-state-reload). The Scene test is renamed and
  now asserts the label, Retry-absent, the field line **and** the caption; verify-ui's
  decode assertion ("Reload page", no "Retry") is kept in sync so the forced sweep
  cannot regress. The copy is honest: it tells the user a reload only re-reads the
  bundle, and a host-side skew needs a DSH restart — no more label overpromise.
- **N1 (DEC-29-08)** — now in decisions[] (id DEC-29-08, the dropped empty-state hint
  restoration).
- **N2 (F-29-03/F-29-04)** — both now in followUps[] (F-29-03 hint-slot generalisation,
  F-29-04 the two deleted Scene tests + source guard). Note: the array order is
  01,02,05,06,03,04,07 (IDs present, not numerically sorted) — cosmetic only.
- **N3 (F-29-V6)** — moved to closedFindings (fixed at 1940df4); verification.findings is [].
- **N5 (S5 waiver)** — S5-2 records the scope cut with reason and approver ("Owner at
  approval"), carrying F-29-05; R-29-01 stays honestly "partial".
- The reload-label finding is recorded as **F-29-07** (status closed, closedBy ffa2c16)
  and the repair as **E-29-08**; reviewRegister REV-29-03 records this review's findings.

Gates re-run at 22505f8: tsc 0/0 · build-client byte-identical (sha256 216abd04…6996,
git clean) · suite 389/389 · run-state valid (S5 2/2) · paper-sync 8 nodes.

Trivial residual (not a finding): run.json `verification.gates.test` still reads
"387/387" while the actual suite is 389 (F-29-04/E-29-08 record 389). Optional tidy-up.

**Re-verdict: APPROVE.** Ready for Owner.
