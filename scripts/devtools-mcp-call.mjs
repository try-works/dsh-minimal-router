// Call one Effect UI DevTools MCP tool from the shell.
//   node scripts/devtools-mcp-call.mjs <tool> [json-args]
const url = process.env.EFFECT_UI_DEVTOOLS_URL ?? "http://127.0.0.1:4774/mcp"
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const tool = process.argv[2]
const args = process.argv[3] === undefined ? {} : JSON.parse(process.argv[3])

const parse = async (response) => {
  const type = response.headers.get("content-type") ?? ""
  if (type.includes("text/event-stream")) {
    const text = await response.text()
    const line = text.split("\n").find((l) => l.startsWith("data:"))
    return line === undefined ? { raw: text.slice(0, 200) } : JSON.parse(line.slice(5).trim())
  }
  return response.json()
}

const init = await fetch(url, {
  method: "POST",
  headers,
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "dsh-verify", version: "1" } } })
})
const session = init.headers.get("mcp-session-id")
await init.text()
const withSession = session === null ? headers : { ...headers, "mcp-session-id": session }
await fetch(url, { method: "POST", headers: withSession, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) })
const response = await fetch(url, {
  method: "POST",
  headers: withSession,
  body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: args } })
})
const body = await parse(response)
const content = body?.result?.content?.[0]?.text
console.log(content === undefined ? JSON.stringify(body).slice(0, 2000) : content.slice(0, 4000))
