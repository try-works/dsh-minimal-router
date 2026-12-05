# Subagent context budget — the 12k rule, how to shrink a result, and the measurement first

Decided 2026-11-29 by Owner. Status: **specified, not implemented**. The measurement
is a future run (T-029) because oMLX is busy; nothing here is measured yet.

## The budget

- **12,000 tokens inline per tool result.** Anything larger is reduced before it is
  appended to the message.
- The budget is a **ceiling, not a target**: a 900-token grep stays 900 tokens.
- It applies **when a result is appended**, never retroactively (see "Why timing
  matters").

## The rule for what to keep

Two questions per result — re-derivable, structure-bearing:

| | structure-bearing (scan to find) | one-fact (read one value) |
| --- | --- | --- |
| **re-derivable** | head N + every match line, rest to a spill path | the facts (exit code, counts), body dropped |
| **not re-derivable** | never reduce; dedupe re-reads | never reduce |

One line: **reduce only what the agent can cheaply get again; keep what it cannot.**

## How to reduce — techniques in order of information preserved

1. **Pointer instead of body.** Keep a 3-line digest plus `full output saved to
   <spill path>`. The agent re-reads the file only when it needs to. Best for large
   re-derivable results (grep, listings, full test logs).
2. **Head + match extraction.** Keep the first N lines *and every line matching the
   failure pattern* (`error|fail|✖|Traceback`), drop the middle. For build and test
   output this beats truncation because the informative line is usually mid-log,
   which is exactly what a tail-only rule throws away.
3. **Structural summary.** Counts instead of lists: `17 matches in 4 files:
   src/a.ts (9), src/b.ts (3), …`, with the full list in the spill. Keeps the shape
   the agent reasons about, discards the enumeration.
4. **Tail** (what the harness does today). Keep the last N lines. Correct for
   streaming output where the end is the state; wrong for logs.
5. **Dedup by content hash.** A file read or command whose bytes are unchanged since
   an earlier turn collapses to `unchanged since turn 12` or a diff. This is the only
   technique that reduces *without* losing anything, so it should run first.
6. **Token compression** (last resort). Hurts extraction, and any rewrite of earlier
   messages invalidates the KV prefix.

## Where it belongs — corrected 2026-11-29

In a **cordis plugin**, which runs inside the harness process. The harness ships
proof that the surface exists: `@deepseek-ai/dsh-compaction-tool-result-pruner`
(0.2.2-rc.5) registers on the **`tool/result`** hook and rewrites a result before the
model sees it, keeping the original in the session log for replay.

An earlier version of this document said the cap belongs "in the harness, not the
plugin" because a plugin cannot edit harness code. That was wrong in the part that
mattered: we do not need to edit the harness — we register on `tool/result` like the
shipped pruner does.

## Decided 2026-11-29 (Owner)

- **Numbers:** `thresholdChars: 20000`, `headChars: 10000`, `tailChars: 4000`
  (~5k tokens threshold, 2.5k head, 1k tail at ~4 chars/token).
- **Scope: subagents only.** The main session keeps full tool output. The shipped
  pruner is mounted globally, so subagent-only is implemented by our plugin, which
  already distinguishes the two: `isSubagent(agent)` reads
  `agent.session.header.origin === "subagent"` (`packages/plugin/lib/route-application.js:262`).
- **Approach: option 2** — our plugin hooks `tool/result` and implements the matrix
  (error-line extraction, structural summary, spill pointer, dedupe by hash) rather
  than only head + marker + tail.
- The shipped pruner stays available as the floor for a later comparison arm; it is
  not the implementation.

## Why timing matters (the 98k re-prefill)

Reducing a result *when it is appended* is free: the message never existed in its
large form. Reducing it *retroactively* rewrites earlier tokens, which invalidates
the stored KV prefix and forces a full re-prefill — the exact pattern observed on
2026-11-29 (`649a83dd: re-prefills 98421 of 131606 tokens (reused 33185)`). So:

- append-time reduction: cheap, keeps prefix reuse;
- retroactive trimming: a deliberate compaction event, paid for once, and it should
  be recorded as such.

## The Context page and where the settings live (decided 2026-11-29, Owner)

The pruning settings are **user-configurable in the Router UI**, exposed on a new
**Context** page, and the numbers above (20000/10000/4000 chars) are its defaults.

**They belong in the policy, not in plugin config** — the same rule Run 23 settles for
the main model: the policy is the only runtime-writable object, it has rev-checked
patches and field errors, and what the user reads must be what is applied. The policy
grows a `contextBudget` field with `thresholdChars: 20000`, `headChars: 10000`,
`tailChars: 4000` and `scope: "subagents"`. The plugin's `tool/result` handler reads it
per turn, so a change takes effect without a restart rather than being copied at boot.

### What the page shows

1. **The three numbers as editable fields**, defaults pre-filled, each with its unit
   (characters) and a plain-language line of what it does — including the honest note
   that a tail cut can discard the informative middle of a build log.
2. **The scope**, fixed to subagents and stated as such: the main session is never
   trimmed. This is the part users will worry about, so it is written down, not implied.
3. **The effect, measured**: recent subagent sessions with prompt tokens, the number of
   results trimmed and the bytes saved, read from the same ledger the Activity tab uses.
   Without it the page is settings with no feedback.
4. **Reset to defaults**.

### Page placement

A sixth Router tab, `Context`, next to Overview/Models/Routing/Activity/Engine: it is
evidence about what the router does to subagent context, the same reason the other four
exist. Consequence to record: `docs/DSH-UI.md` and the "UI entry points" section of
`AGENTS.md` currently say five tabs and must be updated when it ships.

## The measurement (T-029 — start here, before any cap ships)

Three arms, same task, on an idle oMLX:

- **A** today, no reduction;
- **B** reduction with the 12k budget and the order above;
- **C** `fork` instead of `subagent`.

Record per arm: prompt tokens per turn (oMLX log `Chat completion … prompt: N`),
reused vs re-prefilled (`prefix cache: … re-prefills X of Y`), tail growth per
session, wall time, and **whether the run's gates still pass** (both tsc, the suite,
the build). Decision rule: B ships if it keeps the gates passing at a materially
smaller tail; a class of result that correlates with failed gates gets a larger
share. No cap ships on intuition.

Instrumentation needed first: tokens added per tool result, by tool name, appended to
a JSONL audit file. That is the first slice of T-029.

## What is already decided and free

- Briefs by reference (point at `runs/<slug>/run.json` and files) instead of restating
  acceptance: applied as the default for every delegation from now on.
- `fork` only when the child must see the conversation; `subagent` otherwise: also
  applied now.

## Evidence this is worth doing

Four subagents spawned together on 2026-11-29 carried prompts of 102,869 / 109,596 /
123,732 / 131,606 tokens, of which exactly 33,185 was shared. The shared head is the
system prompt and tool schema; the remaining 70–98k per session is accumulated tool
output. Reduction targets that tail, not the head.
