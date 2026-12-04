# Workflow — Paper-core runs

Status: **approved 2026-11-27** by Erik. This is the operating contract for
dsh-local-router. Paper is the record; DSH is the execution surface.

Source pages:

- Task board: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-5-0
- Run 01: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-6-0
- Run 02 (workflow): https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-7-0
- Run 03 (agent bridge): https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-8-0

The Paper pages are the diagrams and templates. This file is the durable written
contract; it does not replace the Paper artifacts.

## 1. Task first

Every run starts with a task card on Paper p-5-0 (T1). T1 contains **only tasks
that have a run page**; every card shows its `NN-slug` run and a link to that
page. Ideas without a run page live on **T5 Intent backlog** and are not tasks.
No code, design edit, architecture/design-system edit, tracked-file command or
review starts without a card and its run page.

- Erik may create the card, or the agent creates it when Erik asks for work in DSH.
- **Tracked artifacts:** `packages/`, p-2-0 screens, p-3-0 architecture, p-4-0
  design system, `docs/` and `AGENTS.md`.
- Reads, research, exploration and typo fixes are exempt.
- Do not create a new card for every shared task. Shared tasks are work packets
  under the run (see §7).

## 2. One card per bounded run

- A card is one bounded run: requirement through review/closeout.
- A new intent gets a T5 entry; it becomes a task only when its run page and T1
  card exist. A rejected run reopens the **same** card, logs the next run number
  and resets the affected stages.
- Global run numbers start at `01`, zero-padded, never reused.
- The earlier setup work is recorded as **Process 01–04**, not runs. It is
  archived reference, not part of run numbering.
- The first real run is `01-m0-mount-spike`. Run title format: `NN-slug`.
- Every run has its own page titled `Run NN — NN-slug`; the card links it.
- Run pages are duplicated per run and never shared.
- **Every run starts a DSH goal** before S3, naming the task, run and completion
  condition. The agent continues until Review with evidence, or records a real
  blocker. Do not end after announcing a next step; announcement is not progress.
- **Paper MCP is mandatory.** The profile exposes the Paper Desktop MCP server as
  `paper`; every agent verifies `mcp__paper__get_basic_info` before touching
  Paper. Paper exposes tools, not resources, so resource listing is not the
  health check. If the tools are missing,
  stop as P0 and fix the MCP entry/restart; do not substitute ad-hoc scripts or
  CLI calls for the task-board workflow.

## 2b. Pre-scaffold board-ID guard (mandatory)

Before writing any text into a new run page, assert that every id in
`run.json.paper.boards` resolves on that page:

1. Capture the page tree with `mcp__paper__get_tree_summary` for the run page root
   and save the JSON to a scratch file.
2. Run `node scripts/run-board-check.mjs runs/<NN-slug>/run.json <tree.json>`.
3. Only on `PASS` write scaffolding text. `MISSING`/`DUPLICATE` means the board
   map points at another run's nodes (this is how Run 08's page was edited during
   Run 09 scaffolding); fix `run.json.paper.boards` first.


## 2c. State-machine sync gate (mandatory)

`p-G-0` is canonical: SM1 routing, SM2 host route application, SM3 evidence/UI,
SM4 policy write, SM5 engine capability states. Whenever a run adds or changes a
state, transition, guard, retry or persistence path:

1. Update the matching SM board on `p-G-0` in the same run. Canonical edits need
   Erik's approval; without it, record the pending change on the run page and
   `run.json` and keep the run out of Done.
2. Record `stateMachines[]` in `run.json`:
   `{ id, boardId, status: "updated" | "none" | "not-updated", evidence }`.
   `scripts/run-state.mjs` fails Review/Done when an entry is `not-updated` or an
   `updated` entry has no evidence.
3. Runs with no state impact record `stateMachineImpact { status: "none", reason }`
   instead of an empty array.
4. Closeout: node ids must be re-readable and evidence linked; a stale canonical
   board means not Done.


## 3. Board columns and gates

Intent backlog (T5) → Ready → In progress → Review → Done. **Blocked is a tag**,
not a column. T1 has no Backlog column: an intent without a run page cannot be a
T1 task.

| Move | Entry gate |
|---|---|
| T5 intent → Ready | Run page created from p-A-0; testable acceptance, template, links, card on T1 |
| Ready → In progress | Owner assigned, analysis link, baseline evidence |
| In progress → Review | S1–S6 complete; review brief written; reviewer named and ≠ author |
| Review → Done | S7 complete; review approved; sync ledger verified; closeout receipt; R8 reconciled |
| Review → In progress | REVISE; repair round; recapture; same run |
| Any → Blocked tag | Reason, next action, date; cannot enter Review/Done while tagged |

Definition of Ready is not optional. A card that lacks owner/run page does not
belong in Ready.

## 4. Eight gates

Each template carries this standard order; a template may add checks, never
remove Review or Verification.

1. **Requirement & acceptance** — outcome, non-goals, acceptance, template, run.
2. **Analysis (S2A)** — investigate the actual codebase and stack: files, symbols,
   DSH APIs, provider configuration, Effect/Effect UI/UI SDK/Alchemy primitives,
   existing tests, integration points, unknowns and spikes. Produce **R1a**.
