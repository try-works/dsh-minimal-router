# Architecture

> **Architecture blueprint: Paper, not Markdown.** The blueprint and diagrams
> live on the Paper page
> [Architecture — DSH plugin/app](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-3-0)
> (page `p-3-0`). This file is prose design context only; do not add blueprint
> sections, diagrams or generated architecture docs here. Use the repo skill
> `.agents/skills/architecture-blueprint` for blueprint work.

Status: pre-implementation design. Working name **dsh-local-router**.

## What it is

A DSH plugin that decides, per request, which model serves it — a role's configured model
or the next model in that role's chain — using observed local speed, memory headroom and
the user's policy. It records one joined ledger row per decision so "slow" is always
explainable, and it exposes the policy and the role settings to the user as a sentence
(Story UX) and to agents as typed commands.


## Diagrams

The architecture diagrams live on the Paper page
[Architecture — DSH plugin/app](https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-3-0):

- [System context](assets/architecture-system-context.jpg) — DSH host, router plugin
  (host + client), policy domain, and external systems.
- [Request lifecycle](assets/architecture-request-lifecycle.jpg) — agent step →
  router pre-step → four gates → model backend → ledger.
- [Policy and data flow](assets/architecture-policy-data-flow.jpg) — commands and
  events in, story/ledger projections out.
- [Packages and dependencies](assets/architecture-packages.jpg) — the four
  workspace packages and the pinned stack.
- [Effect primitives](assets/architecture-effect-primitives.jpg) — the exact
  runtime, schema, concurrency and observability primitives in use.
- [Effect UI and UI SDK](assets/architecture-effect-ui-ui-sdk.jpg) — the
  primitives and web components the page uses, and the ones deliberately not used.
- [Alchemy Domain](assets/architecture-alchemy-domain.jpg) — the aggregate,
  command/event/rejection, projection and Story exports in use.
- [Wiremap](assets/architecture-wiremap.jpg) — the checked model rendered (A9):
  services, stores and the edges between them, with the rules the gate enforces.
  Generated from `wiremap/model.txt`; the source of the picture is the gate.

## Stack

| Piece | Use | Version / status |
|---|---|---|
| DSH plugin (cordis) | Host half: routing middleware, tools, policy API, ledger; client half: UI entry | DSH 0.2.2-rc.5 plugin shape (`dsh.bundle.patch` + `dsh.client`) |
| Effect | Runtime for the domain, the plugin host and the UI | vendored `effect@4.1.6` (`vendor/effect`, MIT) |
| Effect UI | UI framework: Components as Elm-Architecture programs, `BrowserHost` rendering into a DOM element | vendored snapshot `fb618d4` of `@effect/ui` + `@effect/ui-kit` + `@effect/ui-devtools` (`vendor/effect-ui*`, MIT; public preview, from `pkg.pr.new`) |
| UISDK | Agent-friendly web components (behaviors, focus, ARIA, accessible names) for the Story chips and editors | vendored `@ui-sdk/web@0.1.0-beta.17` + `@ui-sdk/core` (`vendor/ui-sdk-*`, Apache-2.0) custom elements, bound in Effect UI via `Html.customElement` |
| Alchemy Domain | Policy as a domain: aggregate, commands, events, rejections, story tests; projections for the ledger | vendored `@alchemy.run/domain@2.0.0-beta.87` (`vendor/alchemy-domain`, Apache-2.0; peer `effect ^4.1.4`) |
| Alchemy | Local dev and (later) deployment of the console/API | `alchemy@2.0.0-beta.87` from npm (peer of the domain, not vendored); optional for v1 |
| oMLX admin API | Telemetry: activity, stats, usage, device-info, global-settings, models; `x-omlx-request-id` join key | verified on this host, oMLX 0.8.3 |

### Vendoring

The stack is vendored, not floating: `vendor/VENDOR.json` pins each upstream artifact by
SHA-256, `scripts/vendor.mjs` fetches/extracts it reproducibly, and `vendor/*` is part of
the pnpm workspace so consumers depend on it with `workspace:*`. See
[VENDORING.md](./VENDORING.md) for commands, provenance and caveats (notably: transitive
deps are still registry-resolved, and `alchemy` — the domain's required peer — is installed
from npm).

Why UISDK web components (not its React adapter): `@ui-sdk/react` requires React ≥19,
while DSH's client is React 18. Effect UI renders DOM itself and supports foreign custom
elements through `Html.customElement({ tag, properties, events })`, so `@ui-sdk/web`
is the compatible layer. Effect UI's own `@effect/ui-kit` (41 headless components) covers
the same ground, so the split is a design choice, not a technical one.

## Where the UI runs

DSH owns the shell: the router is a page inside DeepSeek Harness, not an app with its own
sidebar. The client half registers these surfaces through DSH's client slot system:

| Surface | Slot | Key / id | Role |
|---|---|---|---|
| Sidebar entry — Router | `sidebar.panellist` | `router`, order 20 | Only Router; no Engine sidebar item |
| Main page — Router | `main` | key `router` | Tabs: Overview, Models, Routing, Activity, Engine |
| Settings section — Router | `settings.section` | `router`, order 70 | Router operational defaults; no backend config |

