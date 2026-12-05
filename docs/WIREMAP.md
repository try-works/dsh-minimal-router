# Wiremap — the plugin's architecture, in the repo

The architecture model lives here, written from the code and checked by CI, so it cannot drift
silently. Paper p-3-0 stays the **canonical blueprint** (Owner-owned); this model is the
machine-checkable mirror of its A rows.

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

## Rules we keep

- Only `dsh-router-host` calls the engine or a provider, and only it writes the ledger and the
  settings document. The client UI never reaches past the host.
- A new deployable component or a new store is a change to `model.txt` **and** `evidence.txt`
  in the same commit; there is no "add the diagram later".
- Local versus remote is **not** a node kind: both are providers behind the host. The model
  describes components, not routing policy.

## Keeping it in step with Paper

p-3-0 is the blueprint humans read; `wiremap/model.txt` is what the tools check. A node that
exists in one and not the other is drift. R-38-04 adds `wiremap/paper-map.json` (node → p-3-0
node id) and a check that fails when a node has no Paper row, so the two cannot diverge quietly.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/ghostdogpr/wiremap/main/install.sh | sh
```

Installs `wiremap` into `~/.local/bin` (v0.1.0). Upstream: https://github.com/ghostdogpr/wiremap