3. **Implementation plan (S2B)** — TDD plan derived from R1a: red/green/refactor,
   verification, files, symbols, phases. Produce **R1b**. No plan before analysis.
4. **Implementation** — code/design changes inside declared scope; no unrelated edits.
5. **Evidence & sync** — tests, UI captures, U-IDs, SYNC rows, receipts.
6. **Summary & decisions** — what changed, deviations, waivers, follow-ups.
7. **Verification** — typecheck/build, tests, Story/Scene, domain Story, manual,
   DevTools session for Effect UI behavior (session id, `get_state` → `dispatch` →
   `diff_state`, cross-check), review bundle.
8. **Review & closeout** — independent review, audit, repair, closeout, freeze.

Later gates cannot be checked while an earlier gate has no artifact, except a
recorded waiver. Analysis is mandatory even for a small run; a no-impact analysis
is still written and says what was checked.

## 5. Run page: template + R1–R8

Every run page is copied from the **Run template** page
[p-A-0](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-A-0)
before the card enters T1 Ready. The template scaffolds:

- R1 identity, acceptance, stage checklist and next action;
- **S1, S2A, S2B and S3–S7 artifact sections** with the required fields and evidence prompts;
- R8 execution/index/log;
- optional run scratch and per-subagent scratch boards (not evidence; see §9).

Copy the page, rename it `Run NN — NN-slug`, fill the placeholders, and update
the stage artifacts continuously. A blank run page is not acceptable; an empty
stage at Done is a finding.

**Stage-window rule.** At scaffold (Ready) only S1 (requirement & acceptance)
and S2 (analysis & plan) are filled — they are the gate into the run. Move the T1
card to **In progress** when S3 starts, and write each later stage's artifact
(S3 implementation, S4 evidence/sync, S5 summary, S6 verification, S7 review)
only inside that stage — at its start, during it, or at its end. Never pre-fill a
later stage during scaffolding, and never batch several stages' artifacts at
once; a checkbox is checked only when its stage is actually closed.

The reusable template boards are RT1 (run overview + S1–S7 artifacts),
RT2 (execution/index/log), RT6 (requirement spec R1c) and RT8 (analysis R1a),
with RT4/RT5 as scratch. **Keep p-A-0 up to date in the same change whenever the
workflow, stage fields or evidence requirements change**, and duplicate the
template boards into every new run page before Ready (never create a run page by
hand). Run 06's page carries RT1–RT2/RT6/RT8 duplicates under new board IDs.

The support boards:

| Board | Contents |
|---|---|
| R1 Run overview | identity, status, owner, reviewer, dates, summary, acceptance, next action |
| R2 Stage board & receipts | S1, S2A, S2B, S3–S7: artifact ID, state, receipt, gate, owner, audited yes/no |
| R3 Artifact index | every artifact: ID, type, location, producer, hash, status |
| R4 UI changes | U-NN-nn rows: screen, component, state, viewport, before/after, verdict |
| R5 Sync ledger | change → A row + D row + U-IDs → status, verifier, evidence |
| R6 Review, audit, repair | tier, brief/reply, five-part audit, repair rounds, waivers, closeout |
| R7 Run log | timestamps, commands, decisions, failures, parked children, links |
| S1, S2A, S2B, S3–S7 Stage artifacts | requirement, analysis (R1a), plan (R1b), implementation, evidence/sync, summary/decisions, verification, review/closeout |
| R8 Agent execution | subagents and shared tasks snapshot (see docs/AGENT-BRIDGE.md) |

The page links canonical artifacts; it does not copy code, screens or architecture.
Accepted captures and the run page freeze at Done. Later changes add an addendum
or open a new run.

## 6. Review, audit, repair

The **lead is always the task owner**. The lead assigns subagents when parallel
work helps, reviews their work, and remains accountable for the run. A reviewer
independent of the author still approves the lead's own work.

1. **Native DSH subagent** — use `subagent` (fresh brief); record the name and
   tier. This is the default. `subagent_fork` is reserved for the case where the
   child genuinely needs the parent's turns, and only with the spawn bound checked
   (`node scripts/spawn-first-request.mjs <proxy-log>`): measured 2026-12-01, both
   paths start a child at ~7.4k tokens, but fork's documented inheritance is not
   what this build does, so its behaviour must not be assumed.
2. **Named self-audit** — only when no independent child can be obtained
   (depth/capacity/failure). Record `self-audit`; Erik must approve. It is not
   independence.
3. **Erik** — human gate and final approval, not a review tier.

**There is no external CLI tier.** DSH has native subagents and agent teams.

Loop:

```text
brief → reviewer child → settlement → APPROVE / REVISE / parked
REVISE → same child (max 2 rounds) → repair → re-check
no settlement = parked, never approval
after 2 rounds → fresh reviewer or Erik
```

The brief is a Paper node: delegation, artifact/page IDs, anti-patterns, and the
reply contract. The reply is an artifact, not a chat aside.

Every delegated implement/test/review stage records the five-part audit:

- Reviewed Action Records (in-run only)
- Main-Agent Verification Performed
- Acceptance decision (accepted / partially accepted / rejected)
- Refresh Handling
- Repair Performed After Verification

Fail closed: an unreadable or absent verdict is REVISE.

