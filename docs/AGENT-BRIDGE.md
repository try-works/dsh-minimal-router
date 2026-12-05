# Agent bridge — DSH teams and subagents → Paper R8

Status: **approved 2026-11-27**. Companion to docs/WORKFLOW.md and Paper page
[Run 03 — 03-agent-paper-bridge](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-8-0).

## 1. Ownership

| DSH entity | Paper home | Rule |
|---|---|---|
| Root/lead | T1 card + run R1 | One run = one card and one page |
| Subagent | R8 row | Every child gets a row; inactive ≠ success |
| Shared task | R8 row | Work packet, not a T1 card |
| Team board | R8 snapshot | Execution truth; never a second live Paper board |
| Agent output | R3/R4/R5/R8 links | Artifact stays at its canonical home |
| Run | `Run NN — NN-slug` | one page per run |

## 2. R8 row fields

- `source` = `dsh-team` or `dsh-subagent`
- `revision` and `at` (snapshot time)
- `run` = NN-slug; `task` = T-###; `teamTaskId`
- agent `name`, `parent`, role; status
- owner; started/ended
- tokens/time only if the source exposes them, otherwise “not captured”
- artifact node/path; verdict

## 3. Sync checkpoints

1. **Run start** — create R8 with no rows; ensure run page and T1 card.
2. **Before delegation** — create the shared task; write a planned row with its ID
   and write scopes.
3. **Subagent start / stage change** — read `list_agents` and
   `team_task_list`; upsert owner, status, revision.
4. **Review** — snapshot review inputs; link brief/reply/action nodes.
5. **Closeout** — every task completed/released; every child inactive; reconcile
   counts; freeze R8.

## 4. Status mapping

- `pending` → planned
- `in_progress` → working
- `completed` → done
- `blockedBy` → blocked
- subagent `running` → working
- subagent `inactive` → finished, outcome unknown

Outcome comes from the task verdict or reply artifact, never from “inactive”.

## 5. MVP sync now

The lead does this explicitly; no CLI and no plugin required.

1. Read `team_task_list` with no filters and `list_agents`.
2. Match each shared task to its owner and each child to its current task.
3. Update R8 rows via the Paper MCP tools exposed by the profile
   (`mcp__paper__*`) or the Paper UI. Keep the source/revision/at fields.
   The stdio helper (`.agents/skills/architecture-blueprint/scripts/paper-mcp.mjs`)
   is a bootstrap/diagnostic script only; it is not the workflow bridge.
   Root and subagents must verify `mcp__paper__get_basic_info` at run start.
4. At closeout, reconcile every row and freeze.

This is a **snapshot**. Do not imply live state. A stale row is honest.

## 6. Bridge plugin later

Only after three manual runs. It would:

- mount `ctx.agentTeams` plus subagent/session events;
- batch mutations and upsert by `teamTaskId + revision`;
- retry and write a receipt;
- never block a run or fail a task because Paper is unavailable.

Not in scope now: external CLI, worktrees, a second memory plane, a Paper lock.

## 7. Limitations

- Agent tools expose task fields and child name/status, not the UI’s token/time
  totals. A plugin can read the client/session projection; the MVP marks the
  fields “not captured”.
- The DSH shared task board is session-scoped. Paper R8 is the durable record.
- Paper has no write guard. A resolved comment is not a review receipt; R6 and
  Owner’s approval are.

## 8. Done check

- Every subagent and shared task has an R8 row with source and timestamp.
- No running child; no unclaimed ready task hidden.
- Counts match DSH.
- Superseded rows remain with a reason.
- R8 is frozen with the run page.
