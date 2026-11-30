# AGENTS.md — dsh-local-router (project guide)

Read /Users/erik/DEV/AGENTS.md first: it owns the ecosystem vision, stack rules, knowledge plugins and conventions. This file adds project-local facts only.

## What this repo is

dsh-local-router is a DSH plugin that routes agent/subagent requests between the local oMLX pool and remote models and explains every decision. The Overview is one Story UX sentence; every other page is evidence for it. Status: pre-implementation design, packages empty, plugin name a working name.

Read in order: README.md (orientation) · docs/STORY-UX.md (sentence, fragments, editing states, agent contract, tests) · docs/ARCHITECTURE.md (stack table, packages, policy flow, agent surface, risks, milestones) · docs/VENDORING.md (pins, commands, caveats) · docs/DSH-UI.md (the page in DSH: sidebar entry, main page, settings section, slot contract, interaction rules) · .agents/skills/architecture-blueprint/SKILL.md (blueprint lives in Paper, never in Markdown) · docs/WORKFLOW.md (approved workflow: gates, seven stages, R1–R8, review/repair, UI/architecture sync) · docs/AGENT-BRIDGE.md (how subagents and shared tasks appear on R8).

## Stack

Vendored under vendor/ with SHA-256 pins and a reproducible script: effect 4.1.6 · @effect/ui, @effect/ui-kit, @effect/ui-devtools (snapshot fb618d4) · @alchemy.run/domain 2.0.0-beta.87 · @ui-sdk/core, @ui-sdk/web 0.1.0-beta.17. alchemy 2.0.0-beta.87 is an npm peer, not vendored. Telemetry comes from the oMLX 0.8.3 admin API. DSH client is React 18; Effect UI mounts into a DOM container; UI SDK is used as web components via Html.customElement.

Commands: `pnpm install` · `pnpm vendor` (fetch/extract missing or mismatched artifacts) · `pnpm vendor:verify` (SHA-256 check) · `pnpm smoke` (import smoke test for the vendored stack).

## Packages (empty, to build)

- packages/domain/ — Policy aggregate, commands, events, rejections, story projection, ceiling function, ledger schema, oMLX client.
- packages/ui/ — Effect UI Story UX, then Models/Routing/Activity/Settings.
- packages/plugin/ — cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client.
- packages/deploy/ — optional Alchemy stack.

Decision order: scope → residency → headroom → floor → fallback. The policy is the only writable object; agents use typed tools/commands, never edit the sentence.

## Knowledge plugins

Installed in DSH, loaded through the skill catalog. Load the overview, then one task skill, then only the pages it references; never read whole reference trees.

- dsh-alchemy-domain — policy domain, commands/events, Story tests, hosting. Start alchemy-domain-overview; modeling for the Policy aggregate, testing for given/when/then.
- dsh-effect-ui — the UI. Start effect-ui-overview or effect-ui-handbook; effect-ui-story-scene is P1 and required; effect-ui-kit has all 48 kit modules.
- dsh-ui-sdk — chips/editors and agent-ready controls. Start ui-sdk-overview; ui-sdk-components has all 55 components; ui-sdk-agents covers agent key/permissions.
- dsh-effect-ts — runtime, services, Schema, errors, observability, platform. Start effect-ts; effect-api for exact signatures; effect-observability is P1 required.

## UI entry points

DSH owns the shell. Router contributes one sidebar entry, one main page with tabs Overview/Models/Routing/Activity/Engine, and one Settings section. Models shows local and remote models. Engine is the fifth tab and shows only local engine models/config plus adapter kind/endpoint/auth/health: not a sidebar entry, not a separate main page, not Router Settings. No backend field names in the other tabs.

## Milestone

M0: mount spike + Story UX slice (policy model, the five-statement sentence, one chip editing a command, Story/Scene tests). M1: domain + policy API + ledger + tools. M2: host routing with real oMLX data. M3: evidence pages. M4: optional deploy and packaging.

P1 rules now: Story and Scene tests for every Effect UI component, Alchemy Domain Story tests for every policy behavior, observability baseline for every service/command.

## Task board and workflow (mandatory)

The workflow is docs/WORKFLOW.md. Paper is the record; DSH is the execution surface. Every implementation is a run; every run has a card on Paper p-5-0 (T1), and only tasks with a run page may sit on T1. Every card names its NN-slug run and links its page.

The lead is always the task owner: it assigns subagents when parallel work helps, reviews their work, stays accountable, and never approves its own work — an independent reviewer does. Runs are global NN-slug from 01; the earlier setup pages are Process 01–04 (archived reference, not runs).