## 7. Agent teams and shared tasks

Two boards, two jobs:

- **Paper T1** — run-level contracts. One card per run.
- **DSH shared task board** — in-run work packets: compare-and-set ownership,
  dependencies, file hints. The execution truth while the run is active.
- **Paper R8** — snapshot of subagents and shared tasks at checkpoints.

Never mirror the DSH board as a second live board. Never create a T1 card per
shared task unless it becomes a cross-run deliverable.

At each checkpoint — run start, before delegation, subagent start/stage change,
review, closeout — the lead reads `team_task_list` and `list_agents` and updates
R8 with source, revision, timestamp, owner, status and evidence.

Status mapping:

- Team task `pending` → planned; `in_progress` → working; `completed` → done;
  `blockedBy` → blocked.
- Subagent `running` → working; `inactive` → finished, **outcome unknown**.
  Inactive is not success.

Token/time may be unavailable to the agent tools. Mark it “not captured”; never
estimate. See docs/AGENT-BRIDGE.md.

## 8. UI changes

Each change is `U-NN-nn`:

- screen/tab, D3 component, route, viewport, theme, state
- before/after captures; build; test evidence; verdict

### Canonical source protection and recovery

- **p-2-0, p-4-0 and p-G-0 are Erik-owned source-of-truth pages.** No agent or
  subagent may create, edit, move or delete nodes there during a run. Canonical
  changes happen only in a separately approved design-change task.
- Run UI work lives exclusively on the run page. Reviewers compare it to canonical
  pages without modifying them.
- If an unauthorized canonical edit happens: stop immediately, make no further
  canonical calls, preserve the run-page copy, delete nodes you created, and report
  the exact node manifest (created/modified/deleted) to the lead.
- **Do not reconstruct deleted canonical nodes by guessing.** Restore from Paper
  history/backup or the last approved capture; if neither exists, record the
  incident and ask Erik.
- If restore is impossible, Erik may **freeze the contaminated canonical page** and
  authorize the run-page boards as the temporary implementation source. Record that
  decision in the incident; replace the canonical page from the approved run boards
  in a later reviewed step.
- A run whose canonical pages were touched is blocked until the canonical state is
  restored/reviewed and the incident is recorded in R7d/run.json.

### Paper design gate — before any UI code

No agent may implement UI code until the Paper design is approved.

1. **Build the UI on the run page first.** Create/update screen boards on the
   current run page (p-F-0), not on canonical p-2-0/p-4-0. The canonical design
   pages are the source of truth and are **read-only during a run** unless Erik
   explicitly approves a canonical change. Use D5/D6a/D6b/D7 as references.
2. **Verify the design.** The author checks it against R1c requirements, the
   canonical artboards, the design system and accessibility states; records
   screen/state/viewport node IDs and deliberate deltas.
3. **Independent visual review.** A separate `ui-reviewer` reviews the run-page
   design visually and returns APPROVE/REVISE with node IDs. Repair and re-review.
   The author cannot approve their own UI design.
4. **Implementation gate.** Only after the run design is APPROVEd may an
   implementer write UI code. The approved run board is the contract.
5. **Live review after implementation.** Capture the running DSH UI at 1440/390
   and compare against the approved run board; code-only review is invalid.
6. **Promote to canonical only after approval.** Promote the chosen boards to
   p-2-0/p-4-0 in a separate reviewed step after Erik approves. Canonical edits are
   never part of implementation work.

A UI code change without an approved run-page design is out of process and must be
reverted. A design that is not verified against requirements/canonical artboards is
not approved.

### Surface ownership

- **Router** owns policy, evidence and applied decisions.
- **Engine** is the fourth tab in the Router nav bar, not a sidebar entry and not
  Router Settings. Models merged into Engine. It owns backend adapter config and the
  live pool: kind, endpoint, auth, health, models/table/selected detail.
- Backend-specific field names or credentials never appear in the other tabs.
- oMLX is the current Engine adapter; mtplx/mlx-serve are later adapters.

Capture at baseline, before Review, after every repair, and at closeout. Acceptance
captures must be from the running DSH host; preview-harness/Playwright captures
are design aids only and must be labelled not-acceptance — never review evidence.

Cover:

- default, hover, focus, open, disabled
- chips/editors: reading, editing, saving, conflict (409), error
- read-only: empty, loading, error, stale
- viewports 1440×900 and 390×844

A missing state is a finding, not a waiver.

## 9. Scratch boards

Scratch is allowed, explicit, and never canonical.

- **Run scratch**: one per run, owned by the lead; optional.
- **Subagent scratch**: one per named child; optional; the child writes its own.
- **Not evidence**: scratch is not a stage artifact, not reviewed, not frozen and
  never cited to satisfy S1–S7 or R6.
- **Ownership**: a child edits only its own scratch and never the run artifacts or
  another child's scratch; the lead reads all scratch.
- **Promotion**: the lead moves or links a finding into the owning stage artifact;
  only the promoted artifact counts.
- **Closeout**: archive with the run; do not delete the accepted run page. Scratch
  may be kept if it explains the work, but it does not become acceptance evidence.

Template boards: p-A-0 RT4 (run scratch) and RT5 (subagent scratch template,
duplicated per named child).

