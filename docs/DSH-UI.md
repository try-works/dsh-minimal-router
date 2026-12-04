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
| Sidebar entry — Router | `sidebar.panellist` | id `router`, order 20 | Only the Router entry; **no Engine sidebar item** |
| Main page — Router | `main` | key `router` | Tabs: Overview, Models, Routing, Activity, **Engine, Context, Roles** |
| Settings section — Router | `settings.section` | id `router`, order 70 | Router Connection only (ledger/retention/poll/advisory); no Context/Roles pages — those live in the main page tabs |

**Surface ownership:** Engine is the fifth **tab in the Router main-page nav bar**, Context and Roles the sixth and seventh;
none of them is a sidebar entry or a separate main page. It owns backend adapter config:
kind, endpoint, auth, model discovery, health, defaults. Router tabs keep policy
and evidence. oMLX is the current adapter; mtplx/mlx-serve later.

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
| D4 · Subagent scope (legacy) | screen state | Superseded by the model-and-role sentence: the Controller/Workers/Assistants/Advisor chips and the Assistants switch (Run 36) |
| D5 · Router inside DSH — Models | screen | All models, local and remote: pool KPIs, state/role table, selected-model detail |
| D6a · Routing — bands | screen | Decision order, escapes, ceiling by context |
| D6b · Routing — continuous | screen | Continuous ceiling for the current call |
| D7 · Router inside DSH — Activity | screen | Filters, KPIs, joined ledger rows, record strip |
| D8 · Router inside DSH — Settings | screen | Router operational defaults (ledger/retention/poll); no backend connection config |
| E1 · Engine tab inside DSH | screen | Fifth nav tab: local engine only — adapter kind, endpoint/auth/health, engine models, engine info; oMLX now |
| S1–S5 · Specs | spec | Layout, regions, interaction, states, endpoint, sources, derived, polling, failure, contract and acceptance per page |

The two Routing artboards keep the open D2 decision visible: bands (06a) and
continuous (06b) are alternatives, not two states of one page.

## Page IA

- No page title or eyebrow: the page opens on the tab row. Tabs are Overview,
  Models, Routing, Activity, **Engine, Context, Roles**, with health/refresh/gear at the right.
  Models shows local and remote models; Engine shows only local engine models and
  engine information.
- Tabs replace the standalone workspace sidebar. Shortcuts 1–7 inside the page;
  ⌘R opens Router from anywhere; /router is the deep link.
- Overview: the model-and-role sentence (Controller, Workers, Assistants, Advisor,
  then the local engine line when an engine is known), then the engine status meter —
  observed engine tps against the floor — and the recent decision tail. There is no
  scope chip and no floor slider on this page; per-role floors live on Roles.
- Engine (fifth tab in the Router nav bar, not a sidebar entry): local engine only —
  backend kind, endpoint, auth, model discovery, health, default model and connection
  test. Models is a separate tab showing local and remote models.
- Router Settings (DSH Settings → Router): the Connection section only — ledger directory, retention, poll interval, advisory, Reset / Save. Backend endpoint/auth/model config is not here, and neither are Context or Roles — those are main-page tabs.
- No "Settings" item in the Router page tabs; the only DSH Settings content left there is Connection, reached by the gear. Context and Roles are main-page tabs, not settings pages.

## Visual language

Same as the standalone design: Geist/Inter, white content, hairlines, one
intensity (black) with muted mono labels. The DSH shell is drawn in light mode
for the design; the implementation inherits DSH tokens/themes.

## Screens

![Overview inside the DSH shell](assets/dsh-ui-overview.jpg)

![Router settings inside DSH Settings](assets/dsh-ui-settings.jpg)

![Entry points and shell rules](assets/dsh-ui-entry-points.jpg)

## Behaviour kept from the current design

- The sentence is derived; chips open anchored selects; a selection commits
  immediately through the one settings write; a 409 adopts the served document
  and offers a retry; Esc/outside closes without writing.
- Policy edits are commands; the domain emits events; the story projection
  re-derives; the UI re-renders.
- Story + Scene tests remain P1: Story tests drive update and slot registration,
  Scene tests click chips (and Save on the pages that keep a draft) with role/name
  locators.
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

## Accessibility contract (Run 17, T-024)

Measured and verified rather than assumed; the numbers below are what the app
does today and what a review must re-check.

- **One focus language.** A single grouped `:focus-visible` rule in
  `[data-router-shell]` covers the shell tabs and actions, the UI SDK parts
  rendered inside the page (`ui-select-trigger > button`, `ui-tabs-tab > button`,
  `.router-chip`, `.router-button`, `.router-model-button`, `.router-pager`,
  `.router-export`, `.router-input`) and the editor's controls. The ring is
  `2px solid var(--ink)` with `outline-offset: 2px`. Do not add a second rule in
  a page: that is how three languages appeared in the first place.
- **Targets are 24×24 minimum.** Chips, filter chips, the export link, pager
  buttons, the editor's Close button and the range input all carry
  `min-height: 24px` (or 24×24). Verified on all seven tabs with data at 1440
  and at 390, with no horizontal overflow.
