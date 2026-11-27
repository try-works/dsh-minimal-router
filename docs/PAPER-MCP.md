# Paper MCP bridge

Status: **P0 runbook**. Paper is the workflow record; a run without Paper MCP is
not reviewable.

## Why subagents could not reach Paper

DSH had **no Paper MCP server configured**. The root session used
`.agents/skills/architecture-blueprint/scripts/paper-mcp.mjs` as a manual stdio
helper. That helper is not an MCP registration, so neither the root nor its
children had `mcp__paper__*` tools. A child could not inherit the root's
`/tmp` scripts or Paper session.

## Profile entry

The desktop profile (`~/.dsh/profiles/desktop/cordis.patch.yml`) registers the
Paper Desktop MCP server:

```yaml
- id: mcp-paper
  name: "@deepseek-ai/dsh-mcp-client"
  config:
    serverName: paper
    transport: stdio
    command: /Users/erik/.paper/bin/paper
    args:
      - mcp
    startupTimeoutMs: 30000
    toolCallTimeoutMs: 90000
```

All agents in the profile use the same `paper` namespace. The stdio helper is
only a bootstrap/diagnostic tool, never the workflow bridge.

## Apply and verify

1. Paper Desktop must be running; `/Users/erik/.paper/bin/paper mcp` must answer
   `tools/list`.
2. Reload/restart DSH after changing the profile; MCP entries are loaded at
   startup.
3. Verify `mcp__paper__get_basic_info` or `mcp__paper__list_resources`.
4. If the tools are missing, stop P0: check the profile YAML, the Paper binary,
   and the DSH MCP logs; do not fall back to ad-hoc scripts for run work.
