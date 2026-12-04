---
name: architecture-blueprint
description: Build and maintain the dsh-local-router architecture blueprint in Paper, not in Markdown. Use when asked to document, review, update, or explain the architecture of this local DSH plugin/app and its exact stack (DSH cordis, Effect 4.1.6, @effect/ui snapshot, @ui-sdk/web, @alchemy.run/domain, oMLX). Updates the large-format boards on the Paper Architecture page and verifies each with a screenshot.
whenToUse: Use for architecture questions, blueprint updates, new diagrams, architecture reviews, or when code changes invalidate the current blueprint. Do not use for UI screen design (that is the DSH app page) or for generating architecture Markdown.
---

# Architecture blueprint — dsh-local-router

The architecture blueprint for this repository is the **Paper page
"Architecture — DSH plugin/app"**, not a Markdown document in the repo.

- File: `01M886MM65ERCVH3JBN3RP81N8`
- Page: `p-3-0` — https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-3-0
- Read the current boards with Paper tools before changing anything.

The repo may contain prose and links, but **do not create architecture blueprint
Markdown**. Add no `ARCHITECTURE-*.md`, no diagram source docs, and no generated
blueprint files. If a doc needs to mention the architecture, link this Paper page.

## What this app is

dsh-local-router is a DSH plugin that routes agent and subagent requests between
the local oMLX pool and remote models, and explains every decision. The Overview
is a Story UX sentence; every other page is evidence. The policy is the only
writable state, the sentence is derived from it, and every routing decision
writes one joined ledger row.

The architecture must show this truthfully. The packages are currently empty
(pre-implementation): show them as the planned boundaries, not as shipped code.

## Exact stack

| Piece | Version / pin | Role |
|---|---|---|
| DSH host | cordis, React 18 client | agent loop, pre-step, tools, slots, settings |
| Effect | `effect@4.1.6` | runtime for domain, plugin and UI |
| Effect UI | snapshot `fb618d4` (`@effect/ui`, `@effect/ui-kit`, `@effect/ui-devtools`) | Components, BrowserHost, page |
| UI SDK | `@ui-sdk/web@0.1.0-beta.17` + `@ui-sdk/core` | headless web components for chips/editors |
| Alchemy Domain | `@alchemy.run/domain@2.0.0-beta.87` | Policy aggregate, commands/events, projections, story tests |
| Alchemy | `alchemy@2.0.0-beta.87` npm peer | local dev / later deployment; optional v1 |
| oMLX | 0.8.3 admin API | activity, stats, usage, device-info, global-settings, models |

The workspace packages are `packages/plugin`, `packages/ui`,
`packages/domain`, and optional `packages/deploy`. Dependencies are vendored in
`vendor/` with SHA-256 pins in `vendor/VENDOR.json`; do not show floating
versions.

## Paper boards (current)

| Board | Size | Must show |
|---|---|---|
| A1 · System context | 2400×1500 | DSH host/client, router plugin host/client, policy domain, oMLX, remote providers, ledger, profiles |
| A2 · Request lifecycle | 2400×1400 | agent step → pre-step → four gates → model backend → ledger; decision record and fallback |
| A3 · Policy & data flow | 2400×1500 | inputs, Policy aggregate commands/events/projections, derived outputs, write/read/evidence paths |
| A4 · Packages & dependencies | 2200×1300 | DSH runtime → plugin/ui/domain → vendored stack → external facts; optional deploy |
| A5 · Effect primitives in use | 2400×1500 | exact Effect runtime, concurrency, schema, observability and test primitives, with package and milestone |
| A6 · Effect UI & UI SDK map | 2600×1200 | exact Effect UI primitives and UI SDK components, plus the controls/kit deliberately not used |
| A7 · Alchemy Domain primitives in use | 2400×1150 | exact Domain exports used for the Policy aggregate, story tests and ledger projection; the unused primitives |

These are **large-format** boards. Do not shrink them to fit a screen. If a
change needs more room, create a new large board (for example A8 at 2400×1500)
rather than compressing an existing one. Keep boards in one row on the page with
at least 80px between them.

