# Run 25 — 25-context-page · CLOSING independent review

Reviewer: **reviewer** (not the author, not the verifier). Reviewed code commit
`b48a26d` (build `8d409e88…`). The working tree additionally carries the
**uncommitted** closing record: `runs/25-context-page/run.json` (status
`review`, R6b-10), `runs/25-context-page/review/verifier.md` (the verifier's
final PASS) and the `verifier7-*` captures. I reviewed both the code and that
record; I did not run the UI harness and did not modify implementation code.

Contract re-read: **14 · Context — spec** (`12L4-0`), **13 · Roles — spec**
(`12L3-0`), the run acceptance, DEC-25-08/10/11/12/13/14 and F-25-06.

---

## Verdict: **CHANGES REQUESTED** — record only; the code is APPROVE-worthy

The implementation at `b48a26d` meets the run's requirements and the verifier's
final PASS is credible; I re-derived the catalogue-derived defaults, the L3
depth mapping/gating and the Reset fix myself and they are correct. The blocking
problem is the **closing record**: with `run.json` at `status: "review"`, the
full suite fails two mandatory Review gates because the record lacks the UI
evidence declaration and the Paper coverage/content inventory.

---

## Gates (re-run by me at this tree)

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` / `tsc -p tsconfig.test.json` | **0 errors / 0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' \| sort)` | **644 tests, 640 pass, 2 fail** |
| `node scripts/paper-sync.mjs check runs/25-context-page/run.json` | **paper matches run.json (45 nodes)** |
| `node scripts/run-state.mjs runs/25-context-page/run.json` | **valid** (next S7-1) |

The two failures are record gates activated by the uncommitted `status: review`:

```
✖ content gate: 25-context-page declares its board and every stage card is traceable
  AssertionError: 25-context-page is at Review with no paper-coverage.json - its page is checklist-verified only
✖ ui evidence: 25-context-page declares a UI verification or a waiver
  AssertionError: 25-context-page is at review with no verification.uiEvidence and no verification.uiWaiver (>= 20 chars)
```

At the committed `b48a26d` (record still `in_progress`) those two gates are
skipped; the verifier's 642/640/0 reflected that state. Every code test still
passes (640/640 of the non-gate tests), including the new derivation, L3, Reset
and issue tests.

---

## What I verified in the code (independently of the verifier's PASS)

- **Catalogue-derived defaults (DEC-25-14).** `defaultSettingsFor(catalogue,
  options)` (`lib/settings-store.js:288-320`) derives l1 from the policy main
  model when the catalogue holds it, else the first id; l2/l3 from the first
  engine/configured-local id; l1 gets two ordered fallbacks and l2 one, all
  catalogue members; floors stay 35/45/40/30. A fresh store
  (`settingsLoad.source === "default"`) derives lazily on the first read once the
  live catalogue is known and validates the candidate before committing
  (`settings-store.js:386-409`, `lib/index.js:135-148`); a stored document is
  never re-derived. The live-shape test drives a catalogue with **no
  `flash-next`** and proves the served default document PUTs back unchanged with
  **200 and no rev bump** (`settings-budget.test.js:669-742`), and the offending
  chain entry is named (`settings-store.js:243-262`). This closes the blocker
  from my last review.
- **L3 depth (DEC-25-13).** `enabled ? 2 : 1` (`lib/index.js:919`), gated on the
  document's L3 value actually changing (`lib/index.js:1000-1020`), written via
  `ctx.settings.update("subagent", { maxDepth }, revision)` with `describe()`
  revision and `SETTINGS_CONFLICT` handling; a failure surfaces
  `issue{field:"roles.l3.enabled"}` on the saved document. Tests are **rule-based**
  on the DSH arithmetic (`delegationAllowed = parentDepth + 1 <= maxDepth`):
  maxDepth 1 refuses the depth-2 child, 2 allows it and refuses depth 3
  (`settings-budget.test.js:541-597`), and a Context-only save issues no settings
  update (`:747-758`). The verifier's live profile showed 1 after L3-off, 2 after
  L3-on, untouched by a Context-only save. This closes the off-by-one.