- **Semantics come from the element, not from ARIA sprinkled on a div.** Tabs are
  `role=tab` + `aria-selected` with a `role=tabpanel`; the bars are real
  `<progress>` and `<meter>`; the pager is a `nav[aria-label]` with
  `aria-current="page"`. The engine adapter row is a labelled `role=group` of
  **non-interactive** chips whose text says "current" or "later" — it is not a
  fake button group.
- **Dismissal.** Escape and an outside click close the chip editor; an outside
  click reaches the page as `router:close-editor` dispatched from a document
  listener in the shell (the DSH sidebar sits outside the shell root, so a
  shell-level handler is not enough). The settings sheet has its own Escape and
  outside-click handling and returns focus to its toggle.
- **Known gap.** Focus does not return to the opening chip after Escape
  (F-17-01). The chip's `Html.ref` is never registered by the renderer — a probe
  resolving the Focus command with `{found:false}` passes — so `HtmlCommand.focus`
  ends without calling `focus()`. Fix by giving the chip a ref the renderer
  registers, or by focusing a wrapper that has one.

## Page specs (Run 25)

Each settings page has a canonical spec board beside the page itself; the page
shows the design, the spec is the contract. Both live on Paper page p-1-0
("Model router"), below the pages they describe:

Board 13 · Roles — spec: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-1-0 — node 12L3-0

Board 14 · Context — spec: https://app.paper.design/file/01M886MM65ERCVH3JBN3RP81N8/p-1-0 — node 12L4-0

| Board | Specifies |
|---|---|
| 13 · Roles — spec | the four role blocks (L1/L2/L3 plus the Advisor), the spawn graph, every control's field, fallback order, floor, states, interaction, validation, acceptance |
| 14 · Context — spec | tool subset, prune-at-append, lazy local summary — every control's field, states incl. no-telemetry, interaction, validation, persistence fragment, acceptance |

A spec board follows the 00 · Spec grammar: mono eyebrow plus version line,
38/600 title, 14/160% description, then numbered cards (mono number, small
label, 15/600 heading, label/value rows) in a 1312 px three-column grid with
1 px #EAEAEA rules between bands, and a full-width binding table where each row
is control → field → type → behaviour. A control that is not bound to a field in
that table does not belong on the page.

## Roles binding (Run 25, DEC-25-10 / DEC-25-11)

The Roles page does not write a DSH agent profile, because DSH 0.2.2-rc.5 has no
per-role configuration: agent config is a cordis profile
(`~/.dsh/profiles/<name>/cordis.patch.yml`) keyed by plugin, never by role, and a
grep over the whole harness archive for `dsh.agents` returns nothing. The page's
controls take effect through the router instead:

| Control | What it changes |
|---|---|
| model (L1) | **is** `policy.mainModel` — the same slot the Overview's Controller chip writes. The settings document mirrors the policy on every read and a save on Roles writes it through (DEC-25-18), so the two surfaces can never disagree |
| model, fallbacks (L2, L3, Advisor) | the model the router applies to a child at `agent/inbox/claimed`; the role chain picks the model and the four gates decide whether a local candidate can serve — a candidate that cannot serve is skipped to the next model in that role's chain, whatever its target |
| floor (L1, L2, L3, Advisor) | `policyForRole`, a derived view of the policy floor for the role; `decide()`'s floor gate is unchanged and reads the floor of the role being routed. The floor gates a local candidate's measured speed only — a remote candidate needs no local evidence. L1 is the depth-0 main session, so its floor is the policy floor `decide()` reads |
| active (L3) | **is** `subagent.maxDepth`, written through `ctx.settings.update`: **2 when on, 1 when off**. DSH refuses a child when `delegationDepth + 1 > maxDepth`, so 2 is the smallest value that still admits the depth-2 L3 child and 1 forbids it; a failure is reported as a row error on `roles.l3.enabled` while the document still saves |
| active (L1, L2, Advisor) | **no control and no writable flag**: the three always-on roles cannot be turned off. The page renders no switch for them and refuses a toggle dispatched at those paths |

Every row on every block is user configurable — model, fallbacks and floor for L1,
L2, L3 and the Advisor (Erik, 2026-12-03, DEC-25-17, which supersedes the
read-only half of DEC-25-13). What is fixed is the on/off state: only L3 carries a
switch (`hasSwitch` is false for L1, L2 and the Advisor, and `validateRoles`
refuses a document that turns one of them off).
Role is derived from `session.header.delegationDepth`: 0 is L1, 1 is L2, 2 is L3; an
unreadable depth is recorded as `unknown` and routed by the policy default, never
silently as L1.
The Advisor is not a depth: the Controller spawns it on demand, outside the
levels, and it answers only to the Controller. The router has no advisor spawn
path yet, so its block says so while remaining editable.
The Advisor is not a depth — a depth-1 agent is L2 whatever preset it was spawned
with. Writing `tool-subagent.agentOptions` or `agent-default-model` was rejected:
it pins fields, forces one route for every child, can break on upgrade, and would
create a second writer for the fact `policy.mainModel` owns.

The full analysis, with file:line evidence in the harness, is
[runs/25-context-page/analysis/profile-write.md](../runs/25-context-page/analysis/profile-write.md).
