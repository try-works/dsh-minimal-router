#!/bin/sh
# DSH MCP stdio bridge for Paper Desktop. Keep stdout clean for JSON-RPC.
exec /Users/erik/.paper/bin/paper mcp 2>>/Users/erik/.dsh/paper-mcp-server.log