A5–A7 are the **library maps**. They answer "which primitives, APIs and
components are we actually using?", not "what does the library offer?" Every row
needs a package location (domain/ui/plugin), a use in this app, and a milestone
status (M0/M1/M2) or a deliberate "not in v1". Keep a "deliberately not in v1"
section; the boundary is part of the architecture. When a dependency, import or
component choice changes, update these maps in the same pass as the dependency
change. Do not create a Markdown copy of the maps.

## Visual contract

- White ground, black/gray ink, hairlines. No colour accents unless a new
  dimension truly needs one.
- SVG for the large diagrams: crisp text, arrows and legends. One SVG per board.
- No eyebrow labels (small all-caps kickers). Use normal sentence-case labels.
- Arrows must land on a box edge and have a readable label. Solid = in-process
  dependency or call; dashed = external process/file or optional.
- Diagram boards (A1–A4) have a legend and a short source note where it helps;
  library maps (A5–A7) use a status column and a "not in v1" section instead.
- Exact names and versions; never invent a module, endpoint, field or pin.
- The blueprint is honest about state: planned packages stay labelled planned.

## Workflow

1. **Read the repo.** `AGENTS.md`, `docs/ARCHITECTURE.md` (prose context only),
   `docs/DSH-UI.md`, `vendor/VENDOR.json`, `package.json`, and the code that
   exists. Check the current blueprint against these.
2. **Inspect Paper.** Get basic info, list artboards, read board screenshots.
   Never edit the standalone page (`p-1-0`) or the UI page (`p-2-0`).
3. **Plan the delta.** Decide whether to update an existing board or add a new
   one. State what changed and why before writing.
4. **Edit on page `p-3-0`.** Use `write_html` with an SVG string for a new board
   or a replaced board; use `update_styles` for size/position tweaks. Write one
   board at a time; do not batch unrelated boards.
5. **Review every board.** Take a screenshot, check spacing, clipping, arrow
   landings, label legibility, legend, exact versions and that nothing overlaps.
   Fix targeted issues; do not restart unless unavoidable.
6. **Finish.** Call `finish_working_on_nodes` for the boards you changed.
   Resolve any Paper comments you addressed.
7. **Update links only.** If the page/board set changed, update the Paper link in
   `README.md`, `docs/ARCHITECTURE.md` or `AGENTS.md`. Do not add architecture
   prose or diagrams to Markdown.

## Paper tooling

Use the bundled CLI (it speaks MCP to Paper Desktop):

    node .agents/skills/architecture-blueprint/scripts/paper-mcp.mjs call get_basic_info '{"fileId":"01M886MM65ERCVH3JBN3RP81N8"}'
    node ... call get_screenshot '{"fileId":"...","nodeId":"4Z8-0"}' /tmp/a1.jpg
    node ... call write_html @/tmp/params.json /tmp/a1.jpg

The second argument is JSON, or `@path` to a JSON file (safer for large SVG).
The last argument optionally saves returned images. Add `--list-tools` to inspect
available Paper tools.

Useful tools: `get_basic_info`, `get_children`, `get_screenshot`,
`create_artboard`, `write_html`, `update_styles`, `find_nodes`,
`delete_nodes`, `finish_working_on_nodes`, `get_comment_thread`,
`set_comment_thread_status`.

## What belongs in the blueprint

- Architecture boundaries and real dependencies, not a generic C4 template.
- DSH host vs plugin host vs browser client vs domain responsibilities.
- The four-gate decision order: residency → headroom → floor → fallback (the scope gate was removed in run 36; local|remote is only the target of a decision, never a gate).
- The write path (commands → events → projections), read path (projection → API →
  UI/agent) and evidence path (decision → ledger → Activity).
- Exact external facts: oMLX admin API, remote providers, ledger path, profiles.
- The planned package layout and the vendored stack with pins.

Do not add: theoretical patterns the codebase does not use, invented modules or
APIs, marketing copy, screenshots embedded as pixels instead of diagrams, or a
second copy of the blueprint in Markdown.

## Acceptance

- The blueprint matches the repo and the exact pinned stack.
- Every board is large enough, legible, unclipped, and arrow labels land.
- A1–A7 are updated (or a new board is added) with no damage to p-1-0/p-2-0.
- The library maps match the actual imports/components; unused primitives are
  explicitly marked, not omitted silently.
- Screenshot review passed for each changed board.
- No architecture blueprint Markdown was created; only links were updated.