Task first: no code, design/architecture/design-system edit, tracked-file command or review starts without a card. Reads, research and typos are exempt.

Every run starts a DSH goal naming the task, run and completion condition, and continues until Review with evidence or a recorded real blocker. Never end after announcing the next step.

Card and state ship together: a run needs its run page (`Run NN — NN-slug`, R1–R8), runs/<NN-slug>/run.json and a T1 card linking the page, with `paper.t1Card`/`paper.t1Column` recording the node id and column — the validator rejects Review/Done without them. A run page without a card is invisible work; a T1 card without a run page or link is invalid.

run.json (goal, Paper page, stages, todos, requirement traceability, review register, closeout) is the source of truth and stays current at every gate; validate with `node scripts/run-state.mjs`. Every mirrored Paper node is named in runs/<slug>/paper-map.json, read back into paper-snapshot.json and compared by `scripts/paper-sync.mjs check` (also run by the test suite); push values with `paper-sync.mjs print`. Never edit the json or the snapshot to silence a mismatch — fix the Paper node.

Traceability: S1 assigns R-NN-xx ids; R0 maps every requirement to implementation, named test and review ids; R6b records every verdict (reviewer, scope, verdict, commit, findings, repairs). A requirement is covered only when code, named test and review all exist, and a run without R0/R6b is not reviewable.

Analysis first: R1a investigates the actual codebase and stack (DSH APIs/hooks, provider/model config, Effect/Effect UI/UI SDK/Alchemy primitives, files, symbols, tests, feasibility, options) and cites evidence; never assume an API. No R1a means not Ready, and R1b must cite R1a.

Every requirement gets a TDD plan on R1b before implementation (red test, green code, refactor, verification) and an implementation summary on R2c after (files, tests/results, commands, commit). No plan means not Ready; no summary means not Reviewable.

Each requirement is a complete spec on R1c and in run.json: description, rationale, acceptance, architecture changes, UI changes, stack primitives, phases, tasks, per-task TDD, verification, dependencies, out-of-scope, risks. Architecture and UI must state their changes or none (R7c when no UI); stack must name the primitives actually used. No stack, phases, tasks or TDD means not Ready.

States: canonical state machines live on p-G-0 (SM1 routing, SM2 host route application, SM3 evidence/UI, SM4 policy write). Every run's R1s mirrors the affected board and links it; update p-G-0 whenever a state, transition, guard or retry changes. Run state carries `stateMachines[]`. Stale canonical or run state is not Reviewable or Done.

Backend boundary: the routing core is backend-agnostic; only the local backend adapter sees oMLX endpoints and payloads. oMLX is current; mtplx and mlx-serve are future adapters plus contract tests, not engine forks. DSH provider mapping is separate.

Gates: T5 intent → Ready (run page from p-A-0, acceptance, template, links, card on T1) → In progress (owner, analysis, baseline) → Review (S1, S2A, S2B, S3–S6, brief, reviewer ≠ author) → Done (S7, approved review, sync verified, closeout, R8 reconciled). Blocked is a tag. S1/S2A/S2B/S3–S7 are scaffolded, filled continuously and never empty at Done.

Stages: S1 requirements/acceptance · S2A analysis (R1a) · S2B plan (R1b) · S3 implementation · S4 evidence/sync · S5 summary/decisions · S6 verification · S7 review/closeout. Story and Scene tests are always required, even for a small UI slice.

Review: native DSH subagent first (subagent/subagent_fork); named self-audit plus Erik approval only when no independent child is available; no external CLI tier. A parked child is not approval — fail closed. Reviewer APPROVE is not Erik approval: the run stays in Review and T1 stays out of Done until Erik explicitly approves, and no final approved/Done state is written before that.

Canonical pages p-2-0, p-4-0 and p-G-0 are Erik-owned and read-only for agents and subagents during a run; UI work goes on the run page only. On an unauthorized edit: stop, report created/modified/deleted nodes, delete the created nodes, and restore only from Paper history or an approved capture — never reconstruct by guessing. The run is blocked until restored and reviewed.

Paper UI gate: build every UI on the current run page first, never on canonical p-2-0/p-4-0; verify the run design against R1c and the p-2-0 artboards, then have a separate ui-reviewer review it visually. Only an APPROVEd run design may be implemented, and promotion to canonical happens only in a later approved step.

