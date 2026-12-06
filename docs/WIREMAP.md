# Wiremap — the plugin's architecture, in the repo

The architecture model lives here, written from the code and checked by CI, so it cannot drift
silently. Paper p-3-0 stays the **canonical blueprint** (Owner-owned); this model is the
machine-checkable mirror of its A rows.

**The mirror is not yet enforced.** The mapping file that would compare model nodes with Paper
row ids (`wiremap/paper-map.json` + its check) is planned in R-38-04 and does not exist, so today
the two can diverge quietly; `wiremap check` validates the model against the code only.

| File | What it is |
|---|---|
| `wiremap/model.txt` | services, stores and the edges between them, plus architecture rules |
| `wiremap/evidence.txt` | for every node and edge, the file and code snippet that justifies it |
| `wiremap/conventions.md` | when the model makes a judgement call (see below) |

## Commands

    wiremap check          # fails when a snippet is gone, an edge has no evidence, or a rule breaks
    wiremap fmt            # canonical form after an edit
    wiremap view           # the interactive map
    wiremap report --base <dir>   # what a change does to the architecture (Markdown)

The suite runs `wiremap check` through `scripts/wiremap.test.mjs`; it skips on a machine where
the binary is not installed (and says so) rather than passing silently.

## What the gate does and does not prove

`wiremap check` is a **drift** gate: every node and edge in the model must still have its
code snippet, and the declared rules must hold. It is **not** a completeness gate - a new
component or edge that was never added to the model leaves the gate green. Run 37 added the
agent-presets call, the 2-minute probe cycle, per-request speed measurement and the
role-scoped provider routes while the check stayed green, which is exactly that blind spot.

Completeness is a review duty, not a machine one: a change that adds a component, a call
across a boundary, or a new store updates `model.txt` and `evidence.txt` in the same commit.

## Current wiring (Run 37)

| Concern | Where it lives |
|---|---|
| engine transport, probes (2-min cycle), per-request speed measurement | `packages/plugin/lib/engine-adapter.js` - inside `dsh-router-host` |
| role-scoped provider routes `engine-l1/l2/l3/advisor` and the role `contextWindow` | the same adapter's `resolveModel`; the value drives `request/context` and compaction |
| role lean presets (`lean-worker`, `lean-assistant`) | selected on `agent/created` through `agent-presets` |
| speed evidence | fresh per-request observations + probe; the engine's lifetime average is never used |

## Rules we keep

- Only `dsh-router-host` calls the engine or a provider, and only it writes the ledger and the
  settings document. The client UI never reaches past the host.
- A new deployable component or a new store is a change to `model.txt` **and** `evidence.txt`
  in the same commit; there is no "add the diagram later".
- Local versus remote is **not** a node kind: both are providers behind the host. The model
  describes components, not routing policy.

## Keeping it in step with Paper

p-3-0 is the blueprint humans read; `wiremap/model.txt` is what the tools check. A node that
exists in one and not the other is drift, and R-38-04 makes that drift fail:

| File | What it holds |
|---|---|
| `wiremap/paper-map.json` | every model node → the p-3-0 board(s) that document it, plus the board ids and names |
| `wiremap/paper-snapshot.json` | the real page as read through the Paper MCP: page id, board ids and names, fetch time |

`scripts/wiremap.test.mjs` fails when a model node has no mapping, when the map names a node
that is not in `model.txt`, when a mapped board is not declared in the map, or when a declared
board is missing from the snapshot (the page changed under the map).

**Refreshing after an architecture change:** read p-3-0 through the Paper MCP, update the board
list in `wiremap/paper-snapshot.json` (ids, names, `fetchedAt`) and the node mappings in
`wiremap/paper-map.json`. Never edit the snapshot to silence a mismatch — the mismatch is the
signal. The gate proves **drift, not completeness**: it cannot know a board is missing a node
that should be on it; that judgement stays with the reviewer.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/ghostdogpr/wiremap/main/install.sh | sh
```

Installs `wiremap` into `~/.local/bin` (v0.1.0). Upstream: https://github.com/ghostdogpr/wiremap
