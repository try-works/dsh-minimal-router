# R-37-01 — Lean role presets in DSH (lean-worker, lean-assistant, advisor)

Status: source-verified. A preset is a **cordis plugin entry**; the built-in preset
definitions and the minimal-mode compositions are now located on disk. Proposal only —
the live profile is not touched.

## How DSH creates a preset (source-verified)

`@deepseek-ai/dsh-agent-preset` is a cordis plugin whose only job is to declare a preset
(`dsh-agent-preset/lib/index.js`):

```js
var AgentPreset = class {
  static inject = ["agentPresets"];
  static Config = z.object({
    id: z.string().required(), name: z.string(), description: z.string(),
    order: z.number(), plugins: z.array(z.any()).required()
  });
  async *[Service.init]() { yield await this.ctx.agentPresets.register(this.config); }
};
```

A preset is created by adding a `dsh-agent-preset` entry to a cordis composition. The
registry's `register(definition)` mounts `plugins` in an isolated realm
(`dsh-agent-preset-registry/lib/index.js:486,219` `mountPreset`); services mounted without an
`isolate` group leak to the root realm and fail the mount ("Preset services require isolate
realms", `leakedServices` at :108). Selection at spawn is the subagent tool's
`agentPreset` / `allowedAgentPresets` config (`dsh-tool-subagent/src/preset-selection.ts`).

## Built-in presets reference

### The four preset cards (`dsh-web-app/presets/`)

The built-in preset **cards** are `dsh-agent-preset` declarations shipped by
`@deepseek-ai/dsh-web-app`:

`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-web-app/presets/`
- `standard.patch.yml` — id `standard`, order 1 (native executor, full tools)
- `ptc.patch.yml` — id `ptc`, order 2 (standard + `tool-executor-ptc` = batch `run_code`)
- `minimal.patch.yml` — id `minimal`, order 3 (terminal + image reading + compaction)
- `cordis.patch.yml` — id `cordis`, order 4 (creator mode, + `tool-cordis`)

Each is an `- insert:` block with row `{ id: preset-<x>, name: '@deepseek-ai/dsh-agent-preset', config: { id, order, plugins } }`.
`name`/`description` are omitted (the UI supplies localized card text for the built-in group);
custom presets **should** set them for the custom-group card.

#### `ptc` — the 24-plugin reference for the lean family

1. `persona` — `@deepseek-ai/dsh-persona`, `prefix: "You are a coding agent powered by the {{model}} model."`
2. `agent-instructions` — `@deepseek-ai/dsh-agent-instructions`, `maxBytes: 65536`
3. `time-context` — `@deepseek-ai/dsh-time-context`
4. `tool-bash` — `@deepseek-ai/dsh-tool-bash`, `disabled: !!js process.platform === 'win32'`
5. `tool-pwsh` — `@deepseek-ai/dsh-tool-pwsh`, `disabled: !!js process.platform !== 'win32'`
6. `tool-fs` — `@deepseek-ai/dsh-tool-fs`, `config.applyPatch: false`
7. `tool-fs-search` — `@deepseek-ai/dsh-tool-fs-search`, `config.sampleOverCapGlobResults: false`
8. `tool-jobs` — `@deepseek-ai/dsh-tool-jobs`
9. `tool-schedule` — `@deepseek-ai/dsh-tool-schedule`
10. `skill-filesystem` — `@deepseek-ai/dsh-skill-filesystem`
11. `tool-skill` — `@deepseek-ai/dsh-tool-skill`
12. `command-goal` — `@deepseek-ai/dsh-command-goal`
13. `tool-goal` — `@deepseek-ai/dsh-tool-goal`
14. `planning` — `cordis:group` (`isolate: { planMode: true }`) → `plan-mode` `@deepseek-ai/dsh-plan-mode` (long section)
15. `compaction` — `cordis:group` (`isolate: { compaction: true, toolResultPruner: true }`) → `compaction-basic` `@deepseek-ai/dsh-compaction-basic`, `command-compact` `@deepseek-ai/dsh-command-compact`, `tool-result-pruner` `@deepseek-ai/dsh-compaction-tool-result-pruner` (`thresholdChars: 8192, headChars: 4096, tailChars: 1024`)
16. `delegation` — `cordis:group` (`isolate: { workflowEngine: true }`) → `tool-subagent-control` (`interrupt: false`), `tool-subagent` (`provider: spawn, toolName: subagent, modelSelection: true, modelDiscovery: true`), `tool-subagent-fork` (`provider: fork, toolName: subagent_fork`), `workflow-ptc` (`disabled: true`), `tool-workflow` (`disabled: true`)
17. `tool-ask-user` — `@deepseek-ai/dsh-tool-ask-user`
18. `tool-todo` — `@deepseek-ai/dsh-tool-todo`, `config.allowParallelInProgress: true`
19. `tool-web` — `@deepseek-ai/dsh-tool-web`, `config: { fetch: true, searchTimeoutMs: 60000 }`
20. `tool-executor-ptc` — `@deepseek-ai/dsh-tool-executor-ptc`  ← PTC `run_code`
21. `present` — `@deepseek-ai/dsh-tool-present`
22. `tool-office` — `@deepseek-ai/dsh-tool-office`
23. `tool-plugin-manager` — `@deepseek-ai/dsh-plugin-manager/tools`, `disabled: true`
24. `tool-plugin-market` — `@deepseek-ai/dsh-plugin-market/tools`, `disabled: true`

#### `minimal` (the "Minimal mode" card) — exact

`minimal.patch.yml` (id `minimal`, order 3) is the card *"The agent uses a terminal and
image reading, with context compaction. Useful for testing and comparing its basic
performance."*:

```yaml
- insert:
    - id: preset-minimal
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: minimal
        order: 3
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: You are a helpful software engineer assistant.
              complete: true                 # prefix IS the whole system prompt
              includeRuntimeContext: false   # no dynamic runtime-context snapshots
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
            config:
              read: false
              readImage: true
              write: false
              edit: false
          - id: compaction
            name: cordis:group
            group: true
            isolate:
              compaction: true
            config:
              - id: compaction-basic
                name: '@deepseek-ai/dsh-compaction-basic'
              - id: command-compact
                name: '@deepseek-ai/dsh-command-compact'
          - id: persistent-shell
            name: cordis:group
            group: true
            isolate:
              terminals: true
            config:
              - id: pty
                name: '@deepseek-ai/dsh-terminal'
              - id: terminal-bash
                name: '@deepseek-ai/dsh-terminal-bash'
                disabled: !!js process.platform === 'win32'
                config:
                  timeoutMs: 300000
              - id: persistent-bash
                name: '@deepseek-ai/dsh-tool-bash-persistent'
                disabled: !!js process.platform === 'win32'
                config:
                  timeoutMs: 300000
                  description: |-   # lean tool description
                    Run commands in a bash shell
                    * When invoking this tool, the contents of the "command" parameter does NOT need to be XML-escaped.
                    * Network access depends on the task environment. Prefer configured mirrors/proxies when they are available.
                    * State is persistent across command calls and discussions with the user.
                    * To inspect a particular line range of a file, e.g. lines 10-25, try 'sed -n 10,25p /path/to/the/file'.
                    * Please avoid commands that may produce a very large amount of output.
                    * Please run long lived commands in the background, e.g. 'sleep 10 &' or start a server in the background.
              - id: terminal-pwsh
                name: '@deepseek-ai/dsh-terminal-bash'
                disabled: !!js process.platform !== 'win32'
                config:
                  shellDialect: pwsh
                  timeoutMs: 300000
              - id: persistent-pwsh
                name: '@deepseek-ai/dsh-tool-pwsh-persistent'
                disabled: !!js process.platform !== 'win32'
                config:
                  timeoutMs: 300000
                  description: |-
                    Run commands in a PowerShell shell
                    * When invoking this tool, the contents of the "command" parameter does NOT need to be XML-escaped.
                    * You don't have access to the internet via this tool.
                    * State is persistent across command calls and discussions with the user.
                    * Use native Windows paths (C:\...) and $env:NAME variables; this is PowerShell, not bash.
                    * Please avoid commands that may produce a very large amount of output.
                    * Please run long lived commands in the background, e.g. 'Start-Job' or start a server with Start-Process.
```

### The minimal SDK **host bundle** (`dsh-sdk-minimal/cordis.patch.yml`) — distinct from the card

A second, richer "minimal mode" is the **standalone minimal SDK profile bundle**
`@deepseek-ai/dsh-sdk-minimal` ("JSON-RPC, one DeepSeek adapter, persistent shell, and
JSONL sessions"). Unlike the ordinary SDK profile it does **not** layer over `dsh-base` —
its `insert:` is the complete Cordis tree, so it owns every service row explicitly. Exact rows:

`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-sdk-minimal/cordis.patch.yml`

| row | package | config |
|---|---|---|
| `llm-deepseek` | `@deepseek-ai/dsh-llm-deepseek-api-key` | `defaultContextWindow: Number(process.env.DSH_CONTEXT_WINDOW ?? 1000000)`, `streamIdleTimeoutMs: 172800000` |
| `tool-fs` | `@deepseek-ai/dsh-tool-fs` | `read: false, readImage: true, write: false, edit: false` |
| `working-directory` + `tool-working-directory` | `@deepseek-ai/dsh-working-directory`, `@deepseek-ai/dsh-tool-working-directory` | — |
| `token-meter` | `@deepseek-ai/dsh-token-meter` | — |
| `compaction-basic` + `image-offload` | `@deepseek-ai/dsh-compaction-basic`, `@deepseek-ai/dsh-compaction-image-offload` | — |
| `sandbox` + `sandbox-policy` | `@deepseek-ai/dsh-sandbox-local`, `@deepseek-ai/dsh-sandbox-policy` | `mode: danger-full-access`, `workspaceRoot: process.cwd()` |
| `subprocess` + `pty` | `@deepseek-ai/dsh-subprocess-local`, `@deepseek-ai/dsh-terminal` | — |
| `terminal-bash`/`terminal-pwsh`, `persistent-bash`/`persistent-pwsh` | `@deepseek-ai/dsh-terminal-bash`, `@deepseek-ai/dsh-tool-bash-persistent`, `@deepseek-ai/dsh-tool-pwsh-persistent` | `timeoutMs: 300000` + lean `description` |
| `tools` + `tool-executor-native` | `@deepseek-ai/dsh-tools`, `@deepseek-ai/dsh-tool-executor-native` | **native** executor (not PTC) |
| `system-prompt` | `@deepseek-ai/dsh-system-prompt` | `includeHarnessIdentity: false, includeRuntimeContext: false, personaPrefix: 'You are a helpful software engineer assistant.'` |
| `agent`, `agent-loop` (`agents: []`), `llm-retry`, `jobs` | `@deepseek-ai/dsh-agent`, `@deepseek-ai/dsh-agent-loop`, `@deepseek-ai/dsh-llm-retry`, `@deepseek-ai/dsh-jobs-local` | — |

The important difference for us: **minimal SDK is a native-executor host bundle with a tiny
tool set** (terminal + read_image), while our lean presets are **PTC + the 9 core tools**.

### Optimizations to copy into lean-worker/lean-assistant

| minimal does | copy into lean presets? |
|---|---|
| **`compaction-basic` always on**, wrapped in a `cordis:group` `isolate: { compaction: true }` | **Yes — copy.** Add a `compaction` group with `compaction-basic` to each lean preset so compaction is guaranteed for the child regardless of the host's global `compaction-basic` row. (minimal SDK also adds `compaction-image-offload`; optional.) |
| **`token-meter`** (`@deepseek-ai/dsh-token-meter`) | **Inherited, do not re-list.** `token-meter` is a Service, already registered globally by `dsh-base` (`dsh-base/cordis.patch.yml:352-353`), so the desktop-profile presets see it on the host plane. The minimal SDK lists it only because that bundle is standalone (no `dsh-base`). Re-listing a Service in a preset without an `isolate` group leaks to the root realm and fails the mount. |
| **Short lean system prompt** | **Yes.** `persona` with a short prefix (and optionally `includeRuntimeContext: false` / `complete: true`, the minimal card's aggressive form). The SDK form is `system-prompt.includeHarnessIdentity: false, includeRuntimeContext: false, personaPrefix: 'You are a helpful software engineer assistant.'`. Our presets keep the short ptc-style persona. |
| **Tool discipline** (enumerate only what the child needs) | **Yes — pattern.** We keep the same discipline, but our set is the 9 core tools, not terminal+image. |
| **Lean tool `description`** (`persistent-bash` short custom text) | **Not needed** for the 9-core set (stock `tool-bash` is already lean); available as a lever. |

## The three lean role presets (proposal — add to the profile `cordis.patch.yml`)

The 9 core tools map to 7 plugin rows + the PTC executor (`read`/`write`/`edit` all come from
`tool-fs`; `grep`/`glob` from `tool-fs-search`):

| tool | plugin |
|---|---|
| read, write, edit | `@deepseek-ai/dsh-tool-fs` (id `tool-fs`) |
| bash | `@deepseek-ai/dsh-tool-bash` (id `tool-bash`) |
| grep, glob | `@deepseek-ai/dsh-tool-fs-search` (id `tool-fs-search`) |
| todo_write | `@deepseek-ai/dsh-tool-todo` (id `tool-todo`) |
| working_directory | `@deepseek-ai/dsh-tool-working-directory` (id `tool-working-directory`) |
| subagent | `@deepseek-ai/dsh-tool-subagent` (id `tool-subagent`, `provider: spawn`) |
| run_code (PTC) | `@deepseek-ai/dsh-tool-executor-ptc` (id `tool-executor-ptc`) |

`tool-working-directory` is listed explicitly (the built-in `ptc` omits it only because the
host layer registers it globally; listing it keeps the lean preset self-contained).
`token-meter` is intentionally **not** listed — it is global (dsh-base) and would leak as a
Service row; the child still meters tokens.

### lean-worker (L2 worker)

```yaml
- id: lean-worker
  name: '@deepseek-ai/dsh-agent-preset'
  config:
    id: lean-worker
    name: Lean worker (PTC)
    description: >-
      Lean PTC worker for L2 subagents: run_code + the 9 core tools (read, write,
      edit, bash, grep, glob, todo_write, working_directory, subagent) with lean
      instructions.
    order: 10
    plugins:
      - id: persona
        name: '@deepseek-ai/dsh-persona'
        config:
          prefix: You are a coding agent powered by the {{model}} model.
      - id: agent-instructions
        name: '@deepseek-ai/dsh-agent-instructions'
        config:
          maxBytes: 16384
      - id: time-context
        name: '@deepseek-ai/dsh-time-context'
      - id: tool-bash
        name: '@deepseek-ai/dsh-tool-bash'
        disabled: !!js process.platform === 'win32'
      - id: tool-pwsh
        name: '@deepseek-ai/dsh-tool-pwsh'
        disabled: !!js process.platform !== 'win32'
      - id: tool-fs
        name: '@deepseek-ai/dsh-tool-fs'
        config:
          applyPatch: false
      - id: tool-fs-search
        name: '@deepseek-ai/dsh-tool-fs-search'
        config:
          sampleOverCapGlobResults: false
      - id: tool-working-directory
        name: '@deepseek-ai/dsh-tool-working-directory'
      - id: tool-todo
        name: '@deepseek-ai/dsh-tool-todo'
        config:
          allowParallelInProgress: true
      - id: tool-subagent
        name: '@deepseek-ai/dsh-tool-subagent'
        config:
          provider: spawn
          toolName: subagent
          modelSelection: true
          modelDiscovery: true
      - id: compaction
        name: cordis:group
        group: true
        isolate:
          compaction: true
        config:
          - id: compaction-basic
            name: '@deepseek-ai/dsh-compaction-basic'
      - id: tool-executor-ptc
        name: '@deepseek-ai/dsh-tool-executor-ptc'
```

### lean-assistant (L3 assistant)

Same 13 plugin rows as `lean-worker` (identical tool set, PTC executor, lean instructions,
always-on compaction); only identity/order differ.

```yaml
- id: lean-assistant
  name: '@deepseek-ai/dsh-agent-preset'
  config:
    id: lean-assistant
    name: Lean assistant (PTC)
    description: >-
      Lean PTC assistant for L3 subagents: run_code + the 9 core tools (read, write,
      edit, bash, grep, glob, todo_write, working_directory, subagent) with lean
      instructions.
    order: 11
    plugins:
      - id: persona
        name: '@deepseek-ai/dsh-persona'
        config:
          prefix: You are a coding agent powered by the {{model}} model.
      - id: agent-instructions
        name: '@deepseek-ai/dsh-agent-instructions'
        config:
          maxBytes: 16384
      - id: time-context
        name: '@deepseek-ai/dsh-time-context'
      - id: tool-bash
        name: '@deepseek-ai/dsh-tool-bash'
        disabled: !!js process.platform === 'win32'
      - id: tool-pwsh
        name: '@deepseek-ai/dsh-tool-pwsh'
        disabled: !!js process.platform !== 'win32'
      - id: tool-fs
        name: '@deepseek-ai/dsh-tool-fs'
        config:
          applyPatch: false
      - id: tool-fs-search
        name: '@deepseek-ai/dsh-tool-fs-search'
        config:
          sampleOverCapGlobResults: false
      - id: tool-working-directory
        name: '@deepseek-ai/dsh-tool-working-directory'
      - id: tool-todo
        name: '@deepseek-ai/dsh-tool-todo'
        config:
          allowParallelInProgress: true
      - id: tool-subagent
        name: '@deepseek-ai/dsh-tool-subagent'
        config:
          provider: spawn
          toolName: subagent
          modelSelection: true
          modelDiscovery: true
      - id: compaction
        name: cordis:group
        group: true
        isolate:
          compaction: true
        config:
          - id: compaction-basic
            name: '@deepseek-ai/dsh-compaction-basic'
      - id: tool-executor-ptc
        name: '@deepseek-ai/dsh-tool-executor-ptc'
```

### advisor (full capability — no restrict, no context cap)

The advisor is a larger remote model that tolerates long context, so it must **not** be lean.

**Option A (recommended) — reuse the built-in `ptc` unchanged.** No new preset entry; the
router selects `agentPreset: ptc` for the advisor role. `ptc` already has the full 24-plugin
tool set, and the per-role 131k window is applied only to lean roles (the advisor keeps its
model's own window).

**Option B — a dedicated `advisor` card** (full built-in `ptc` plugins list, advisor persona):

```yaml
- id: advisor
  name: '@deepseek-ai/dsh-agent-preset'
  config:
    id: advisor
    name: Advisor (full)
    description: >-
      Full-capability advisor: the complete built-in ptc tool set, no tool restriction,
      no context cap — for the larger remote advisor model.
    order: 12
    plugins:
      - id: persona
        name: '@deepseek-ai/dsh-persona'
        config:
          prefix: You are a coding advisor powered by the {{model}} model. You review work and make recommendations.
      - id: agent-instructions
        name: '@deepseek-ai/dsh-agent-instructions'
        config:
          maxBytes: 65536
      - id: time-context
        name: '@deepseek-ai/dsh-time-context'
      - id: tool-bash
        name: '@deepseek-ai/dsh-tool-bash'
        disabled: !!js process.platform === 'win32'
      - id: tool-pwsh
        name: '@deepseek-ai/dsh-tool-pwsh'
        disabled: !!js process.platform !== 'win32'
      - id: tool-fs
        name: '@deepseek-ai/dsh-tool-fs'
        config:
          applyPatch: false
      - id: tool-fs-search
        name: '@deepseek-ai/dsh-tool-fs-search'
        config:
          sampleOverCapGlobResults: false
      - id: tool-jobs
        name: '@deepseek-ai/dsh-tool-jobs'
      - id: tool-schedule
        name: '@deepseek-ai/dsh-tool-schedule'
      - id: skill-filesystem
        name: '@deepseek-ai/dsh-skill-filesystem'
      - id: tool-skill
        name: '@deepseek-ai/dsh-tool-skill'
      - id: command-goal
        name: '@deepseek-ai/dsh-command-goal'
      - id: tool-goal
        name: '@deepseek-ai/dsh-tool-goal'
      - id: planning
        name: cordis:group
        group: true
        isolate:
          planMode: true
        config:
          - id: plan-mode
            name: '@deepseek-ai/dsh-plan-mode'
            config:
              section: |
                You are in plan mode. Stay in plan mode until the user approves your plan through exit_plan_mode or switches the session mode. Imperative language to implement changes means plan the implementation, not execute it. A user's conversational agreement — including an answer confirming something you asked — approves nothing and does not end plan mode; fold the confirmed decision into the plan and submit it through exit_plan_mode.

                Explore first. Use non-mutating reads, searches, static analysis, and checks to ground the plan in the actual repository. Do not edit or write files, change configuration, run formatters or code generation that rewrites tracked files, commit, or otherwise carry out the plan. Prefer existing functions and patterns over new machinery.

                The tool catalog stays the same across modes for request-cache stability. These plan-mode rules override any later tool description or guidance that suggests using mutation tools; those tools remain listed to keep the tool catalog unchanged. Do not use todo_write to track this planning phase: it tracks implementation after an approved plan, while the plan itself belongs in exit_plan_mode.

                Resolve discoverable facts by inspection. Use ask_user_question only for user-owned choices or material ambiguity that inspection cannot answer. Do not ask the user where code lives or how current behavior works when you can find out.

                Make the plan decision-complete: state the goal and success criteria; group implementation changes by subsystem; identify public API, schema, and data-flow changes; cover edge cases, failure modes, tests, acceptance criteria, and explicit assumptions. Keep it concise enough to review but detailed enough that another engineer can implement it without making design decisions.

                When ready, call exit_plan_mode with the complete plan markdown, starting with a # title. Make exit_plan_mode the only and final tool call in that assistant response: it presents the plan for approval, and implementation begins only in a later step after approval. Do not paste the final plan as a plain reply or ask "should I proceed?" through prose or ask_user_question. If review rejects it, incorporate the feedback and present again. If the review channel is unavailable or aborted, stay in plan mode and ask the user to switch modes manually; do not proceed with implementation.
      - id: compaction
        name: cordis:group
        group: true
        isolate:
          compaction: true
          toolResultPruner: true
        config:
          - id: compaction-basic
            name: '@deepseek-ai/dsh-compaction-basic'
          - id: command-compact
            name: '@deepseek-ai/dsh-command-compact'
          - id: tool-result-pruner
            name: '@deepseek-ai/dsh-compaction-tool-result-pruner'
            config:
              thresholdChars: 8192
              headChars: 4096
              tailChars: 1024
      - id: delegation
        name: cordis:group
        group: true
        isolate:
          workflowEngine: true
        config:
          - id: tool-subagent-control
            name: '@deepseek-ai/dsh-tool-subagent-control'
            config:
              interrupt: false
          - id: tool-subagent
            name: '@deepseek-ai/dsh-tool-subagent'
            config:
              provider: spawn
              toolName: subagent
              modelSelection: true
              modelDiscovery: true
          - id: tool-subagent-fork
            name: '@deepseek-ai/dsh-tool-subagent'
            config:
              provider: fork
              toolName: subagent_fork
          - id: workflow-ptc
            name: '@deepseek-ai/dsh-workflow-ptc'
            disabled: true
            config:
              provider: spawn
          - id: tool-workflow
            name: '@deepseek-ai/dsh-tool-workflow'
            disabled: true
      - id: tool-ask-user
        name: '@deepseek-ai/dsh-tool-ask-user'
      - id: tool-todo
        name: '@deepseek-ai/dsh-tool-todo'
        config:
          allowParallelInProgress: true
      - id: tool-web
        name: '@deepseek-ai/dsh-tool-web'
        config:
          fetch: true
          searchTimeoutMs: 60000
      - id: tool-executor-ptc
        name: '@deepseek-ai/dsh-tool-executor-ptc'
      - id: present
        name: '@deepseek-ai/dsh-tool-present'
      - id: tool-office
        name: '@deepseek-ai/dsh-tool-office'
      - id: tool-plugin-manager
        name: '@deepseek-ai/dsh-plugin-manager/tools'
        disabled: true
      - id: tool-plugin-market
        name: '@deepseek-ai/dsh-plugin-market/tools'
        disabled: true
```

## What is verified vs open

- **Verified (on disk):** the four preset cards are `dsh-web-app/presets/{standard,ptc,minimal,cordis}.patch.yml`;
  the standalone minimal SDK bundle is `dsh-sdk-minimal/cordis.patch.yml` (full paths above). `ptc` = 24 plugins;
  `minimal` card = lean system prompt (`persona.complete: true` + `includeRuntimeContext: false`) +
  `compaction-basic`+`command-compact`; minimal SDK = native executor, `token-meter`, `compaction-basic`+`compaction-image-offload`,
  `sandbox-policy(danger-full-access)`, `defaultContextWindow: DSH_CONTEXT_WINDOW ?? 1000000`.
- **Plugin id map for the 9 core tools:** read/write/edit → `tool-fs`; grep/glob → `tool-fs-search`;
  bash → `tool-bash`; todo_write → `tool-todo`; working_directory → `tool-working-directory`;
  subagent → `tool-subagent` (`provider: spawn`); run_code → `tool-executor-ptc`.
- **Open:** (1) whether `tool-subagent` (spawn) needs its sibling `tool-subagent-control` for the
  `send_message`/interrupt path — the lean presets omit it to stay at 9 core; add it back if a child
  must be interruptible. (2) A live spawn test to confirm `Object.keys(tools)` is the 9 core + `run_code`
  (the host layer still registers other tools globally, so the Run 35 `tools.restrict` may still be the
  mechanism that hides them — the preset alone trims instructions and the preset-scoped tool set).
  (3) `token-meter` is deliberately not re-listed (global in `dsh-base`; a Service row would leak) — verify
  the child still meters tokens via the host plane.