## 10. Sync ledger

Every change gets a row on R5:

```text
SYNC-NN-nn | change | source | A row | D row | U-IDs | status | verifier | evidence
```

Three checks:

- **Accuracy** — A5–A7 names/versions match imports and `vendor/VENDOR.json`;
  A6/D3 match Story/Scene components.
- **Visual** — every changed board is screenshotted; no clipping, overlap, broken
  arrows or stale pins.
- **Bidirectional** — each U-ID names its A/D row; each changed A/D row names its
  run and U-IDs.

Done requires zero linked rows. A code change with no A row is a gap. An A/D
change with no visual delta states why.

## 11. Evidence by work type

- **Code:** typecheck/build, unit tests, Story/Scene and domain Story, smoke.
- **Design/UI:** Paper node IDs, before/after captures, states, viewports, build.
- **Architecture:** board screenshot, mapping row, version/source check.
- **Docs/process:** page links, screenshots, review approval.
- **Ops:** commands, exit codes, logs, health check.

The repository is now a git repository. Code runs use commit IDs and exact
commands; Paper-only changes keep the artifact manifest + before/after captures.

## 12. Task board freshness

At run start and closeout:

- column counts match card status;
- no card in Review without reviewer and run page;
- no stale In progress;
- `Updated` is current;
- T1 review cards match run-page review state.

Freeze accepted artifacts. No silent edits after Done.

## 13. Approval gate

An independent reviewer's **APPROVE** is not the user's approval. A run stays in
**Review** until Erik explicitly approves it. Never mark a run Done, never mark a
T1 card Done, and never write “approved” as a final state before that approval.
Reviewer verdicts must be labelled “reviewer approve — user pending”.

## 14. UI review gate

A reviewer who has not seen the real UI has not reviewed a UI run.

- Boot an isolated `dsh web` profile and capture the actual app.
- Capture 1440×900 and 390×844; reading and open/editing states.
- Compare the live screen against the named Paper screen (D1 and D4 for this
  run), not against a preview harness.
- Record the Paper node IDs, capture paths, and what was compared in R6/S7.
- For any page built on Effect UI, also attach the DevTools session record from
  §18: session id, instance path, `get_state` before, the dispatched message, the
  `diff_state`, and the cross-check. A layout capture shows what it looks like; the
  log shows what it did. Both are required when the run changes behavior.
- Code, tests, a static screenshot, a preview build, or "it looks right" do not
  satisfy the UI review. Missing live UI review invalidates the approval.
- A reviewer approval invalidated for this reason is recorded as invalid, not
  as an approval awaiting the user.

## 15. Style check against Paper

Every UI change uses [STYLE-CHECK.md](STYLE-CHECK.md):

1. Pin the Paper board/node IDs and capture it at 2x.
2. Read the target computed styles — never eyeball values from a screenshot.
3. Map every visual property to the code selector and value in a table.
4. Build the actual app in an isolated `dsh web` instance.
5. Capture the same states at 1440 and 390.
6. Compose one side-by-side image, Paper board left, live capture right, with
   labels and node IDs.
7. Put it on R7c, cite it in R6/S7, and have the reviewer open both the live app
   and the Paper board.

Code tests, preview captures, or a verbal claim do not satisfy this check.

## 16. Run state file

Every run has a machine-readable state file at `runs/<NN-slug>/run.json`.
It records run status, Paper page/boards, acceptance, each stage and its todos,
review verdicts and closeout. Paper is the review surface; this file is the
working state.

- Create it at Run start, immediately after the goal.
- Update it at every gate, stage transition, review/repair and closeout.
- Validate with `node scripts/run-state.mjs runs/<NN-slug>/run.json`.
- Name the run's **T1 card**: `paper.t1Card` holds the card node id and
  `paper.t1Column` the column (`ready | in_progress | review | done`). A run is
  only visible to Erik through that card, so the three artefacts ship together —
  run page, `run.json`, T1 card. The validator rejects Review/Done without a
  `paper.t1Card`, and a card without a run page is invalid per §2.
- T1 columns and their card containers: Ready `E3R-0`, In progress `E3Y-0`,
  Review `E45-0`, Done `E4C-0`; counters Ready `E3O-0`, In progress `E3W-0`,
  Review `E43-0`, Done `E4A-0`. Duplicate an existing card so styling carries
  over, then rename and re-text it.
- `done` requires `review.userApproval: "approved"`, approval date/name,
  `closeout.status: "done"` and a receipt.
- Schema: `runs/run-state.schema.json`; conventions: `runs/README.md`.

## 17. Requirements traceability and review register

Every run must show what was required, what implements it, what tests it, and who
reviewed it. A high-level “implemented” line is not traceability.

### Requirement IDs

- Assign `R-NN-01`, `R-NN-02`, … in S1; use them everywhere.
- A requirement row has: ID, statement, implementation (file + symbol/selector),
  tests (exact test names, not just “tests pass”), reviews (REV IDs), and status
  `covered | partial | uncovered`.
- A requirement is **covered** only when code, a test and a review all exist.
  Partial/uncovered is a finding. “Tests pass” without a named test is not coverage.

### Paper boards

