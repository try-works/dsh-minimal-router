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
Paper Desktop MCP server. The row must be inside an insert list; a top-level
row is treated as an override for an existing id and is silently ignored:

```yaml
- insert:
    - id: mcp-paper
      name: "@deepseek-ai/dsh-mcp-client"
      config:
        serverName: paper
        transport: stdio
        command: /Users/erik/DEV/dsh-local-router/scripts/paper-mcp-server.sh
        startupTimeoutMs: 30000
        toolCallTimeoutMs: 90000
```

All agents in the profile use the same `paper` namespace. The wrapper writes only
Paper stderr to `~/.dsh/paper-mcp-server.log`, keeping stdout clean for JSON-RPC.
The profile package must also declare `@deepseek-ai/dsh-mcp-client`; without that
direct dependency the patch entry is not resolved on some installs.

Paper advertises **tools, not resources**, so `list_mcp_resources` will fail even
when the bridge is healthy. The correct health check is the tool
`mcp__paper__get_basic_info` (or any `mcp__paper__*` tool). The stdio helper is
only a bootstrap/diagnostic tool, never the workflow bridge.

## Apply and verify

1. Paper Desktop must be running; `/Users/erik/.paper/bin/paper mcp` must answer
   `tools/list`.
2. Reload/restart DSH after changing the profile; MCP entries are loaded at
   startup.
3. Verify `mcp__paper__get_basic_info` in the agent tool list. Do not use
   `list_mcp_resources` as the Paper health check; Paper has no resources.
4. If the tools are missing, stop P0: check the profile YAML, the Paper binary,
   and the DSH MCP logs; do not fall back to ad-hoc scripts for run work.