The Router page keeps the model-and-role sentence and tabs (Overview / Models /
Routing / Activity / **Engine**). Models shows local and remote models; Engine
shows only local engine models and engine information/configuration. Engine is a
nav tab, not a sidebar entry or a separate main page. Settings are reached from the
DSH Settings dialog, not from a page tab. The full design is in
[DSH-UI.md](./DSH-UI.md); the Paper page is
https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-2-0 .

Implementation follows the tool-mode plugin's client entry
(`dsh.client.inject` settings/slots/conversation/sidebar-right, lazy-CJS client bundle,
defensive slot registration). Effect UI is host-agnostic and mounts into a DOM container
the slot renders, via `BrowserHost.mount(StoryApp, props, container)`; React 18 owns the
container; Effect UI owns the subtree.

This needs a spike (M0) before commitment:
- React 18 and Effect UI coexisting in one subtree (ref-based mount, no React children in it)
- disposal semantics on slot collapse and session switch
- host theme tokens reaching the Effect UI subtree
- bundle size / startup of Effect 4 + `@effect/ui` inside the DSH client bundle

The standalone console is deferred: the original 15-artboard design on Paper's "Model
router" page stays untouched and remains the reference for that later build. Fallback if
the spike fails: serve the console as a standalone local app (Vite build) and embed it, or
open it in the browser, keeping the whole stack intact at the cost of DSH's chrome.

## Packages

```text
packages/
  domain/    Effect + @alchemy.run/domain
             Policy aggregate, commands/events/rejections, story projection,
             ceiling function, ledger schema, oMLX client
  ui/        Effect UI application: Story UX first, then Models/Routing/Activity/Settings
             UISDK web components bound with Html.customElement
  plugin/    cordis plugin
             host: router middleware (agent/pre-step model select), tools, policy API,
                   ledger writer, oMLX polling
             client: DSH slot entry that mounts ui/
  deploy/    optional Alchemy stack (local dev resources; future cloud deployment)
```

## Policy flow

```text
oMLX telemetry ─┐
user edits ─────┼─> Policy aggregate (Effect + Domain)
agent tools ────┘        │
                         ├─ events ─> ledger projection
                         └─ story projection ─> Story UX sentences
```

- The policy and the role/context settings document are the only writable routing state;
  the UI never mutates routing state directly.
- Writes are typed commands or one settings save, all guarded by optimistic concurrency
  (If-Match).
- Models are configured per role (L1/L2/L3/Advisor): the policy holds the Controller and
  Advisor identities, and the role document holds each role's model, fallbacks, floor and
  the Assistants switch. The Assistants switch **is** DSH's `subagent.maxDepth` (on = 2,
  off = 1); the host mirrors DSH's value back as authoritative.
- The story is derived, never authored: every fragment maps to one setting, so an agent
  can rewrite the story only by changing a setting — and the rendering cannot drift.
- Decisions are evaluated in a fixed order: residency → headroom → floor → fallback. The
  floor judges a local candidate's measured speed only; a remote candidate needs no local
  evidence. Every step ends applied or not applied with a recorded reason — there is no
  deferred outcome.

## Agent surface

1. **Router tools** — typed DSH tools to read policy/state and write policy fields; the
   story re-derives automatically.
2. **Effect UI DevTools MCP** — `@effect/ui-devtools/node` serves the component message
   log over MCP (`http://127.0.0.1:4774/mcp`): `get_state`, `get_message_schema`,
   `dispatch` (off by default), `wait`. This is how an agent inspects and drives the
   Story UX exactly as a user would.
3. **Story and Scene tests** — Effect UI's `Story` (messages to `update`) and `Scene`
   (locator-driven view interaction) are the test contract for the Story UX, mirroring
   `@alchemy.run/domain`'s `Story` tests for the policy.

## Risks

- Effect UI, UISDK and Alchemy Domain are all pre-release; pin exact versions/SHAs and keep
  each behind a small adapter package.
- Two component libraries (ui-kit and UISDK web) can fight over focus and popovers; keep
  their roles disjoint and test dismissal paths.
- Effect 4 is also what DSH-adjacent tools may evolve toward, but DSH itself is cordis/React 18;
  never assume DSH can render Effect UI natively without the mount adapter.
- oMLX has no completed-per-request history endpoint; ledger rows must be written by the
  router itself, with live sampling for KV/guard facts.

## Open decisions

- Plugin name.
- D2 from the Paper spec: Routing ceiling as bands (06a) or continuous (06b) by default.
- Native mount (preferred) vs standalone console, pending M0.
- How much of the UI is rebuilt in `@effect/ui-kit` vs UISDK web components.

## Milestones

- **M0** mount spike + Story UX slice: policy model, one sentence, chips editing a command,
  Story/Scene tests.
- **M1** domain + policy API + ledger writer; agent tools.
- **M2** plugin host routing (model selection at step preparation) with real oMLX data.
- **M3** Models (local+remote), Engine (local engine config), Routing, Activity pages; Settings + verification handshake.
- **M4** Packaging shipped in Run 07 (versioned tarball, clean-profile install, docs). An Alchemy deploy path is **not designed and not executed** in this release; `deploy/` remains a placeholder for a future decision.