- **R0 · Requirements → code → tests → review**: one row per requirement.
- **R6b · Review register**: one row per verdict, not per reviewer. A reviewer can
  have several rows: REV-01 REVISE, REV-02 APPROVE, etc. Each row records reviewer,
  scope, verdict, date, commit, findings and repairs.
- R1 links R0/R6b. S1 uses the requirement IDs; S6 names the test IDs; S7 cites the
  review IDs. A run page without R0/R6b is not reviewable.

### Run state

`runs/<NN-slug>/run.json` carries the same data:

```json
"requirements": [
  { "id": "R-02-04", "text": "...", "implementation": ["Policy.aggregate.ts#SetFloorTps"],
    "tests": ["floor boundaries 0 and 100 are accepted", "floor -1, 101 and NaN are rejected"],
    "reviews": ["REV-01", "REV-02"], "status": "covered" }
],
"reviews": [
  { "reviewer": "run-reviewer", "scope": "...", "verdict": "revise", "commit": "b43139c",
    "findings": ["..."], "repairs": ["..."] },
  { "reviewer": "run-reviewer", "scope": "...", "verdict": "approve", "commit": "f6be2bf" }
]
```

`node scripts/run-state.mjs runs/<NN-slug>/run.json` validates that every
requirement is mapped and that Review/Done has a registered verdict. The latest
verdict and Erik approval are separate gates.

## 18. Requirement plans, implementation summaries and verification

Every requirement has an analysis (R1a) and a plan (R1b) **before**
implementation, and a summary **after** it. Analysis comes first; the plan cites it.

### Analysis (R1a) — before the plan

Analysis is mandatory and comes before R1b. It answers: how do we actually
implement these requirements in this codebase with this stack?

R1a records:

1. **Codebase map** — existing packages, files, entry points, symbols, data flow,
   tests, config, and the exact places the change will touch.
2. **Stack/API investigation** — the real DSH APIs and hooks (names, signatures,
   lifecycle), provider/model configuration, Effect/Effect UI/UI SDK/Alchemy
   primitives, versions, and any pinned/vendored constraints. Cite file paths,
   source lines, commands or experiments. Never assume an API; prove it.
3. **Feasibility** — what works, what does not, alternatives, trade-offs, unknowns
   and time-boxed spikes. An unresolved API is a blocker, not a plan assumption.
4. **Design approach** — per requirement: files/symbols, integration points,
   error/fallback behavior, test seams and verification strategy.
5. **Impact** — architecture rows, UI screens/U-IDs, package boundaries, migration
   and compatibility.
6. **Open questions/decisions** — with a recommended option and cost.

Analysis is read-only except for time-boxed spikes; spikes are recorded and never
promoted as production code without the normal plan/implementation gates.

R1b may not be written until R1a is reviewed and accepted. Every R1b item cites the
R1a finding that justifies it. No R1a = not Ready; implementation without R1a/R1b
is out of process.

### Requirement plan (R1b)

For each `R-NN-xx`, record:

1. **Red** — the exact test name and assertion that must fail first.
2. **Green** — the smallest implementation that makes it pass (file + symbol).
3. **Refactor** — what is cleaned up without changing behavior.
4. **Verification** — the commands/actions that prove it, and the expected result.

Put one row per requirement on **R1b · Requirement implementation plans**. A
requirement without a plan is not Ready for implementation.

### Implementation summary (R2c)

After implementation, **R2c · Implementation summary** records per requirement:
files/symbols shipped, named tests and results, commands, commit, deviations and
remaining work. R0 maps requirement → plan → code → test → review.

### Verification is a separate DSH instance, by a subagent

Verification is owned by a dedicated verifier subagent, not the author:

- Boot a separate DSH instance/profile/port with the plugin installed.
- Exercise the actual plugin behavior there; run the named commands/actions.
- Capture logs/screenshots/JSON results.
- Record verifier name, instance, commands, result, evidence and failures in R6b/R2c.
- Unit tests alone are not verification. A verifier that cannot reach the plugin
  surface reports that as a failed verification; the run stays in Review.

### run.json is the source of truth; Paper must match it exactly

`runs/<NN-slug>/run.json` is authoritative. The Paper run page is the
reviewable surface and must reproduce it, not paraphrase it:

- `runs/<NN-slug>/paper-map.json` names every Paper text node that mirrors a
  run.json value and how it is rendered (`run`, `text`, `lines`, `status`,
  `reviewer`, `stage`, `checkpoint`, `reqText`, `reqAcceptance`).
- `runs/<NN-slug>/paper-snapshot.json` is what those nodes currently read back
  from Paper.
- `node scripts/paper-sync.mjs print runs/<NN-slug>/run.json` prints
  `nodeId<TAB>expected text` — push those strings verbatim to Paper.
- `node scripts/paper-sync.mjs check runs/<NN-slug>/run.json` fails when Paper
  and the json disagree, naming the node, the json value and the Paper value.
  The test suite runs the same check for every run that carries a map.

A mismatch is never repaired by editing the json to match Paper, and never by
hand-editing the snapshot: rewrite the Paper node from the json, then re-read it
into the snapshot. Renderers exist for the run-level facts; a run that adds new
mirrored fields adds a renderer rather than free text. Prose that is not a
run.json value (narrative analysis, decisions) lives only where run.json has the
matching field.