- **Reset after a failed save (SF-1).** `SaveFailed` keeps the committed `doc`
  for any non-409 status and only adopts it on a real conflict
  (`SettingsPages.ts:430-437`); the typed draft stays dirty. Tests cover 400 and
  500, and Reset after a successful-with-issue save (`SettingsPages.test.ts:
  389-445`). Test-covered: after a 400, Reset restores the saved values
  and clears dirty while the draft remains what the user typed until Reset.
- **Docs.** The `maxDepth` mapping is corrected to 2/1 with the DSH rule stated
  (`docs/DSH-UI.md:181`), the Advisor row is read-only planned (`:184`), and the
  L1 rows are documented as policy-owned (`:183`). Two accuracy gaps remain
  (SF-1/SF-2 below).

---

## BLOCKING (record)

### RG-1 — The run cannot sit at Review: the record lacks the UI evidence declaration and Paper coverage/content

- `run.json` now has `status: "review"` (uncommitted) but **no `verification`
  key**, so `scripts/ui-evidence.test.mjs` fails: "no
  `verification.uiEvidence` and no `verification.uiWaiver` (>= 20 chars)".
  The definitive verifier pass exists and is the natural evidence:
  add
  `"verification": { "uiEvidence": { "report": "runs/25-context-page/review/verifier.md", "instancePort": <the verifier's fresh-instance port> } }`
  (the test requires a numeric port and an existing report).
- `runs/25-context-page/paper-coverage.json` and
  `runs/25-context-page/paper-content.json` do not exist, so
  `scripts/paper-content.test.mjs` fails: "at Review with no
  paper-coverage.json — its page is checklist-verified only". The gate needs a
  coverage inventory of >= 100 board nodes with every live node declared (mapped
  or waived, no template boilerplate), and stage cards each carrying at least
  one token (R/DEC/F id, commit sha or test path) that also appears in
  `run.json`. Generate/verify with `scripts/paper-coverage-gen.mjs` and the
  run's `paper-map.json`; the run page p-10-0 already has the RT boards to
  inventory.
