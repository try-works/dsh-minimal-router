# AGENTS.md — dsh-local-router (project guide)

Read ~/DEV/AGENTS.md first: it owns the ecosystem vision, stack rules,
knowledge plugins and conventions. This file only adds project-local facts.

## What this repo is

dsh-local-router is a DSH plugin that routes agent/subagent requests between the
local oMLX pool and remote models and explains every decision. The Overview is a
Story UX sentence; every other page is evidence for it. Status: M0–M2 implemented
(domain, policy API, ledger, host routing, evidence pages); the plugin name is a working name.

Read, in order:

| Read | For |
|---|---|
| README.md | short orientation |
| docs/STORY-UX.md | the sentence, fragments, editing states, agent contract, tests |
| docs/ARCHITECTURE.md | stack table, packages, policy flow, agent surface, risks, milestones |
| docs/VENDORING.md | pinned artifacts, commands, caveats |
| docs/DSH-UI.md | the page inside DSH: sidebar entry, main page, settings section, slot contract and interaction rules |
| .agents/skills/architecture-blueprint/SKILL.md | how to maintain the architecture blueprint in Paper (never in Markdown) |
| docs/WORKFLOW.md | the approved Paper-core run workflow: task gates, seven stages, R1–R8 run pages, review/repair loops, UI/architecture sync |
| docs/AGENT-BRIDGE.md | how DSH subagents and shared tasks appear on R8 |

## Stack

Vendored under vendor/ with SHA-256 pins and a reproducible script: effect,
@effect/ui + @effect/ui-kit + @effect/ui-devtools, @alchemy.run/domain,
@ui-sdk/core + @ui-sdk/web. Versions, sources and hashes: `vendor/VENDOR.json`.

alchemy@2.0.0-beta.87 is an npm peer, not vendored. oMLX 0.8.3 admin API is the
telemetry source. DSH client is React 18; Effect UI mounts into a DOM container;
UI SDK is used as web components via Html.customElement.

Commands:

    pnpm install
    pnpm vendor          # fetch/extract missing or mismatched artifacts
    pnpm vendor:verify   # SHA-256 check
    pnpm smoke           # import smoke test for the vendored stack

## Packages (empty, to build)

| Package | Contents |
|---|---|
| packages/domain/ | Policy aggregate/commands/events/rejections, story projection, ceiling function, ledger schema, oMLX client |
| packages/ui/ | Effect UI Story UX, then Models/Routing/Activity/Settings |
| packages/plugin/ | cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client |
| packages/deploy/ | optional Alchemy stack |

Decision order: residency -> headroom -> floor -> fallback. Models are configured
per role (L1/L2/L3/Advisor); the floor gates a local candidate's speed only, the
Assistants switch **is** `subagent.maxDepth`, and every step ends applied or not
applied with a reason — never deferred. The policy and the role/context settings
document are the only writable routing state; agents use typed tools/commands, never
edit the sentence.

## Knowledge plugins to use

Installed in DSH, loaded through the skill catalog:

| Plugin | For | Start → then |
|---|---|---|
| dsh-alchemy-domain | policy domain, commands/events, Story tests, hosting | alchemy-domain-overview; modeling for the Policy aggregate, testing for given/when/then |
| dsh-effect-ui | the UI | effect-ui-overview or effect-ui-handbook; effect-ui-story-scene is P1 and required, effect-ui-kit has all 48 kit modules |
| dsh-ui-sdk | chips/editors and agent-ready controls | ui-sdk-overview; ui-sdk-components has all 55 components, ui-sdk-agents covers agent key/permissions |
| dsh-effect-ts | runtime, services, Schema, errors, observability, platform | effect-ts; effect-api for exact signatures, effect-observability is P1 required |

Do not read whole reference trees. Load the overview, then one task skill, then
only the referenced pages.

## UI entry points

