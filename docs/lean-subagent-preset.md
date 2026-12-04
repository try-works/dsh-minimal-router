# Lean subagent spawn — PTC preset analysis

Goal: reduce the context size a subagent is spawned with. Findings are source-verified
against /Users/erik/DEV/dsh-local-router/.dsh35-src/node_modules/@deepseek-ai (DSH checkout).

## 1. What the current PTC preset is

- The desktop profile selects the **ptc** preset: `agent-preset-registry` config has
  `default: standard`, `selectedDefault: ptc` (`cordis.patch.yml:134-138`).
- PTC mode means the child's single named tool is `run_code` (the PTC transport,
  `RUN_CODE_NAME` in dsh-tools, executed by dsh-tool-executor-ptc). `run_code` is the
  envelope; the end-capability tools are called *inside* a program as `await tools.name(args)`.
- **Key fact:** PTC mode injects a generated **TypeScript SDK** (`tools:sdk`) into the system
  prompt — "the pure projection from registered tool schemas to the TypeScript SDK text the
  model programs against" (`dsh-tool-executor-ptc/lib/index.js:684`). So every registered
  tool's schema is rendered into the seed, just as TypeScript rather than JSON Schema.
- The tool run_code's own description says: "Call tools as `await tools.name(args)` per the
  declarations in the system prompt" — confirming the declarations live in the seed.

## 2. What makes up a subagent's spawn context (largest first)

1. **The `tools:sdk` section** — a TypeScript rendering of every tool schema in the preset.
   This scales with tool COUNT and schema complexity. Measured: an unrestricted child exposes
   110 tools; a 9-core child exposes 10 (9 core + cua).
2. **Instructions / persona** — the preset's prompt sections (system prompt).
3. **The task prompt** — the `prompt` argument to `subagent`.
4. **Inherited turns** — only for `subagent_fork`; a fresh `subagent` seeds with none.

## 3. Levers to reduce spawn context, in order of effect

1. **Fewer tools in the preset composition** — the dominant lever. A lean preset that composes
   only the 9 core tools shrinks `tools:sdk` from ~110 schemas to ~10. This is a DSH-side
   preset definition (`{ id, plugins }` in the agentPresets registry), selectable per spawn via
   the subagent tool's `agentPreset` config.
2. **The 9-core `restrict`** (already shipped in Run 35) — masks tools at the registry, so
   `tools:sdk` drops to the 9 core. Caveat: it ALSO removes them from the child's callable
   `tools` object, so they are not discoverable — see §4.
3. **Leaner instructions/persona** — a smaller system prompt in the preset.
4. **Fresh `subagent` over `subagent_fork`** — avoids inheriting the parent's turns.
5. **Per-role context window** (decided 2026-12-05) — caps the child's budget to a window tier
   (131k default), applied to any model in the role. This caps the ceiling but does NOT shrink
   the seed; combine with 1-4 for real reduction.

## 4. The list_tools gap

- There is no `list_tools` tool in DSH (0 occurrences). Discovery today is `Object.keys(tools)`
  inside a run_code program, which returns only the restricted set.
- `restrict` masks at the registry, so a 9-core child cannot see or call the other tools.
- To "inject few schemas but still discover the rest", we build a small `list_tools` tool that
  reads the registry's `knownNames` (the registry keeps a definitions map) and returns names
  only — no schemas injected. Note: a tool listed but not in the child's `tools` object is not
  callable, so discoverability and callability must be reconciled with the lean preset's tool set.

## 5. Recommendation (Run 37)

Three slices:
- **S1** — a lean PTC preset (dsh-side definition) composed of run_code + the 9 core tools +
  lean instructions, selected for Workers and Assistants.
- **S2** — a built `list_tools` discovery tool (router-side) that returns registry names.
- **S3** — per-role context-window tier on the Roles page (131k default), applied to the role's
  model at spawn.

The tool subset (Run 35, `restrict` 9-core) already delivers the schema-injection reduction;
the lean preset and list_tools complete the "lean at spawn, discoverable on demand" story.