- The per-requirement traceability in `run.json` is also stale at Review:
  entries still say "7 passing", "three fallback slots", "the no-telemetry state
  is still open — review S1", "under repair for review B1" and "red against the
  owner's in-flight route repair", and `reviews: ["pending"]` despite R6b-10
  (referenced in the run's reviews array). Refresh R-25-01..07 implementation,
  tests and reviews to the shipped files and tests.
- The tree is uncommitted: the status/Review move and the verifier report must be
  committed with the record fixes; the reviewed code commit `b48a26d` itself is
  green.

**This is a record/paper-gate blocker, not a code defect.** Once those three
record items are added, the suite is green and the implementation is approved in
substance; the run can sit at Review awaiting Erik (not Done).

---

## SHOULD-FIX (non-blocking)

### SF-1 — The docs overclaim the L1 model/fallbacks display
`docs/DSH-UI.md:183` now says the L1 rows are "shown from the policy's main
model" and "the stored `roles.l1.model`/fallbacks are not displayed as if they
applied". The code still renders `roles.l1.model` and the stored fallbacks
(`SettingsPages.ts:109,114-129`); there is no policy model prop. On the
verifier's own live instance the derived l1 was the first engine id
(`Inkling-2-Mini…`), not necessarily the policy main model, and the value never
follows an Overview change. Either pass/render the policy main model read-only
(the honest version of the doc sentence) or correct the doc to "the stored value
is shown read-only; it does not apply; the main model is edited on Overview".

### SF-2 — The Advisor floor row still contradicts the Advisor row
`docs/DSH-UI.md:180` says "floor (L2, L3, **Advisor**) | `policyForRole`", but
`policyForRole` excludes the Advisor (`routing.js:148-156`, `ROLE_IDS =
["l1","l2","l3"]`) and the corrected Advisor row says none of these rows changes
routing. Change the floor row to "floor (L2, L3)".

### SF-3 — The L3 switch's default "on" is not applied to the profile on first boot
The derived default has `roles.l3.enabled = true`, the DSH `subagent` row
defaults to `maxDepth 1` (L3 blocked), and the new gating only writes when the
document's L3 value changes. So on a fresh install the Roles page shows L3
active while the profile is 1, and a Context-only save leaves it 1; the user must
toggle L3 off and on to apply 2. Either reconcile the derived document once
(e.g. on the first save after derivation) or read the profile's current
`maxDepth` and render the switch truthfully. The verifier's live check started
by writing 1, then 2, so it did not cover the initial-state mismatch.

### SF-4 — The typed mirror still has no catalogue/derivation parity
`packages/plugin/host/settings-api.ts` is unchanged: no catalogue/window
sources, no derived defaults, and it still accepts empty fallbacks and unknown
nested keys the runtime refuses. The shipped runtime is the stricter side, so
this is safe, but the "same rules" claim in `settings-store.js:1-12` remains
one-directional and there is no parity test. Align the schema (or record it as a
test-only mirror) and add the parity test.

### SF-5 — Wording and smaller carries
The saved hint still says "saved · rev N" (`SettingsPages.ts:555-560`), not the
policy rev; the no-window note still names no last sample; `F-25-07`'s text
("the shipped defaults must appear in at least one advertised source") is
obsoleted by DEC-25-14 and should be rewritten to the discovery-churn risk;
`F-25-04` (the canonical `--danger` page) is still open and was omitted from the
closing message's follow-up list.

---

## Eric-approval items (run stays at Review; not Done)

- **DEC-25-08** — fluid column (100%, max 620) instead of the spec's 620 px at
  x 278; acceptance #1 is written to the old wording.
- **DEC-25-10** — the corrected binding to the real DSH surface (no
  `dsh.agents.*` profile) and **DEC-25-13** — L1/Advisor read-only, L3 maxDepth,
  truthful controls. Acceptance #2 still names the spec-table fields; it must be
  reworded when Erik approves.
- **DEC-25-14** — first-boot defaults derive from the live catalogue, so the
  model names on spec boards 13/14 are illustrative; needs Erik's visual/
  contract approval.
- **DEC-25-09** (Erik, accepted 2026-12-02) still orders the literal profile
  write that DEC-25-10/13 replace on evidence; Erik must explicitly approve the
  replacement, or the record still contains two conflicting decisions.
- **F-25-06** — the spec board 12L3-0 binding table correction awaits the same
  approval; the docs are now broadly right but see SF-1/SF-2 first.

## Follow-ups (non-blocking)

- **F-25-01** build-id hashes lib+domain only (UI-only change invisible).
- **F-25-02** toolSubset/lazySummary (and the roles document's other fragments)
  stored but not consumed by the host; only the prune budget drives requests, and
  that budget is read at boot (SF-1 of the earlier review).
- **F-25-03** `parseInt` accepts "1junk" as If-Match.
- **F-25-04** canonical `--danger` page still #B42318 vs #B4261A.
- **F-25-05** the harness settings opener path passes partly by luck.
- **F-25-06** spec board 12L3-0 re-binding (above).
- **F-25-07** catalogue discovery churn (rewrite for DEC-25-14).

---

## Requirement coverage (closing)

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **PASS** | labelled switch, 11 chips, working editor with Apply/Cancel, measured 9-tool note |
| R-25-02 prune at append | **PASS** | controls live with the real window, reserve cap enforced, validation blocks Save |
| R-25-03 lazy summary + states | **PASS** | no-window and catalogue-stale states real and tested |
| R-25-04 L1/L2/L3, fallbacks, floor | **PASS** | catalogue-derived defaults saveable; L1 read-only; per-entry fallbacks/empty-slot; floors |
| R-25-05 Advisor | **PASS (read-only planned)** | no L4, strong, called-by Controller/spawned on demand, planned note |
| R-25-06 tokens / column / no header | **PASS (pending DEC-25-08)** | token gate, no header band, fluid column, 1440/390 verified by the verifier |
| R-25-07 states + If-Match | **PASS** | default PUT 200 (rev unchanged); 409/Reset; saving barrier; L3 depth 2/1; storage 500 |

---

## TDD honesty and test hygiene

The new code is covered by behavioural tests: the live-shape default save, the
derivation rules, the DSH-depth consequence tests, the no-write gating, Reset
after 400/500 and the issue path. No test depends on network, clock or a live DSH
instance (the settings service is injected). The only red tests are the two
record gates above. The verifier's live pass (fresh instance, oMLX up, profile
restored) corroborates the code-level checks.

---

VERDICT: CHANGES REQUESTED