DSH owns the shell. Router contributes one sidebar entry and one main page with
tabs Overview/Models/Routing/Activity/**Engine, Context, Roles**, plus a Settings section (Connection only). Models
shows local and remote models; Engine shows only local engine models/config. Engine
is a nav tab, **not a sidebar entry** and not a separate main page.

## Current milestone and next steps

M0: mount spike + Story UX slice — policy model, the model-and-role sentence,
one chip editing a command, Story/Scene tests. Then M1 domain + policy API +
ledger + tools; M2 host routing with real oMLX data; M3 evidence pages; M4
optional deploy and packaging.

P1 rules that apply to this app now: Story and Scene tests for every Effect UI
component, Alchemy Domain Story tests for every policy behavior, and the
observability baseline for every service/command.

## Task board and workflow (mandatory)

The approved workflow is docs/WORKFLOW.md. Paper is the record; DSH is the
execution surface. Every implementation is a run, and every run has a task card
on Paper p-5-0 (T1). T1 holds **only tasks with a run page**; every card shows
its `NN-slug` run and a link to the page. Intents without a run page live on T5
and are not tasks.

The **lead is always the task owner**. The lead assigns subagents when parallel
work helps, reviews their work, and remains accountable. A reviewer independent
of the lead approves the lead's own work. Real runs start at **01**; the earlier
setup pages are **Process 01–04** (archived reference, not runs).

- **Task first:** no code, design/architecture/design-system edit, tracked-file
  command or review starts without a card. Reads, research and typos are exempt.
- **Run goal:** every run starts a DSH goal naming the task, run and completion
  condition. Continue until Review with evidence or record a real blocker. Never
  end after announcing the next step; announcing is not doing.
- **Card and state ship together:** a run needs its run page, `runs/<NN-slug>/run.json` and a card on T1 whose text names the run and links the page; `paper.t1Card`/`paper.t1Column` record the card node id and column, and the validator rejects Review/Done without them. A run page without a card is invisible work.
- **Run state:** every run also gets `runs/<NN-slug>/run.json` (goal, Paper page,
  stages, todos/status, **requirements traceability**, **review register**, closeout).
  Keep it current at each gate; validate with `node scripts/run-state.mjs`.
- **Traceability:** S1 assigns `R-NN-xx` IDs; R0 maps every requirement to
  implementation, named tests and review IDs; R6b records every verdict (reviewer,
  scope, verdict, commit, findings, repairs). A requirement is covered only when
  code + named test + review all exist. A run without R0/R6b is not reviewable.
- **Analysis first:** before a plan, produce **R1a · Analysis** by investigating
  the actual codebase and stack: DSH APIs/hooks, provider/model config, Effect/
  Effect UI/UI SDK/Alchemy primitives, files, symbols, tests, feasibility, options.
  Cite evidence; never assume an API. No R1a = not Ready; R1b must cite R1a.
- **Plans/summary:** every requirement has a TDD plan (red test, green code,
  refactor, verification) on **R1b** before implementation, and an implementation
  summary (files, tests/results, commands, commit) on **R2c** after. No plan = not
  Ready; no summary = not Reviewable.
- **Requirement spec:** each requirement is a complete spec (description, rationale,
  acceptance, architecture changes, UI changes, stack primitives, phases, tasks,
  per-task TDD, verification, dependencies, out-of-scope, risks) on **R1c** and in
  run.json. Architecture/UI must state changes or `none` (with R7c for no UI); stack
  must name the Effect/Effect UI/UI SDK/Alchemy primitives actually used. No stack or
  no phases/tasks/TDD = not Ready.
- **States:** canonical state machines live on Paper p-G-0 (SM1 routing,
  SM2 host route application, SM3 evidence/UI, SM4 policy write). Every run's R1s
  mirrors the affected canonical board and links it; update p-G-0 whenever a state,
  transition, guard or retry changes. Run state carries `stateMachines[]`. Stale
  canonical/run state = not Reviewable/not Done.
- **Backend boundary:** routing core is backend-agnostic; only the local backend
  adapter sees oMLX endpoints/payloads. oMLX is current; mtplx/mlx-serve are future
  adapters + contract tests, not engine forks. DSH provider mapping is separate.
- **Engine tab:** Engine is the **fifth tab** (Overview/Models/Routing/Activity/
  Engine); Context and Roles are sixth and seventh — they are main-page tabs, not
  DSH Settings pages. Models stays separate and shows local+remote models; Engine shows only
  local engine models plus adapter kind/endpoint/auth/health. Not a sidebar entry or
  Router Settings. No backend field names in the other tabs.
- **Closeout includes Paper architecture/states:** update p-3-0 architecture
  blueprint (A rows/diagram), R1s state machines, design-system/UI pages if
  affected; link the board and capture. Stale architecture/state = not Done.
- **Decision requests:** when blocked, put the decision on **R9**, screenshot the
  board, save it under `docs/assets/runs/<run>/decisions/`, show the screenshot in
  session, and ask for the option. A prose-only decision request is incomplete.
- **Verification:** a dedicated subagent verifies the plugin in a separate DSH
  instance/profile/port, exercises the real behavior and records commands/evidence.
  The author's unit tests are not verification; if the verifier cannot reach the
  surface, verification fails and the run stays in Review.
- **Agent team:** use named, continuable subagents per role/stage with explicit
  provider/model routes: planner, implementer, verifier, reviewer, ui-reviewer
  (see WORKFLOW §19). Record the roster on R8 and `agents[]` in run.json. Reuse the
  same verifier/reviewer for repairs; verifier/reviewer never self-approve.
- **Stage audit-repair:** every stage has a lead audit of the subagent artifact,
  findings, a repair round with the same subagent, and a closed re-audit. Record
  `stageAudits[]` and R2d. No audit = stage/run not reviewable.
- **Paper MCP:** the desktop profile exposes the Paper Desktop MCP server as
  `paper` (`mcp__paper__*`). Root and subagents verify it before Paper work.
  Missing tools are P0: fix the profile entry/restart, never a temp script.
- **Live verification:** verify UI with a separate `dsh web` profile/port and
  browser captures; never call a preview harness or a static screenshot acceptance
  evidence. Deferrals are not free: acceptance items cannot be parked, and every
  scope cut is written into S5 with reason and approver.
- **Paper sync is continuous and content-verified:** stage cards must carry composed mappings and every board node must be declared in paper-coverage.json; scripts/paper-content.test.mjs fails a run at Review whose page is still template placeholders. A matching stage checklist is not a synced page.
- **run.json is the source of truth, Paper must match exactly:** every mirrored
  Paper node is named in `runs/<slug>/paper-map.json`, read back into
  `paper-snapshot.json`, and compared by `scripts/paper-sync.mjs check` (also run
  by the test suite). Push values with `scripts/paper-sync.mjs print`. Never edit
  the json or the snapshot to silence a mismatch; fix the Paper node.
- **DevTools MCP is verification, not a nicety:** a run that changes an Effect UI
  page records a DevTools session (start the server on 4774 with `--dispatch`
  *before* the harness, open the page with `localStorage.routerDevtools = "1"`,
  then `get_state` → `dispatch` → `wait` → `diff_state` with a cross-check). See
  docs/WORKFLOW.md §18 and docs/DEVTOOLS.md.
- **One card per bounded run.** A new intent goes to T5; it becomes a card only
  when its run page exists. A rejected run reopens the same card as the next run.
  Runs are global `NN-slug` from `01` and each gets its own Paper page
  `Run NN — NN-slug` with R1–R8.
- **Gates:**

  | Gate | Needs |
  |---|---|
  | T5 intent | — |
  | Ready | run page from p-A-0, acceptance, template, links, card on T1 |
  | In progress | owner, analysis, baseline |
  | Review | S1, S2A, S2B, S3–S6, brief, reviewer ≠ author |
  | Done | S7, approved review, sync verified, closeout, R8 reconciled |

  Blocked is a tag. S1/S2A/S2B/S3–S7 are scaffolded, filled continuously, and
  never empty at Done. A T1 card without a run page/link is invalid.
- **Stages:** S1 requirements/acceptance · S2A analysis (R1a) · S2B plan
  (R1b) · S3 implementation · S4 evidence/sync · S5 summary/decisions · S6
  verification · S7 review/closeout. **Story + Scene tests are always required**,
  even for a small UI slice.
- **Review:** native DSH subagent first (`subagent` by default; `subagent_fork`
  only when the child needs the parent's turns, with the spawn bound checked); named
  `self-audit` + Owner approval only when no independent child is available.
  **No external CLI tier.** A parked child is not approval; fail closed.
- **Approval gate:** reviewer APPROVE is not Owner approval. A run stays in Review
  and T1 stays out of Done until Owner explicitly approves. Never write a final
  “approved”/Done state before that.
- **Canonical pages are Owner-owned:** p-2-0/p-4-0/p-G-0 are read-only for agents
  and subagents during a run. UI work goes on the run page only. Unauthorized
  canonical edits: stop, report created/modified/deleted nodes, delete created
  nodes, and restore only from Paper history/approved capture — never reconstruct
  by guessing. The run is blocked until restored/reviewed.
- **Paper UI gate:** build every UI on the **current run page** first, never on
  canonical p-2-0/p-4-0. Canonical design pages are read-only unless Owner approves
  a canonical change. Verify the run design against R1c and the p-2-0 artboards,
  then have a separate ui-reviewer visually review it. Only an APPROVEd run design
  may be implemented; promote to canonical only in a later approved step.
- **UI review:** after implementation, reviewers must inspect the actual app in an
  isolated `dsh web` instance at 1440 and 390, compare it with the approved Paper
  design, and record capture paths and node IDs. Code/tests/preview-only review
  does not count. Use [STYLE-CHECK.md](docs/STYLE-CHECK.md): computed styles,
  code-to-design table, labelled Paper-vs-live image on R7c.
- **Delegation:** every delegated implement/test/review stage records the
  five-part audit (action records in-run, main-agent verification, acceptance
  decision, refresh handling, repair after verification).
- **Agent teams/shared tasks:** DSH shared tasks are in-run work packets; they
  appear as rows on R8, not as T1 cards. Paper is a checkpoint snapshot, never a
  second live task board. Token/time is “not captured” unless a source exposes it.
- **Scratch:** a run may have one lead scratch board and each child may have its
  own (p-A-0 RT4/RT5). Scratch is freeform, not evidence, not reviewed, never
  frozen. Children edit only their own scratch; the lead promotes findings into
  S1–S7/R6. Archive with the run; never cite scratch as acceptance evidence.
- **UI changes:** U-NN-nn with states, viewports, before/after, node IDs and run
  ID; capture baseline, pre-review, post-repair, closeout. Acceptance captures
  must be from the running DSH host; preview-harness captures are design aids,
  labelled not-acceptance, never review evidence.
- **Sync:** every change names its p-2-0 screen, p-3-0 A row, p-4-0 D row and
  docs/AGENTS impact on R5. Done requires zero linked rows; no visual delta is
  explained, not assumed.
- **Evidence:** by work type (code tests/typecheck; design captures/states;
  architecture mapping/screenshot; docs links). The repo is git: use commit IDs
  and exact commands; Paper-only changes use an artifact manifest + before/after.
- **Freshness:** check column counts, statuses, reviewer, run page and Updated at
  run start and closeout. Freeze accepted captures; no silent edits after Done.

P0 corrections are in force: gate 3 is **Definition of Reviewable** (not Done);
T-002 is now In progress with Run 01 (01-m0-mount-spike); DoR/DoD waivers must be
written.

## Architecture blueprint

The architecture blueprint and diagrams live on Paper page `p-3-0`
("Architecture — DSH plugin/app"), not in this repo's Markdown. A5–A7 map the
exact Effect, Effect UI, UI SDK and Alchemy Domain primitives/components in use.
A9 is the wiremap model rendered (nodes, edges, and the rules the gate enforces);
it is generated from `wiremap/model.txt` and every model node must appear on it
(`wiremap/paper-map.json` + `scripts/wiremap.test.mjs`).
Use `.agents/skills/architecture-blueprint` and its bundled Paper helper for any
architecture diagram or blueprint change. Do not create `ARCHITECTURE-*.md` or
diagram sources in the repo; keep docs as links to Paper.

## Conventions

- Vendor pins over floating versions; update VENDOR.json with SHA-256 and verify.
- Prefer an adapter package around each pre-release dependency.
- UI SDK web components and @effect/ui-kit have disjoint roles; test focus and
  dismissal paths where they meet.
- Verify plugin changes with the provider tests and a headless DSH mount.
- The repo is a git repository as of 2026-11-27. Commit code and evidence
  changes; use commit IDs in S3/S6 and keep Paper manifests for Paper-only changes.
