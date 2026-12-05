# Paper drift cleanup — 2026-11-28

Paper file 01M886MM65ERCVH3JBN3RP81N8. Every change below is Paper-only; repo code untouched.
Canonical pages p-2-0 / p-4-0 were not touched.

## T1 — task board (p-5-0)
| Node | Before | After |
| --- | --- | --- |
| E3S-0 | "Run 08 ready." | "Run 10 ready." |
| N3C-0 | T-015 card parked in the Done column header | moved to Ready list frame E3R-0 |
| N3J-0 | "T-014" | "T-015" |
| N3E-0 | Run 09 Done description | "lead · task T-015 · Ready 2026-11-28 · UI SDK select parity · run page p-L-0" |
| E3O-0 / E3W-0 | Ready 1 / In progress 0 (unchanged, verified) | — |

## T5 — intent backlog (p-5-0)
| Node | Before | After |
| --- | --- | --- |
| E5X-0 (T-011) | "M" placeholder | "Undefined intent — T-011 has no description. Not actionable…" |
| E6F-0 (T-012) | "M" placeholder | "Undefined intent — T-012 has no description…" |
| E70-0 | "Run 01 closed… UI SDK + live slot mount in T5" (stale) | current backlog statement |
| E3Z-0 | "No active run. Next run starts from T5." | "Run 10 (T-015) is Ready…" |

## Run pages 01–07 — leftover template placeholders
| Page | Node | Before | After |
| --- | --- | --- | --- |
| p-B-0 | COW-0 | template copy instruction | Run 01 identity note |
| p-H-0 | LMW-0 / LMT-0 | "NN — NN-slug" / "T-###" | "Run 06 — 06-engine-provider" / "T-006" |
| p-I-0 | LXT-0, LXI-0, M4C-0, M5E-0, M6T-0, LXS-0, LXF-0 | placeholders | Run 07 / T-009 values |
| p-J-0 | MCK-0 | "T-###" | "T-013" |
| p-K-0 | MRP-0 | "T-###" | "T-014" |

## p-G-0 — state machines
- SM5 "Engine capability states" board N12-0 created (run 09 gap) — see run 09 stateMachines evidence.
- SM3 addendum added for Run 08 persistence states.
- SM1 / SM2 / SM4 not audited row-by-row in this pass; no edits made (canonical, Owner approval needed).

## Remaining (needs decision or approval)
- T-003 card has no visible description (only title); T-011/T-012 are undefined stubs — define or delete.
- SM1/SM2/SM4 need a row-level audit against routing.ts / route-application.ts / policy-api.ts.
- Run pages 02–05 were not checked for stale narrative text (identities exist).

## Stage checkboxes (verification drift)
- Run 08 page M70-0: S3–S6 boxes checked with one-line evidence (MBM, MBL, MBK, MBJ).
- Run 09 page MM5-0: S2 (MQS), S3 (MQR), S4 (MQQ), S5 (MQP), S6 (MQO), S7 (MQN) checked with evidence; "Shared tasks named" (MP8) checked.
- Run 06 page p-H-0: all 7 stage boxes checked (recorded in run.json).
- Run 07 page p-I-0: all 7 stage boxes checked (recorded in run.json).

## Verified counts after cleanup
- T1 Ready 1 (T-015 Run 10), In progress 0, Review 0, Done 12.
- All runs/*/run.json validate with scripts/run-state.mjs.


## Remaining placeholder sweep (runs 08/09)
- p-J-0: MFT-0, MH0-0, MI2-0, MCN-0, M91-0 replaced template text with Run 08 values.
- p-K-0: MUY-0, MW5-0, MX7-0, MRS-0 replaced with Run 09 values.
- Sweep after fix: zero "NN-slug"/"T-###" placeholders on p-B-0..p-L-0.


## p-G-0 audit
- SM1/SM2/SM4 audited against routing.ts / route-application.js / policy-api.ts; no semantic drift found.
- Proposed canonical edits (need Owner approval): docs/assets/paper-g0-audit-2026-11-28.md

## p-G-0 applied (Owner approved 2026-11-28)
- SM1 GKG-0, SM2 GND-0, SM4 GSI-0 header notes updated with the 2026-11-28 audit.
- SM1 floor row GMI-0 collapsed back to 27px; its detail nodes moved to frame N3K-0 below the table.

## Correction (2026-11-28, after Owner asked)
T-003 / T-011 / T-012 were mislabeled as T5 intents in the first pass. Node ancestry:
- EYS-0 (T-003) -> EYR-0 -> E4C-0 -> E47-0 (T1 Done). Run 02's record names T-003 as its Done task.
- E5V-0 (T-011) -> E5U-0 -> E47-0: nested task chip inside the Done Process 03 card ("Integrate agent team…").
- E6D-0 (T-012) -> E6C-0 -> E47-0: nested task chip inside the Done Process 04 card ("Scaffold run artifact…").
They are not backlog intents and have no descriptions anywhere in Paper or the repo; the "M" text is an original placeholder inside those chips. The earlier "Undefined intent" text was reverted to "M".


## Dismissed (Owner, 2026-11-28)
T-003 / T-011 / T-012 and the bare "M" chips are artifacts of the early, flawed task-board process. No action: ignored. Do not treat them as backlog or drift.

