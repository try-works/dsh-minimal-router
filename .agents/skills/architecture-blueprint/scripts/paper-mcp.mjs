#!/usr/bin/env node
// Paper Desktop MCP helper for the architecture-blueprint skill.
//
// Usage:
//   node paper-mcp.mjs tools
//   node paper-mcp.mjs call <tool> '<json args>' [image-out]
//   node paper-mcp.mjs call <tool> @/path/args.json [image-out]
//
// The Paper CLI relays MCP over stdio to Paper Desktop. Images in a tool result
// are written to image-out (or /tmp/paper-shot.jpg); text is printed.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const bin = process.env.PAPER_BIN || path.join(process.env.HOME || '', '.paper', 'bin', 'paper')
const command = process.argv[2] || 'tools'
const toolName = process.argv[3]
const rawArgs = process.argv[4] || '{}'
const imagePath = process.argv[5] || '/tmp/paper-shot.jpg'

if (command !== 'tools' && command !== 'call') {
  console.error('usage: paper-mcp.mjs tools | call <tool> <json|@file> [image-out]')
  process.exit(2)
}
if (command === 'call' && !toolName) {
  console.error('usage: paper-mcp.mjs call <tool> <json|@file> [image-out]')
  process.exit(2)
}

let args
try {
  args = rawArgs.startsWith('@') ? JSON.parse(fs.readFileSync(rawArgs.slice(1), 'utf8')) : JSON.parse(rawArgs)
} catch (error) {
  console.error('invalid JSON arguments: ' + error.message)
  process.exit(2)
}

const child = spawn(bin, ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] })
const pending = new Map()
let nextId = 1

readline.createInterface({ input: child.stdout }).on('line', (line) => {
  if (!line.trim()) return
  try {
    const message = JSON.parse(line)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
  } catch {
    // Ignore non-JSON log lines from the relay.
  }
})

function send(method, params) {
  const id = nextId++
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  return new Promise((resolve, reject) => {
    pending.set(id, resolve)
    setTimeout(() => {
      if (pending.delete(id)) reject(new Error('timed out waiting for Paper MCP response'))
    }, 60000)
  })
}

function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
}

function printContent(content) {
  let imageIndex = 0
  for (const item of Array.isArray(content) ? content : []) {
    if (item.type === 'text') {
      console.log(item.text)
    } else if (item.type === 'image' && item.data) {
      const target = imageIndex === 0 ? imagePath : imagePath.replace(/(\.[a-z0-9]+)?$/i, '-' + imageIndex + '$1')
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, Buffer.from(item.data, 'base64'))
      console.log('[image written to ' + target + ']')
      imageIndex++
    }
  }
  if (imageIndex === 0 && !(Array.isArray(content) && content.some((item) => item.type === 'text'))) {
    console.log(JSON.stringify(content, null, 2))
  }
}

try {
  await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'architecture-blueprint', version: '1.0.0' } })
  notify('notifications/initialized', {})

  if (command === 'tools') {
    const result = await send('tools/list', {})
    for (const tool of result.result.tools) console.log(tool.name + ' — ' + (tool.description || '').split('\n')[0])
    process.exit(0)
  }

  const result = await send('tools/call', { name: toolName, arguments: args })
  if (result.error) {
    console.error(JSON.stringify(result.error, null, 2))
    process.exit(1)
  }
  printContent(result.result?.content ?? result.result)
  process.exit(0)
} catch (error) {
  console.error(error.message)
  process.exit(1)
} finally {
  child.kill()
}
