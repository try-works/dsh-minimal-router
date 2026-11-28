# Run 09 review — 09-model-capabilities (independent reviewer: run9-reviewer)

Date: 2026-11-28. Scope: R-09-01..04. Verifier: run9-verifier (PASS, runs/09-model-capabilities/verification.md).

## Verdict: APPROVE

251/251 tests pass; both tsc -p tsconfig.json and tsconfig.test.json exit 0. Capture engine-capabilities-1440.png inspected (strip renders CAPABILITIES / SOURCES / both engine surfaces answered). Independent verifier PASS on all four requirements.

## Per-requirement

- R-09-01 engine/health capabilities + Engine strip/warning — PASS. Engine view/health carry capabilities report; scene test + health route verified by verifier; strip visible in capture.
- R-09-02 drift fingerprints + last-good + tests — PASS. Adapter fingerprints model_type/max_model_len/model_context_length; missing-key path returns lastGoodModels with stale+drift.missingKeys; adapter test + scene test assert it.
- R-09-03 invalidation on resident change + test — PASS (code verified, test gap noted). syncCapabilities() in packages/plugin/lib/index.js:190 compares sorted resident signature after refreshTelemetry and calls engineAdapter.invalidateCapabilities()+refreshCatalog() on change. First-run (null signature) records without invalidating — documented by verifier. Adapter invalidate test exists; the index.js sync hook itself is NOT directly unit-tested.
- R-09-04 image serialization + probe evidence — PASS. serializeMessages maps image blocks to image_url data URLs; adapter unit tests + independent verifier probe (Inkling answered about the red PNG). Probe note: verifier found empty reasoning chunks with reasoningTokens=60 reported — usage is reported but reasoning text does not stream; non-blocking.

## Findings

- P2 (minor, non-blocking): getModelCapabilities() is invoked up to 5 times per health() call and once per engine() call — wasteful and re-reads engineModelInfo each time; hoist into a single local.
- P2 (minor, non-blocking): syncCapabilities() is not unit-tested directly in packages/plugin/lib/index.test.js; only the adapter-level invalidateCapabilities is covered. An index-level test (resident signature change → invalidate + refreshCatalog) would close the gap.
- P3: Engine health route reports drift as boolean only (drift: report.drift !== null) — the scene UI does the same; the missingKeys detail is lost on the health surface. Acceptable for a summary, but worth recording.
- P3: EvidencePages.ts renders duplicated inline style block for .router-engine-capabilities (CSS class plus inline styles) — cosmetic; no behavior impact.
- P3: adapter modelInfo fallback omits inputModalities when cached entry lacks it (modelInfo uses ["text"] default) — prepareCall uses cache entry; acceptable.

## Recommendation

APPROVE. Merge. Suggest the two P2 follow-ups (hoist getModelCapabilities, index-level sync test) as T5/M-later work, not blockers.
