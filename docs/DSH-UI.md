# DSH UI — plugin shell integration

Status: design target (Paper page "DSH app — plugin shell"), not implemented yet.
The standalone 15-artboard design stays untouched as the reference for the
later standalone app.

Paper: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-2-0

Design system: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-4-0
(pages, foundations, components, states and page compositions).

## Principle

DSH owns the shell. Router and Engine are pages inside DeepSeek Harness, not an
app with their own sidebar. They contribute five surfaces through the client slot
system: Router and Engine entries/pages plus Router Settings.

## Entry points

| Surface | Slot | Key / id | Notes |
|---|---|---|---|
| Sidebar entry — Router | `sidebar.panellist` | id `router`, order 20 | Opens the Router console |
| Main page — Router | `main` | key `router` | Router console: Overview, Models, Routing, Activity |
| Sidebar entry — Engine | `sidebar.panellist` | id `engine`, order 21 | Opens the Engine page |
| Main page — Engine | `main` | key `engine` | Backend adapter configuration: kind, endpoint, auth, model discovery, health, defaults |
| Settings section — Router | `settings.section` | id `router`, order 70 | Router operational defaults only (ledger/retention/poll); no backend connection config |

**Surface ownership:** backend/engine configuration is not under Router. oMLX admin
endpoint, auth, model discovery and health live on **Engine**. Router owns routing
policy and evidence. The Engine surface is backend-agnostic; oMLX is the current
adapter.

The client entry declares the four DSH client packages in `dsh.client.inject`
(settings, slots, conversation, sidebar-right), as the tool-mode plugin does.
The plugin registers slots defensively so older hosts without a root slot still
get the Settings section.

## Artboard set

The Paper page contains the full DSH set: every screen plus one implementation
spec per page. The standalone page keeps its own artboards unchanged.

| Artboard | Kind | What it covers |
|---|---|---|
| D0 · DSH entry points and shell rules | spec | Slots, shell ownership, interaction and tests |
| D1 · Router inside DSH — Overview | screen | Sentence, floor, headroom, recent decisions |
| D2 · Editing the speed floor | screen state | Anchored floor editor over Overview |
| D3 · Picking the main model | screen state | Model picker with speed and floor note |
| D4 · Subagent scope | screen state | Local/remote scope menu |
| D5 · Router inside DSH — Models | screen | Pool KPIs, model table, selected-model detail |
| D6a · Routing — bands | screen | Decision order, escapes, ceiling by context |
| D6b · Routing — continuous | screen | Continuous ceiling for the current call |
| D7 · Router inside DSH — Activity | screen | Filters, KPIs, joined ledger rows, record strip |
| D8 · Router inside DSH — Settings | screen | Router operational defaults (ledger/retention/poll); no backend connection config |
| E1 · Engine inside DSH — backend configuration | screen | Adapter kind, endpoint, auth, model discovery, health, defaults; oMLX now, mtplx/mlx-serve later |
| S1–S5 · Specs | spec | Layout, regions, interaction, states, endpoint, sources, derived, polling, failure, contract and acceptance per page |

The two Routing artboards keep the open D2 decision visible: bands (06a) and
continuous (06b) are alternatives, not two states of one page.

## Page IA

- No page title or eyebrow: the page opens on the tab row. Keep only the tabs
  (Overview, Models, Routing, Activity) with health/refresh/gear at the right.
- Tabs replace the standalone workspace sidebar. Shortcuts 1–4 inside the page;
  ⌘R opens Router from anywhere; /router is the deep link.
- Overview: the five-statement Story UX sentence, then Routing (floor slider),
  Headroom, and Recent decisions. Same content as the standalone Overview,
  without the router's own sidebar.
- Engine (separate sidebar page, not a Router tab): backend kind, endpoint, auth,
  model discovery, health, default model and connection test. oMLX is the current
  adapter; mtplx/mlx-serve are later adapters. No routing policy here.
- Router Settings (DSH Settings → Router): ledger directory, retention, poll
  interval, Reset / Save. Backend endpoint/auth/model config is not here.
- No "Settings" item in the Router page tabs; settings live in DSH Settings, reached
  by the gear.

## Visual language

Same as the standalone design: Geist/Inter, white content, hairlines, one
intensity (black) with muted mono labels. The DSH shell is drawn in light mode
for the design; the implementation inherits DSH tokens/themes.

## Screens

![Overview inside the DSH shell](assets/dsh-ui-overview.jpg)

![Router settings inside DSH Settings](assets/dsh-ui-settings.jpg)

![Entry points and shell rules](assets/dsh-ui-entry-points.jpg)

## Behaviour kept from the current design

- The sentence is derived; chips open anchored editors; Save is the only write;
  a 409 surfaces the server value; Esc/outside discards the draft.
- Policy edits are commands; the domain emits events; the story projection
  re-derives; the UI re-renders.
- Story + Scene tests remain P1: Story tests drive update and slot registration,
  Scene tests click chips and Save with role/name locators.
- The standalone app can later reuse the same page components with its own
  sidebar; the DSH page is the first build target.

## Implementation notes (M0)

- Mount Effect UI in a slot container via `BrowserHost.mount`; React owns only
  the container. Disposal on slot collapse/session switch is part of the spike.
- Use the tool-mode client entry as the reference:
  `/Users/erik/DEV/tool-mode/dsh-tool-mode/packages/dsh-tool-mode/client/index.template.js`
  (slot registration around apply()), and its `dsh.client.inject` in package.json.
- The three slot registrations are the contract; keep the standalone page's
  components separate from the slot wrappers.
