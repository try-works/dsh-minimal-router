# R-37-01 — Create the lean PTC preset in DSH

Status: mechanism verified. A preset is a **cordis plugin entry**, not a data file.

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

So a preset is created by adding a `dsh-agent-preset` entry to a cordis composition. The
registry's `register(definition)` mounts the `plugins` list in an isolated realm
(`dsh-agent-preset-registry/lib/index.js:486`, `mountPreset`). "Only the profile
configuration editor persists definitions" (registry:62) — the definitions live in the
profile's cordis config, not a data store.

The built-in presets are exactly this shape, shipped by the `dsh-base` bundle:
- **standard** — code/files/docs; retrieval, edit, terminal tools.
- **ptc** — standard + batch tool calls (PTC mode).
- **minimal** — terminal + image-read + context compression.
- **cordis** — creator mode.
The preset UI groups them as built-in vs **custom** (`dsh-client-ui-agent-preset`: `builtInGroup`/`customGroup`, "set as default for new tasks", "let the agent help me create a preset mode").

## The lean worker preset (to add)

Add to the profile's `cordis.patch.yml` (the user-editable overlay):

```yaml
- id: lean-worker
  name: "@deepseek-ai/dsh-agent-preset"
  config:
    id: lean-worker
    name: Lean worker (PTC)
    description: Lean PTC worker for subagents: run_code + the 9 core tools, lean instructions.
    order: 10
    plugins:
      - name: "@deepseek-ai/dsh-tool-executor-ptc"      # run_code envelope
      # mirrored from the built-in ptc preset's tool list (9 core tools):
      # read/write (dsh-tool-fs), edit (dsh-tool-str-replace-editor), bash (dsh-tool-bash),
      # grep/glob (dsh-tool-fs-search), todo_write (dsh-tool-todo),
      # working_directory (dsh-tool-working-directory), subagent (dsh-tool-subagent)
      - name: "<lean instructions plugin>"
```

## What is verified vs open

- Verified: the preset IS a cordis `dsh-agent-preset` entry; `{id,name,description,order,plugins}`;
  registered via `agentPresets.register`; persisted by the profile config editor; custom presets
  are first-class in the UI.
- Open: the exact `plugins` array of the built-in `ptc` preset lives in the `dsh-base` bundle
  (not readable from this extraction, which keeps only `lib/`). Copy its tool-plugin list to keep
  the lean preset consistent, then trim it.
