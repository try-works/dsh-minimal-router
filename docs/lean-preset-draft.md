# R-37-01 — Lean PTC preset (draft for DSH-side authoring)

Status: DRAFT. The router cannot author presets; this is the shape Erik applies in DSH's
agentPresets registry. Verified facts are from .dsh35-src; the plugin-id list is from the
package inventory and must be confirmed against DSH's actual preset editor before use.

## What is already done (router-side, shipped)
- The 9-core `tools.restrict({allow: [...]})` (Run 35) already cuts a child's injected
  `tools:sdk` from ~110 schemas to ~10 — the dominant spawn-context reduction.
- `list_tools` (Run 37 R-37-02) returns the full inventory as names so a lean child can
  still discover tools.

## What remains (DSH-side): a leaner preset
A preset is a `{ id, plugins }` composition on the `agentPresets` registry, mounted in an
isolated realm. The built-in `standard`/\`ptc\` bodies are DSH-app config. A lean preset =
PTC executor + the 9 core tool plugins + lean instructions.

Draft definition (IDs to confirm in DSH's preset editor):
```yaml
- id: lean-worker
  name: Lean worker (PTC)
  plugins:
    - id: ptc
      name: "@deepseek-ai/dsh-tool-executor-ptc"   # run_code envelope
    # 9 core tools (package names from the inventory):
    - name: "@deepseek-ai/dsh-tool-fs"               # read, write
    - name: "@deepseek-ai/dsh-tool-str-replace-editor"  # edit
    - name: "@deepseek-ai/dsh-tool-bash"             # bash
    - name: "@deepseek-ai/dsh-tool-fs-search"        # grep, glob
    - name: "@deepseek-ai/dsh-tool-todo"             # todo_write
    - name: "@deepseek-ai/dsh-tool-working-directory" # working_directory
    - name: "@deepseek-ai/dsh-tool-subagent"         # subagent
    # lean instructions/persona (the part that shrinks the system prompt vs standard)
    - name: "<lean-instructions-plugin>"
```

Selection for Workers/Assistants: the subagent tool's `agentPreset` / `allowedAgentPresets`
config (or the session `agentPreset` projection) points at `lean-worker`.

## Open items (need Erik)
1. Confirm the exact plugin ids above against DSH's preset editor (the app's preset
   definitions are not readable from the plugin checkout).
2. Decide whether the 9-core `restrict` and the lean preset should coexist (restrict is the
   router-side mask; the preset is the DSH-side seed). They overlap on tools; the preset also
   shrinks instructions, which restrict cannot.
