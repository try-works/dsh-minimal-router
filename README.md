# dsh-minimal-router

A DSH plugin that routes every agent turn - including every spawned worker and assistant - between your **local MLX engine** and **remote models**, and shows exactly why. It also makes subagents *small*: a lean preset, a role-scoped context window and tool results pruned to references before they ever reach the child.

Every number in this README was measured on a live install (macOS, oMLX 0.8.3 serving Qwen4-35B-A3B, DSH desktop). Sources are given per row so you can re-check them.

<img width="1296" height="834" alt="image" src="https://github.com/user-attachments/assets/20d212e4-4d68-4f73-a9e0-9fbf48b520d4" />


## What it does

- **Routes by role.** L1 (main session), L2 (workers), L3 (assistants) and the Advisor each have their own model, fallback chain and speed floor. Decision order: *residency -> headroom -> floor -> fallback*. Every step ends `applied` or `not applied` **with a reason**, never deferred.
- **Measures the engine instead of trusting its average.** oMLX reports a lifetime average (it read **18.2 tps** while the same model delivered **189.9 tps** on a real request). The router measures every request it proxies and probes each local model, and routes on those fresh readings.
- **Spawns small children.** A worker/assistant runs the plugin's **lean preset**, gets the **role's context window**, and receives large tool results as **references**, not bodies.
- **Explains itself.** A ledger records one row per decision; the UI (Overview / Models / Routing / Activity / Engine / Context / Roles) shows the reasoning and the live numbers.

<img width="2314" height="1309" alt="image" src="https://github.com/user-attachments/assets/4ed11c74-bb0a-4d58-ab34-fcc73c0de825" />


## How it works

| Piece | What it does |
|---|---|
| **Engine adapter** | The only transport to the local engine. Streams each request, assembles the reply, and records the decode window plus the engine's own `generation_tokens_per_second` as a fresh speed sample. |
| **Probe sweep** | Re-probes every local model every 2 minutes (64-token generation), so the floor always compares against a current reading, not the engine's lifetime average. |
| **Role routes** | The adapter is registered as `engine`, `engine-l1`, `engine-l2`, `engine-l3`, `engine-advisor`. A role route answers `resolveModel()` with **that role's context window**, which DSH records as the request window *and* uses to price the role's compaction. |
| **Lean presets** | `lean-worker` (delegation depth 1) and `lean-assistant` (depth 2 and deeper) ship inside the plugin: lean instructions, 9 core tools, a compaction group and the PTC executor. The Advisor keeps the full preset and no window cap. |
| **Tool subset** | A spawned child sees 9 core tools plus `cua` and `list_tools`; every other tool stays reachable through `list_tools` + `run_code` without paying for its schema. |
| **Pruning** | A tool result above the configured threshold becomes a short reference (body spilled to disk) before it reaches the child, driven by your saved Context document. |
| **Ledger** | One row per decision with role, model, gate, tps, tps source and reason. |

## What you gain - measured

| Measure | Without the router | With the router | Source |
|---|---|---|---|
| **System prompt of a child** | 32,716 tokens (full preset) | **5,904 tokens** (lean preset) | `contextBreakdown.systemTokens`, main session vs worker |
| **Context window a child runs with** | 1,048,576 (the model's own) | **131,000** (the role's setting) | `contextPressure.contextWindow` |
| **Pruning of a large tool result** | 38,893 chars into the child's context | **326 chars** (reference + spilled body) | `tool-results.jsonl` |
| **Decode speed used for routing** | 18.2 tps (engine lifetime average) | **189.9 tps** (engine per-request) - **228 to 245 tps** (probe) | oMLX `usage` vs `admin/api/stats` |
| **Local routing under load** | 9.3 tps, then remote fallback | **142.2 tps** (L2) and **180.6 tps** (L3), floor 30 met | ledger rows |
| **Four workers at once** | not modelled | 3 local at 173.9 tps, the 4th measures 7.1 tps effective and correctly falls back | ledger rows |
| **Tool schemas for a child** | not measured | **819 tokens**, with ~85 tools still callable via `list_tools` | `contextBreakdown.toolsTokens` |

The two numbers that matter most in practice: a child starts with a **5.5x smaller system prompt** and runs against a **131k window instead of 1M**, so it compacts far later and costs a fraction of the context; and local turns are routed on **~190-245 tps measurements instead of an 18.2 tps lifetime average**, which is the difference between always remote and actually using your GPU.

## Install

    npm i @try-works/dsh-minimal-router

Add it to a DSH profile; it registers the router, the two lean presets and the client UI (one sidebar entry, one main page, one Settings section):

    - insert:
        - id: router
          name: "@try-works/dsh-minimal-router"

## Configure

Everything is editable in the UI and stored in one document (`settings-pages.json`):

- **Roles** - model, fallbacks, floor (tps) and context window per role. The Advisor's window is *no cap* by default.
- **Context** - tool subset, pruning (mode / trigger / thresholds / spill) and the inline summariser.
- **Engine** - endpoint, API key, adapter kind and health.
- **Policy** - the default role chain and the global floor.

## Verify it yourself

    node scripts/verify-run37-live.mjs                        # presets + context windows of the newest children
    node scripts/spawn-ab-capture.mjs <label> <session-id>    # capture one spawn as an arm JSON
    pnpm test                                                 # plugin suite, wiremap gate, projection cache

The side-by-side report for the spawn measurements is [docs/assets/runs/37-lean-subagent/verification/spawn-verification.html](docs/assets/runs/37-lean-subagent/verification/spawn-verification.html).

## Limitations (honest)

- **Remote role windows are not applied yet.** DSH reads a window only from the adapter, and the built-in remote provider id is fixed, so a remote child keeps the provider's own window. The fix - a router-owned mirror provider per remote role - is recorded as an intent (T5 `I-37-01`), not implemented.
- **Settings are read at boot.** Editing `settings-pages.json` on disk does not take effect until a restart; use the Settings UI, which updates the live document (F-37-09).
- **The Advisor has no cap** by design - it is meant for large remote models.
- **Probe cost:** one 64-token generation per local model every 2 minutes.

## Docs

- [Architecture](docs/ARCHITECTURE.md) - prose context; the blueprint and diagrams live in Paper
- [Story UX](docs/STORY-UX.md) - the sentence model behind the UI
- [Wiremap](docs/WIREMAP.md) - the architecture model in the repo, with its drift gate
- [Workflow](docs/WORKFLOW.md) - how runs, gates and reviews work
