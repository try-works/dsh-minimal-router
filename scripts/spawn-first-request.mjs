#!/usr/bin/env node
// Spawn bound check: what does the child's FIRST request cost?
//
// The proxy (evidence/llm-proxy.mjs pattern) records one JSON line per model request
// with promptTokens and messageCount. A spawned child's first request is the first
// 3-message request that follows any request with 5+ messages (the parent working).
// This module keeps that rule in one place so it can be tested and reused.
import { readFileSync } from "node:fs"

export const DEFAULT_MAX_FIRST_REQUEST_TOKENS = 12000

/**
 * Find the child's first request in a proxy log.
 * @param {Array<{i?:number, promptTokens:number|null, messageCount:number}>} requests
 * @returns {{index:number, promptTokens:number, messageCount:number}|null}
 */
export function findChildFirstRequest(requests) {
  if (!Array.isArray(requests)) return null
  let parentWorked = false
  for (let i = 0; i < requests.length; i += 1) {
    const row = requests[i]
    if (!row || typeof row.messageCount !== "number") continue
    if (row.messageCount >= 5) parentWorked = true
    if (parentWorked && row.messageCount === 3 && typeof row.promptTokens === "number") {
      return { index: i, promptTokens: row.promptTokens, messageCount: row.messageCount }
    }
  }
  return null
}

/**
 * @param {ReturnType<typeof findChildFirstRequest>} child
 * @param {number} max
 */
export function judgeSpawn(child, max = DEFAULT_MAX_FIRST_REQUEST_TOKENS) {
  if (child === null) return { ok: false, reason: "no child first request found in the log" }
  const ok = child.promptTokens <= max
  return { ok, reason: ok
    ? "child first request " + child.promptTokens + " <= " + max + " tokens"
    : "child first request " + child.promptTokens + " > " + max + " tokens - the spawn prompt grew (system prompt or tool catalogue?)" }
}

if (import.meta.url === "file://" + process.argv[1]) {
  const file = process.argv[2]
  const max = Number(process.argv[3] || DEFAULT_MAX_FIRST_REQUEST_TOKENS)
  if (!file) {
    console.error("usage: spawn-first-request.mjs <proxy-log.jsonl> [maxTokens]")
    process.exit(2)
  }
  const requests = readFileSync(file, "utf8").trim().split(String.fromCharCode(10)).filter(Boolean).map((line) => JSON.parse(line))
  const child = findChildFirstRequest(requests)
  const verdict = judgeSpawn(child, max)
  console.log(JSON.stringify({ child, max, ...verdict }, null, 2))
  process.exit(verdict.ok ? 0 : 1)
}
