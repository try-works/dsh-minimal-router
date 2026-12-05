# Wiremap — judgement calls

The model is deliberately a component model, not a routing description. These calls keep it
useful without letting it become a second architecture document.

## Scope decisions

- **Local vs remote is not a node kind.** Both are providers behind the host; the model names
  components and boundaries, never routing policy. A model's locality belongs in the code and in
  the ledger, not in this file.
- **The client is one node.** Its in-page CustomEvent bus (`router:open-overview`,
  `router:engine-refresh`, …) is messaging between rendered components, not a service boundary, so
  it is not modelled. Only the client's network edges are.
- **The DevTools socket is not modelled.** `client/mount.ts` opens an opt-in WebSocket to
  `127.0.0.1:4774` when `localStorage.routerDevtools === "1"`. It is verification tooling, not
  product traffic.
- **`ctx.agents` reads are not edges.** They are read-only routing inputs that mutate no DSH
  state, and the rules govern calls and writes.
- **`packages/plugin/host/*.ts` is unshipped reference source.** `package.json` exports only
  `./lib/*` and `./client/index.js`, so the parallel Effect-typed port is not part of the wired
  plugin and carries no evidence.
- **DSH internals consumed by declaration are not edges.** The router *declares* a role context
  window through `adapter.resolveModel`; DSH records it as `request/context` and prices compaction
  from it. That consumption is DSH behaviour, not a router wire.

## Adding a node

1. A new component, a call across a boundary, or a new store is a change to `model.txt` **and**
   `evidence.txt` in the same commit.
2. Evidence must be a verbatim line from the code that *is* the edge — not a nearby line that
   merely mentions the same file. The gate compares strings, not meaning.
3. Run `wiremap fmt` then `wiremap check`.

## Known limit

`wiremap check` is a **drift** gate: every declared node and edge must still have its snippet and
the declared rules must hold. It is **not** a completeness gate — a component added to the code
and never modelled leaves the check green. Completeness is a review duty (run 38, R-38-04 plans the
Paper-side mapping that closes part of it).
