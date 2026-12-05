# dsh-minimal-router

A DSH plugin that routes agent and subagent requests between the local oMLX pool and
remote models — and explains every decision.

The router is configured through **Story UX**: settings are rendered as a sentence whose
fragments are the configuration, and each fragment is a clickable chip that opens its own
editor. The model and role fragments write the role/context settings document; the floor and
the policy revision live in the policy itself. Every other page is evidence for that sentence.

- [Architecture](docs/ARCHITECTURE.md) — prose context; the architecture blueprint and diagrams live in Paper ([page p-3-0](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-3-0)) and are maintained with `.agents/skills/architecture-blueprint`
- [Design system](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-4-0) — pages, surfaces, foundations/theme, components/variants, states and page compositions
- [States and state machines](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-G-0) — canonical SM1–SM4, maintained across runs
- [Task board](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-5-0) — every T1 task has a run page; intents without a run page live on T5; templates, run protocol and card anatomy
- [Run 01 — 01-m0-mount-spike](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-B-0) — first real run: R1, S1–S7, R8, run and subagent scratch
- [Process 01 — foundations setup](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-6-0) — archived process record, not a real run
- [Process 02 — workflow adaptation](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-7-0) — archived process record
- [Process 03 — agent bridge](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-8-0) — archived process record
- [Process 04 — run template](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-A-0) — the template: R1, S1–S7 artifacts, R8, run and per-subagent scratch; copy per run
- [Run 04 — 04-m2-host-routing](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-E-0) — M2 host routing with real oMLX telemetry, backend-agnostic LocalBackend and DSH model selection
- [Workflow](docs/WORKFLOW.md) — approved task-first, eight-gate, R1–R8 run contract
- [Agent bridge](docs/AGENT-BRIDGE.md) — DSH teams/subagents/shared tasks → Paper R8
- [Paper MCP](docs/PAPER-MCP.md) — required profile bridge, verification and P0 runbook
- [Story UX](docs/STORY-UX.md)
- [Vendoring](docs/VENDORING.md) — Effect, Effect UI, Alchemy Domain and UI SDK are pinned
  under `vendor/` (`pnpm vendor`, `pnpm vendor:verify`, `pnpm smoke`)
- [Agent guide](AGENTS.md) — vision, stack, plugin knowledge and conventions
- [DSH UI](docs/DSH-UI.md) — the full screen set inside DSH, the three entry slots, and the per-page specs
- Design source: Paper file `01M886MM65ERCVH3JBN3RP81N8` ("dsh-concurrency-scheduler", page "Model router")
- Documentation plugins live in their own repositories, separate from this router project:
  [`../dsh-effect-ts`](../dsh-effect-ts/README.md) — Effect TS v4 (11 skills, 76 guides,
  462-module API reference); [`../dsh-effect-ui`](../dsh-effect-ui/README.md) — Effect UI
  (13 skills, 48 kit components, 22 ai-docs, Story/Scene P1);
  [`../dsh-ui-sdk`](../dsh-ui-sdk/README.md) — UI SDK (5 skills, 55 components);
  [`../dsh-alchemy-domain`](../dsh-alchemy-domain/README.md) — Alchemy Domain (7 skills,
  44 docs pages, 43-module API reference). All four are installed in the desktop and
  headless DSH profiles and inject a brief prompt overview with progressive disclosure.

Status: M0/M1/M2 implemented. Run 04 delivered backend-agnostic host routing, real
oMLX telemetry and DSH model selection (approved 2026-11-27). Next: M3 evidence pages.
`dsh-local-router` is the working name. The four documentation plugins are
installed and readable by agents (desktop + headless DSH profiles, prompt overview hooks).
