#!/bin/sh
# DSH MCP stdio bridge for Paper Desktop. Keep stdout clean for JSON-RPC.
exec ~/.paper/bin/paper mcp 2>>~/.dsh/paper-mcp-server.log