### DevTools MCP is part of verification

Effect UI pages publish their message log to `@effect/ui-devtools`, and an agent
reads and drives it over MCP. Every run that ships or changes an Effect UI page
verifies with it — screenshots and DOM checks alone are not enough, because they
cannot show state or the Command chain:

1. Start the server **before** the harness or the session that will be inspected:
   `node node_modules/@effect/ui-devtools/dist/node/internal/bin.js --port 4774 --dispatch`.
   A server started afterwards reads as disconnected, and DSH does not reconnect.
2. Boot the run's throwaway instance and open the page with
   `localStorage.routerDevtools = "1"` (or `?devtools=1` on a direct load).
3. Prove the wiring: `list_sessions` reports the page as connected and
   controllable, and `/log` carried `SessionStarted` then `Mounted`.
4. Prove the behavior: `get_state`, `dispatch` a message the run is about, `wait`,
   then `diff_state`; cross-check the effect outside the log (an API read, or a
   capture of the rendered result). A dispatch runs `update` **and the real
   Commands**, which is the point.
5. Record in R2c/R6b: session id, instance path, the entry seqs, the message
   dispatched, the diff, and the cross-check. Captures remain required for
   layout; the log is what proves state and causality.

Isolate with a separate `dsh` on its own port: `DSH_ROUTER_DATA_DIR` does not
isolate the policy, which is an in-memory `Ref`. Driving a page writes real data.

The plumbing is documented in `docs/DEVTOOLS.md`; `scripts/devtools-mcp-call.mjs`
calls any tool from a shell, and the `scripts/devtools-*probe.mjs` files isolate
the mount, the fanout and the page when the sink itself is in question.

## 19. Agent teams and model routes

Use named, continuable DSH subagents per stage/role — not anonymous one-off calls.
Each agent has an explicit provider/model route, a scope, and a continuity plan
(reuse the same agent for repair/re-review through `send_message`).

| Role | Default model | Owns |
|---|---|---|
| planner | deepseek-official/deepseek-v4-pro | requirements, R1b TDD plans, acceptance decomposition |
| implementer | deepseek-official/deepseek-flash | one package/stage slice; writes code and named tests |
| verifier | deepseek-official/deepseek-flash | separate DSH instance verification; cannot be the author |
| reviewer | deepseek-official/deepseek-v4-pro | independent code/Paper review and verdict |
| ui-reviewer | deepseek-official/deepseek-flash | live UI vs Paper (D1/D4) when the run has UI |
| fast-implementer | deepseek-official/deepseek-flash | small mechanical slices only |

Rules:

- Record the roster on **R8 · Agent team**: agent name, role, provider/model,
  stage, continuable, and evidence links.
- The run state carries the same `agents[]` array.
- Start with `provider`, `model` and `reasoning_effort` set explicitly; never
  inherit silently. Record the actual route.
- Verifier ≠ author; reviewer ≠ author. Reuse the same verifier/reviewer across
  repair rounds so findings and context are continuous.
- An agent's scope is one stage or one package slice; no overlapping writes.
- A parked or unresponsive agent is not verification/approval.

## 20. Learnings from Runs 01–03

These are mandatory. Each came from a real failure or gap:

1. **Real host, real UI.** Verify UI in a separate `dsh web` instance; capture
   1440/390 reading+editing; compare against the Paper board. Preview or static
   captures are not evidence.
2. **Unit tests are not verification.** Run 03 passed 25 tests while the plugin
   surface was unreachable. A separate verifier must exercise the actual DSH host
   surface; if it cannot, verification fails.
3. **Probe the right surface.** DSH host tools are registered through
   `ctx.tools.register` and called as tools — not HTTP routes. A 404 on an invented
   REST path is not a product finding; inspecting the host plugin is.
4. **Persist verification evidence.** A verifier report must cite the instance,
   session/port, commands and tool-call/result evidence. A self-attested summary
   without a raw transcript is a flag, not proof.
5. **TDD plans and summaries are review artifacts.** R1b records red/green/refactor/
   verification per requirement before code; R2c records what shipped and the named
   test results after. R0 links requirement → plan → code → test → review.
6. **Review history is append-only.** R6b keeps every verdict with reviewer, scope,
   commit, findings and repairs. Run 03 needed REV-03 REVISE, REV-04 APPROVE, then
   REV-05 APPROVE for the host mount. Never replace a verdict.
7. **Verification and review are different jobs.** A verifier exercises the surface;
   a reviewer judges code/records/verdict. Neither is the author, and neither is
   Erik's approval.
8. **Model-routed agent team.** Use named continuable agents with explicit provider/
   model routes: planner, implementer, verifier, reviewer, ui-reviewer,
   fast-implementer. Record them on R8 and `agents[]`; reuse the same verifier and
   reviewer across repairs.
9. **Closeout is an artifact update.** Update status, T1, R0/R6b/R8, counts, capture
   paths, run.json, approval and receipt in one closeout. Stale 22/25/35 counts are
   review findings.
10. **No-UI is explicit.** A domain-only run gets an R7c “no UI” record; never fake
    screenshots.
11. **Approval is explicit and separate.** Reviewer APPROVE ≠ Erik approval. A run
    stays in Review until Erik says yes; then closeout, not before.
