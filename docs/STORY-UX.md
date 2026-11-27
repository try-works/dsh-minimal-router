# Story UX

The policy is the state. The sentence is how the user reads it and edits it. Every other
page is evidence for the sentence.

## The sentence

```text
Subagents can use [local and remote models].
Main agents can use [remote models only].
The minimum local speed is [50 tps] before falling back to remote.
Main model is [DeepSeek 4.1 Flash].
An advisory agent is available running on [GPT 6.1 Sol].
```

The sentence is always five statements in this order. Each statement is either a fixed
clause or a fragment bound to exactly one policy field:

| Fragments | Policy field | Chip editor |
|---|---|---|
| `local and remote models` / `local models only` / `remote models only` | `subagentScope` | menu |
| `remote models only` / `local and remote` | `mainScope` | menu |
| `50 tps` | `floorTps` | number + slider popover |
| model name | `mainModel` | model picker (speed shown) |
| model name | `advisoryModel` | model picker, optional |

Rules:

- The sentence is **derived**, never authored: it is a pure projection of committed policy.
  There is no free-text editing of the sentence, so it cannot drift from the config.
- Chips are inline, mono, with a chevron; the prose around them is not interactive.
- Numbers are tabular mono, tps as integers, GB with one decimal, times 24h.
- Silent states stay silent: no "all good" banner; a problem appears where the number is.

## Editing

```text
reading ──chip click──> select open ──choose──> commit ──ok──> reading
                            │                   └──409──> conflict (server value shown)
                            └──Esc / outside──> reading (unchanged)
```

- The scope chip is a single select anchored to the chip; its popover follows Paper D4.
  Esc or outside click closes without changing the value.
- **A selection commits immediately.** The M0 scope editor has no draft and no Save button;
  future text/model editors may use draft + Save, but not the scope select.
- The sentence keeps showing the committed value while the list is open; the list is a
  control, not a second copy of the sentence.
- `PUT /api/router/policy` requires `If-Match`; a 409 returns the current policy, which
  the editor shows as "changed elsewhere — reload".
- Optimistic updates are allowed only inside the editor; the sentence waits for the event.

## Rendering shape

The projection returns the sentence as data, not as a React/HTML tree:

```ts
type Fragment =
  | { kind: "text"; text: string }
  | { kind: "chip"; key: PolicyKey; text: string; variant: "menu" | "number" | "model"; editable: boolean }

type Story = { fragments: Fragment[] }
```

- Effect UI renders `Story` with the Paper design language (Geist / Geist Mono, hairlines,
  grayscale, one destructive red).
- Chip editors are UISDK web components (`@ui-sdk/web`) bound through
  `Html.customElement({ tag, properties: Schema, events: Schema })`: stable accessible
  names, focus handling and keyboard behavior come from UISDK, styles stay ours.
- The same projection feeds the agent: `GET /api/router/story` is the agent-readable form
  of the current configuration.

## Agent contract

An agent may change the policy, never the sentence:

1. `router_get_policy` / `GET /api/router/policy` (with ETag).
2. Write one field with a typed command (`router_set_floor`, `router_set_scope`,
   `router_set_model`) or `PUT /api/router/policy` with `If-Match`.
3. The domain emits an event; the story projection re-derives; the UI re-renders.

For agents that drive the UI itself, `@effect/ui-devtools` exposes the component log over
MCP: `get_state` (the Story component's model), `get_message_schema`, `dispatch`
(enable explicitly), `wait`. Accessible names on chips are part of the contract, so a
dispatched message and a user click produce the same `update` transition.

## Tests

- **Domain** (`@alchemy.run/domain` Story tests): given policy events, when a command,
  then events — and the story projection output.
- **Component** (Effect UI `Story` tests): send chip messages to `update`, assert the
  sentence model; no DOM needed.
- **Scene** (Effect UI `HtmlScene`): role/name locators open the select, choose and
  assert the rendered sentence; this is the acceptance test for Story UX.

## Open questions

- Do statements ever disappear (e.g. no advisory model) or always render with an
  "none" chip? Current answer: the advisory statement renders only when a model is set,
  and the Settings page is where it is turned on.
- D2 (Routing ceiling bands vs continuous) does not affect the story.
- Whether "main model" and "advisory" chips share one picker component with a mode switch.
