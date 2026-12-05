# Story UX

The policy and the role document are the state. The sentence is how the user reads them
and edits them. Every other page is evidence for the sentence.

## The sentence

```text
Controller agent runs on [DeepSeek 4.1 Flash].
Workers use the [flash-next] model.
Assistants are [enabled] and use [flash-next].
An advisory agent is available running on [GPT 6.1 Sol].
Local models run on [oMLX].
```

The sentence is up to five statements in this order: the four role statements always
render, and the engine line closes it when an engine is known. Each statement is either a
fixed clause or a fragment bound to exactly one setting:

| Fragments | Setting | Chip editor |
|---|---|---|
| model name | `mainModel` (the Roles page writes `roles.l1.model`, which mirrors it) | model picker, speed shown |
| model name | `roles.l2.model` | model picker |
| `enabled` / `disabled` | `roles.l3.enabled`, mirrored to `subagent.maxDepth` | menu |
| model name | `roles.l3.model` | model picker |
| model name | `advisoryModel` (falls back to `roles.advisor.model`) | model picker, optional |
| engine name | engine evidence, not a writable policy field | text line (the UI shows the adapter as a chip that writes nothing) |

Rules:

- The sentence is **derived**, never authored: it is a pure projection of committed
  settings. There is no free-text editing of the sentence, so it cannot drift.
- Models are configured per role (L1/L2/L3/Advisor). There is **no scope chip**: a role
  names a model, and the four gates decide whether a local candidate may serve it.
- The floor applies to local speed only: it gates a local candidate's measured tps and
  never judges a remote candidate. No sentence statement carries the floor; the Overview's
  engine meter and the Roles page show it.
- Chips are inline, mono, with a chevron; the prose around them is not interactive.
- Numbers are tabular mono, tps as integers, GB with one decimal, times 24h.
- Silent states stay silent: no "all good" banner; a problem appears where the number is.
- The engine statement renders only when the engine is known; the other four always
  render (the Advisor is always available, Owner 2026-12-03).

## Editing

```text
reading ──chip click──> select open ──choose──> commit ──ok──> reading
                            │                   └──409──> conflict (server document shown)
                            └──Esc / outside──> reading (unchanged)
```

- The chip is a single select anchored to the chip; its popover follows the Paper state
  grammar. Esc or outside click closes without changing the value.
- **A selection commits immediately.** The Overview has no draft and no Save button; one
  settings write (`PUT /api/router/settings/pages`, `If-Match`) carries the pick. Roles and
  Context keep draft + Save because they write more than one field at a time.
- The Assistants chip writes `roles.l3.enabled`, which the host mirrors one-to-one to
  `subagent.maxDepth` (2 when enabled, 1 when disabled). **The switch is the DSH depth
  limit**, not a second flag beside it.
- The sentence keeps showing the committed value while the list is open; the list is a
  control, not a second copy of the sentence.
- `PUT /api/router/policy` requires `If-Match`; a 409 returns the current state, which the
  editor adopts and offers back as a retry ("changed elsewhere").
- Optimistic updates are allowed only inside the editor; the sentence waits for the write.
- There is no deferred state: a decision applied, or it did not and the row records the
  reason (`notAppliedReason`). The sentence never says "later".

## Rendering shape

The projection returns the sentence as data, not as a React/HTML tree:

```ts
type SentenceKey =
  | "mainModel"
  | "roles.l2.model"
  | "roles.l3.enabled"
  | "roles.l3.model"
  | "advisoryModel"

type Fragment =
  | { kind: "text"; statement: 1 | 2 | 3 | 4 | 5; text: string }
  | {
      kind: "chip"
      statement: 1 | 2 | 3 | 4 | 5
      key: SentenceKey
      text: string
      variant: "menu" | "model"
      editable: boolean
    }
```

- Effect UI renders the fragments with the Paper design language (Geist / Geist Mono,
  hairlines, grayscale, one destructive red).
- Chip editors are UISDK web components (`@ui-sdk/web`) bound through
  `Html.customElement({ tag, properties: Schema, events: Schema })`: stable accessible
  names, focus handling and keyboard behavior come from UISDK, styles stay ours.
- The same settings document feeds the agent: `GET /api/router/overview` carries the role
  document and the engine the sentence projects; there is no separate story route yet.

## Agent contract

An agent may change the policy and the role settings, never the sentence:

1. `router_policy` / `GET /api/router/policy` (with ETag).
2. Write one field with a typed command (`SetFloorTps`, `SetModels`) or
   `PUT /api/router/policy` with `If-Match`; write a role model, fallback, floor or the
   Assistants switch with `PUT /api/router/settings/pages` and `If-Match`.
3. The domain emits an event; the story projection re-derives; the UI re-renders.

For agents that drive the UI itself, `@effect/ui-devtools` exposes the component log over
MCP: `get_state` (the Story component's model), `get_message_schema`, `dispatch`
(enable explicitly), `wait`. Accessible names on chips are part of the contract, so a
dispatched message and a user click produce the same `update` transition.

## Tests

- **Domain** (`@alchemy.run/domain` Story tests): given policy events, when a command,
  then events — and the story projection output.
- **Component** (Effect UI `Story` tests): send chip messages to `update`, assert the
  sentence model; no DOM needed. The statement text (five, four without engine) and
  the chip keys are pinned by
  `packages/domain/src/policy.node.test.ts`, including "no scope word".
- **Scene** (Effect UI `HtmlScene`): role/name locators open the select, choose and
  assert the rendered sentence; this is the acceptance test for Story UX.

## Open questions

- Do statements ever disappear? Current answer: only the engine line, and only while the
  engine is unknown; the four role statements always render, and the Advisor is always
  available (Owner, 2026-12-03) rather than switched on per page.
- The floor has no statement of its own: is the Overview's engine meter enough, or should
  the sentence name the floor again?
- D2 (Routing ceiling bands vs continuous) does not affect the story.
- Whether the model chips share one picker with the Roles page; they already share one
  settings document, so only the component would be reused.