12. **Agent teams are the workflow.** Do not use anonymous one-off work for
    implement/verify/review. Each stage has a named owner, model route and evidence.

## 21. Requirement specifications

A requirement is a complete spec, not a noun. Write it before Ready and keep it
current through closeout. One requirement has:

### Identity and intent
- `id` (`R-NN-01`), title, description, rationale, priority
  (`must|should|could`), owner.
- `dependencies`, `outOfScope`, `risks`.

### Acceptance
Given/When/Then statements or equally testable assertions. Every acceptance item
must be provable by a named test or verification step.

### Architecture, UI and stack

- `architecture`: status `none|changed|pending`; changes (aggregate/view/tool/slot,
  data flow, persistence, migration); Paper blueprint rows on p-3-0.
- `ui`: status `none|changed|pending`; screens/tabs, components, states, viewports,
  captures; `none` requires the R7c no-UI record.
- `stack`: the exact primitives this requirement uses — Effect (`Schema`, `Ref`,
  `Layer`…), Effect UI (`Html.component`, `BrowserHost`, Story/Scene), UI SDK
  (`ui-select`, `Html.customElement`), Alchemy Domain (`Aggregate`, `Command`,
  `Event`, `View`), and any other service (oMLX admin API). Record pinned versions
  and why each is used. No stack section = not Ready for implementation.

### Discrete phases and tasks
`phases[]` — ordered, independently reviewable slices. Each has an id, name,
status and `tasks[]`.
Each task has: id, description, role/model owner, status, files/symbols, and its
own TDD block:

```json
"tdd": { "red": ["test name + assertion"], "green": ["smallest implementation"], "refactor": ["cleanup"] }
```

No requirement is Ready if it has no phases, no tasks, or a task has no red test
and verification step.

### Verification
`verification` — unit/integration/separate-instance steps, exact commands,
expected results, verifier role and model. Unit tests alone do not close it.

### Paper and JSON
- Paper: **R1c · Requirement spec — R-NN-xx** — one board per requirement with
  intent/acceptance, phases+tasks, TDD per task, verification, risks/out-of-scope.
- R0 links each requirement to its R1c board.
- `runs/<run>/run.json` carries the same structure under `requirements[]`.
- `runs/requirement-template.json` is the canonical example.

A run is not Reviewable if any requirement lacks its R1c spec or the equivalent
JSON fields.

## 22. State and state-machine boards

## 22. State and state-machine boards

The canonical state machines live on their own Paper page:
**States and state machines — DSH router** (p-G-0). It is maintained like the
Architecture and Design system pages, not hidden inside a run.

Current canonical boards:

| Board | Machine |
|---|---|
| SM1 | Routing decision |
| SM2 | Host route application |
| SM3 | Evidence and UI states |
| SM4 | Policy write |

Rules:

- The canonical page is the source of truth. A run's R1s mirrors the affected
  canonical board and links to it; it does not fork a private version.
- Update the canonical board whenever a state, transition, guard, retry, side
  effect or invariant changes — during the run, not only at closeout.
- Add a new SM-N board for a new state machine and link it from the run R1s.
- A run with no stateful change still records what was checked on R1s.
- Run state carries stateMachines[] with the canonical board ID.
- Stale canonical state, or a run R1s that disagrees with it, is a review finding
  and a closeout blocker.
- No R1s for a stateful requirement = not Reviewable.

## 23. Closeout checklist

Run this after Erik explicitly approves, before saying "closed":

1. Record `review.userApproval: "approved"`, `approvedAt`, `approvedBy` in run.json.
2. Set run page and T1 card to **DONE**; move the T1 card to Done; review count 0.
3. **Update Paper architecture and canonical states.** Refresh p-3-0 (A rows/diagram,
   new architecture board if the data flow changed), canonical p-G-0 state boards,
   the run R1s link, p-4-0 if the design system changed, and the affected UI page.
   Record architecture/state board links and a capture in closeout/R5. A stale
   canonical or run state machine is a closeout blocker.
4. Update R0/R0b coverage, R6b final verdict and Erik approval, R8 agent statuses,
   R2c summary, verification result and the implementation commit.
5. Replace every stale "pending"/old test count; cite real commit IDs.
6. Set `status: "done"`, S1–S7 done, `closeout.status: "done"` with commit,
   frozenAt and receipt; run `node scripts/run-state.mjs runs/<run>/run.json`.
7. Commit the state/Paper evidence. Freeze accepted captures; no silent edits after.
8. Confirm no "REVIEW"/"approved pending" marker remains on the run or T1.

A status badge alone is not a closeout. The checklist is the closeout.

## 24. Stage audit-repair loop

Every stage S1–S7 has an audit-repair loop split between the lead and a subagent.
No stage closes on the author's claim.

1. **Subagent artifact** — implementer/verifier/reviewer produces the stage artifact
   and evidence.
2. **Lead audit** — the lead independently inspects files, commands, Paper and run
   state; records a verdict and findings.
3. **Repair** — findings go back to the same continuable subagent (or the lead when
   the lead authored the artifact); the subagent repairs and reports.