UI review: reviewers inspect the actual app in an isolated `dsh web` instance at 1440 and 390, compare it with the approved Paper design, and record capture paths and node ids. Code/tests/preview-only review does not count. Use docs/STYLE-CHECK.md (computed styles, code-to-design table, labelled Paper-vs-live image on R7c).

Verification: a dedicated subagent verifies the plugin in a separate DSH instance/profile/port, exercises the real behavior and records commands/evidence. The author's unit tests are not verification; if the verifier cannot reach the surface, verification fails and the run stays in Review. UI is verified with a separate `dsh web` profile/port and browser captures; a preview harness or static screenshot is never acceptance evidence. Deferrals are not free: acceptance items cannot be parked, and every scope cut is written into S5 with reason and approver.

A run that changes an Effect UI page records a DevTools session: start the server on 4774 with `--dispatch` before the harness, open the page with `localStorage.routerDevtools = "1"`, then get_state → dispatch → wait → diff_state with a cross-check (WORKFLOW §18, docs/DEVTOOLS.md).

Agent team: named, continuable subagents per role/stage with explicit provider/model routes — planner, implementer, verifier, reviewer, ui-reviewer (WORKFLOW §19), recorded on R8 and in run.json `agents[]`. Reuse the same verifier/reviewer for repairs; verifier and reviewer never self-approve.

Stage audit-repair: every stage needs a lead audit of the subagent artifact, findings, a repair round with the same subagent and a closed re-audit, recorded as `stageAudits[]` and R2d. No audit means the stage and run are not reviewable. Every delegated implement/test/review stage also records the five-part audit: action records in-run, main-agent verification, acceptance decision, refresh handling, repair after verification.

Paper MCP: the desktop profile exposes the Paper Desktop MCP server as `paper` (`mcp__paper__*`); root and subagents verify it before any Paper work. Missing tools are P0 — fix the profile entry/restart, never a temp script.

Agent teams and shared tasks: DSH shared tasks are in-run work packets; they appear as rows on R8, not as T1 cards. Paper is a checkpoint snapshot, never a second live task board. Token/time is "not captured" unless a source exposes it.

Decisions: when blocked, put the decision on R9, screenshot the board, save it under docs/assets/runs/<run>/decisions/, show it in session and ask for the option. A prose-only decision request is incomplete.

Scratch: a run may have one lead scratch board and each child its own (p-A-0 RT4/RT5). Scratch is freeform — not evidence, not reviewed, never frozen. Children edit only their own; the lead promotes findings into S1–S7/R6. Archive it with the run and never cite it as acceptance evidence.

UI changes: U-NN-nn with states, viewports, before/after, node ids and run id, captured at baseline, pre-review, post-repair and closeout. Acceptance captures come from the running DSH host; preview-harness captures are labelled design aids, never review evidence.

Sync: every change names its p-2-0 screen, p-3-0 A row, p-4-0 D row and docs/AGENTS impact on R5. Done requires zero linked rows, and no visual delta is assumed — it is explained.

Evidence by work type: code (tests/typecheck), design (captures/states), architecture (mapping/screenshot), docs (links). The repo is git: use commit ids and exact commands; Paper-only changes use an artifact manifest plus before/after.

Freshness: check column counts, statuses, reviewer, run page and Updated at run start and closeout. Freeze accepted captures and never silently edit after Done.

One card per bounded run: a new intent goes to T5 and becomes a card only when its run page exists; a rejected run reopens the same card as the next run.

P0 corrections in force: gate 3 is Definition of Reviewable (not Done); an intent without a run page stays on T5; a T1 card is invalid without its run page; T-002 is In progress with Run 01 (01-m0-mount-spike); DoR/DoD waivers must be written.

## Architecture blueprint

The blueprint and diagrams live on Paper page p-3-0 ("Architecture — DSH plugin/app"), not in this repo's Markdown; A5–A7 map the exact Effect, Effect UI, UI SDK and Alchemy Domain primitives in use. Use .agents/skills/architecture-blueprint (with its Paper helper) for any blueprint or diagram change. Never create ARCHITECTURE-*.md or diagram sources here; keep docs as links to Paper.

## Conventions

- Vendor pins over floating versions; update VENDOR.json with SHA-256 and verify.
- Prefer an adapter package around each pre-release dependency.
- UI SDK web components and @effect/ui-kit have disjoint roles; test focus and dismissal paths where they meet.
- Verify plugin changes with the provider tests and a headless DSH mount.
- Commit code and evidence changes (git repo since 2026-11-27); use commit ids in S3/S6 and keep Paper manifests for Paper-only changes.