4. **Lead re-audit** — the lead re-checks; a stage closes only with a closed audit.
5. **Record** — `stageAudits[]` in run.json and **R2d · Stage audit log** in Paper:
   stage, author, auditor, verdict, findings, repair round, commit, closed.

S1 specs authored by the lead must be audited by a planner subagent. S3
implementation is authored by the implementer and audited by the lead. S6
verification is authored by the verifier and audited by the lead. S7 review is
authored by the reviewer and audited by the lead; Erik approval is still separate.
A stage without a closed audit is not complete; a run without the audit log is not
Reviewable.

## 25. Backend-agnostic local pool

The router core is backend-agnostic. The decision engine, ledger and host route
application consume only the normalized `TelemetrySnapshot`; no oMLX endpoint,
payload shape or model id leaks into them.

- **Adapter interface:** `LocalBackend` = `kind` + `read()` returning the
  normalized snapshot or a typed error.
- **Current adapter:** oMLX (oMLX admin API / model server) is the only shipped
  backend. Build and verify against oMLX now.
- **Future adapters:** mtplx, mlx-serve, etc. add an adapter + contract tests; they
  do not fork the decision engine, ledger or host routing.
- **Provider mapping is separate:** DSH `localProvider`/route config maps the
  chosen backend model to a DSH provider; backend kind ≠ provider id.
- **Rule:** endpoints, auth, response shapes and retries live only in the adapter.
  A requirement names the backend and adapter; a new backend is a new adapter, not
  a rewrite.

## 26. Decision requests in-session

When a run needs a decision, do not ask in prose alone:

1. Put the question on **R9 · Open decisions** (or the run's decision board) with
   options, costs, result and exact blocker/requirement IDs.
2. Capture that board with the Paper MCP screenshot tool and save it under
   `docs/assets/runs/<run>/decisions/<slug>.png`.
3. Record the screenshot path in run.json `blockers[]`/`decisions[]` and on the
   Paper board.
4. Show the screenshot in the session and ask for the option by name/letter.
5. Re-capture when the question or options change; freeze the accepted capture.

A decision request without the screenshot is incomplete. If Paper is unavailable,
say so explicitly and attach the board artifact instead.

## 27. Adoption state

- Runs **01–03** have exercised live UI, traceability, TDD plans, implementation
  summaries, separate-instance verification and model-routed agents.
- P0: gate 3 is **Definition of Reviewable**; an intent without a run page stays on
  T5; a T1 card needs its run page.
- P1: this document plus R0/R1b/R2c/R6b/R8.
- P2: independent verifier + reviewer on every run; Erik approval remains separate.
- P3: UI style check with Paper-vs-live side-by-side when the run has UI.
- P4: automate only after the manual gates are stable across runs.

Paper can be edited by anyone; the reviewer and verifier are the guards. Do not
claim a host-level lock that Paper cannot provide.

## Paper sync is continuous and content-verified

A run page is not synced when the stage checklist matches. Erik caught three times that
run.json was complete while the page still showed template placeholders, and the old
8-node map let that pass: the gate compared the checklist rows and nothing else.

Rules, in force from Run 27 onward:

1. **Sync as you go.** After every stage the lead updates the run page's stage cards in the
   same turn the stage is recorded - not in a batch at Review.
2. **Stage cards are mapped, not just filled.** Each stage card must contribute at least one
   composed mapping in paper-map.json: a node whose text is exactly a list of run.json paths
   joined by newlines (see RENDER.composed in scripts/paper-sync.mjs). Without that,
   paper-sync cannot tell a filled card from a placeholder.
3. **Every board text node is declared.** runs/<slug>/paper-coverage.json lists each RT1 text
   node with its text; static template labels are waived with a reason, value nodes are mapped.
   Generate it with node scripts/paper-coverage-gen.mjs <inventory.json>, where the inventory
   comes from mcp__paper__get_tree_summary on the run's board.
4. **The gate fails closed.** scripts/paper-content.test.mjs fails any run at Review whose page
   has no coverage inventory, fewer than one composed mapping per stage, or a value node still
   holding template boilerplate. Runs approved before the gate existed are not retro-fitted;
   anything at Review must comply.
5. **A page is evidence, so it is append-only per condition.** Do not let one capture or report
   overwrite another (see the verify-ui forced/normal split); name files by condition.

Checklist before asking Erik to approve a run: paper-sync check green, paper-content green,
every stage card visible on the page with its real content, and the run's own record naming
the same commits.

## Delegated Paper writes (2026-12-04, Erik)

A subagent that does work writes its own evidence to Paper **before it reports**. This is the
lead's responsibility to set up, and it failed once: children were told "no Paper edits", so the
run page only moved when the lead touched it and Erik never saw progress.

Rules:

- Every delegation names the exact node(s) the child may write (a per-child block on the run page,
  or its own scratch board). A child writes only there.
- Before reporting, the child replaces its block with: files changed, the red test that failed
  first, the green evidence with counts, and any open item.
- A child that cannot reach the Paper tools says so in its report. The parent then writes that
  line itself and names it as the parent's.
- The parent writes the integrated summary for the stage once the gates are green.
- Canonical pages (p-2-0, p-3-0, p-4-0, p-G-0, p-5-0, p-1A-0, p-1B-0) are never a child's target.
