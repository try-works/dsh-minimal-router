# Run 25 — 25-context-page · Independent code review

Reviewer: **reviewer** (not the author, not the verifier). Reviewed at HEAD
`ff954ae`, scope `git diff ae2d013..HEAD -- packages/` plus the files it
touches. The uncommitted working-tree changes to `scripts/verify-ui.mjs` and the
evidence PNGs belong to the UI-harness owner and were not reviewed or touched.

Sources read:

- `runs/25-context-page/run.json` (requirements R-25-01..07, acceptance, TDD plans, evidence).
- Paper file `01M886MM65ERCVH3JBN3RP81N8` through the Paper MCP tools:
  spec boards **14 · Context — spec** (`12L4-0`, full JSX incl. the 14-row
  binding table, states, interactions, validation) and **13 · Roles — spec**
  (`12L3-0`, the 8-row binding table, fallback/floor semantics, states,
  validation), plus the approved design boards **12 · Context** (`10H7-0`) and
  **11 · Roles** (`10H6-0`) for control-by-control comparison.
- `docs/DSH-UI.md#L146` ("Page specs (Run 25)").

Gates re-run by me (see §Gates). I did **not** run `scripts/verify-ui.mjs` or any
UI harness (another agent owns it), and did not modify implementation code.

---

## Verdict: **CHANGES REQUESTED**

The domain value objects are good and the gates are green, but the shipped
feature is not the feature the run describes. The Context and Roles pages are
never mounted in the client; the document they write is in-memory and read by
nothing; the runtime validator accepts documents the typed validator rejects;
and the Save path cannot read either the 409 body or the 400 field. Seven
blocking findings, each reproducible from the code and, for the two-worlds
drift, from a direct probe (evidence below).

---

## Gates

| Gate | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | **0 errors** |
| `.../tsc -p tsconfig.test.json` | **0 errors** |
| `node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*')` | **516 tests, 514 pass, 0 fail, 2 skipped** |

Node used: `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node`.
The suite matches the author's claim. Everything below passes these gates,
which is the point: the tests do not touch the paths that are broken.

---

## BLOCKING

### B1 — The new pages are never mounted; the whole feature is dead code in the shipped client

- `packages/plugin/client/index.ts:531-535` registers **`SettingsStub`** on the
  `settings.section` slot. `SettingsSection` (defined `index.ts:41-113`) is
  referenced nowhere: `grep -rn 'SettingsSection' packages/ scripts/` returns
  only the definition.
- The committed bundle agrees: `packages/plugin/client/index.js:68627-68632`
  registers `SettingsStub`; the string `SettingsSection` does not occur in the
  bundle (0 hits) and there is no `data-router-settings-host` node. I rebuilt
  the entry to `/tmp` with the same esbuild flags and got the same result —
  esbuild drops the unreferenced component.
- run.json E-25-29 (line 663) claims "SettingsSection replaces SettingsStub as
  the settings.section slot and offers Context / Roles / Connection". That is
  false against the committed source. S3's cycle-5 evidence and the expectation
  that the UI reviewer can inspect the pages rest on it.
- Consequence: acceptance #1 (render as specified), #2 (controls bound),
  #6 (Story+Scene cover the cycle) are not observable in the app at all; the
  Settings section still renders only the old S5 connection form. The pending
  S4-2 task (`run.json:349-351`) is not "pending", it is impossible until the
  slot is fixed.

### B2 — Every control writes an in-memory document that nothing reads, and no profile is written

- The store is created inside the route mount: `packages/plugin/lib/index.js:809`
  (`createSettingsStore(defaultSettings())`), used only by
  `settings-route.js` handlers (`index.js:810,829`). A repo-wide grep for
  `settingsStore|createSettingsStore` finds no other consumer.
- It is not persisted anywhere: no file, no dataDir, nothing. Save returns 200
  and the document is lost on host restart (rev resets to 1).
- The routing/pruning behaviour reads different state: the tool-result pruner is
  built from `config.prune` (`index.js:912-989`), routing from the Policy
  aggregate (`packages/domain/src/policy.ts:26-30`); neither reads the settings
  document. Nothing reads `context.toolSubset`, `context.lazySummary`, or any
  `roles.*` entry.
- Nothing writes the DSH profile. The Roles spec's Save row says "profile + policy
  rev" (`12L3-0`), the field column names `dsh.agents.<role>.model`,
  `dsh.agents.<role>.fallbacks[]`, `dsh.agents.<role>.enabled`,
  `dsh.advisor.parent`; acceptance #3 says "the Roles profile ... [is] written
  through one Save". It is not written anywhere.
- Consequence: the page is a simulation. The Context spec's "writes: the context
  fragment of the policy" and "effect: new requests pick it up" are both false.
  (The author flagged the *location* of the context fragment in E-25-26 as
  needing Erik's confirmation; the missing profile write is not flagged, and the
  spec's per-role fields do not exist in the policy at all —
  `policy.ts:26-30` has one global `floorTps` and no `roles`.)

### B3 — The TS validators and the shipped JS runtime are not identical; the runtime accepts documents the TS refuses (drift)

The test-only typed mirror is `packages/plugin/host/settings-api.ts`; the
shipped runtime is `settings-store.js` + `settings-route.js` (only the latter
is imported by the host, `index.js:41-42`; `settings-api.ts` is imported only
by its own test — `grep 'settings-api' packages/ scripts/`). I probed both
sides; the divergence is real:

| Input | TS `settings-api.ts` | Shipped JS `settings-store.js` / `settings-route.js` |
|---|---|---|
| unknown top-level key | refused (`PATCH_KEYS`, `settings-api.ts:28,68-69`) | **accepted, 200** — route rebuilds only `{context, roles}` (`settings-route.js:17`); probe: `h.put({context, roles, nope:true}, "1")` → 200 |
| roles missing `l2`/`l3` | refused by `RoleChainSchema` decode (`settings-api.ts:72-75`) | **accepted** — `validateRoles` skips undefined roles (`settings-store.js:56`) |
| `advisor.parent = "l2"` | refused (`roles.ts:24-30`, `Schema.Literal("l1")`) | **accepted and stored** — parent never checked (`settings-store.js:52-81`) |
| `fallbacks: [..., null]` | refused (`Schema.Array(Schema.String)`; verified `SchemaError at ["l1"]["fallbacks"][1]`) | **accepted and stored** (probe: stored `["deepseek-v4-pro",null]`) |
| context fragment without `prune` | refused with `SettingsInvalid("patch")` | `TypeError` inside `validateContext` (`settings-store.js:36-37`), uncaught in the route → rejected handler, no response |
| reserve cap | only if `windowTokens` passed (`settings-api.ts:59,77`) — never is | only if passed (`settings-store.js:43-45,95`) — never is |
| catalogue rule | supported, never passed (`settings-api.ts:81`) | supported, never passed (`settings-store.js:99`) |

Probes run against the real modules (transcript in this review's session):

```
TS partial roles -> SettingsInvalid patch
TS parent l2     -> SettingsInvalid patch
TS null fallback -> SettingsInvalid patch
TS unknown key   -> SettingsInvalid extra
JS  unknown body key -> 200
JS  stored fallbacks ["deepseek-v4-pro",null]
JS  partial roles + parent l2 -> ok true, {...advisor parent "l2"}
```

The duplication is documented in the `settings-store.js:1-6` header, but the
justification is false: "the tests on both sides assert the same numbers so the
two cannot drift apart silently" — each side asserts its own copy of the
constants, so they can (and already do) drift. There is no parity test (the repo
pattern for `policy-api.ts`/`host.js` has none either, but this run needs one:
the difference is not numeric defaults, it is validation depth). Duplication may
be inevitable for a plain-JS host, but it is **not** acceptable while behaviour
differs; this is a blocking finding by the review contract.

### B4 — The Save command cannot parse a real 409 (and a real 400), so the conflict contract fails end to end

- The route returns the current document at the **top level** on 409:
  `settings-route.js:19` (`payload: result.current`), i.e.
  `{context, roles, rev}`; probe confirms payload keys are exactly those.
- `SettingsPages.ts:162-171` reads `parsed.current`; on a real 409 that is
  undefined, so it falls back to its own `{context, roles, rev: expectedRev}`
  and `SaveFailed` (`SettingsPages.ts:213-214`) sets `docRev` to the **stale**
  request rev. The server's new rev and document never reach the page.
- Consequences: after a conflict the page retries with the same rev and 409s
  forever until remount; `Reset` (`SettingsPages.ts:203`) restores `model.doc`,
  which after this fallback equals the client's own draft, so Reset does nothing
  after a conflict; the "saved · rev N" counter is never refreshed from the
  conflict response.
- The 400 path is equally broken: the route nests the field
  (`settings-route.js:12,15,20` → `{ok:false,error:{field,message}}`), while the
  command reads `parsed.field`/`parsed.message` (`SettingsPages.ts:168-169`).
  Probe: 400 payload is `{"ok":false,"error":{"field":"context.prune.keepTail",...}}`.
  So every 400 is rendered as `rev — Save failed` (`SettingsPages.ts:300`), never
  the field the page must mark. The repo convention is explicit:
  `Overview.ts:269-289` parses `record.error.field` and documents that payload.
- The Story test at `SettingsPages.test.ts:97-105` does not catch either: it
  hand-builds `SaveFailed({current: {...doc, rev: 4}})`, a shape the command can
  never produce from the route. That is a test shaped to the code's assumption,
  not to the wire contract.

### B5 — "Edit subset" and "+ add fallback" are inert buttons, and the tool-subset chips are missing

- The generic action branch (`SettingsPages.ts:265-267`) renders a `<button>` with
  no `.on("click", ...)`. Both the Context "Edit subset" row
  (`SettingsPages.ts:44`) and every Roles "+ add fallback" row
  (`SettingsPages.ts:75`) therefore do nothing.
- The Context spec row 2 defines the behaviour ("Opens the subset editor; the
  chips show the current selection"), R-25-01 acceptance #2 requires "Edit subset
  returns the chosen tools and the chips re-render", and the approved design
  board `10H7-0` shows a "given tools" row with **11 tool chips**. The
  implementation has no chips row at all — the tool list is only summarised as
  "11 of 26" in the button label.
- The Roles spec row 6 defines "+ add fallback" ("Appends one empty ordered slot;
  focus moves to it"), R-25-04 acceptance #2 requires ordered fallbacks; with
  three hard-coded select slots and a dead add button, the user can neither grow
  past three nor remove a slot.
- The only tests here are row-table tests that assert the *presence* of an
  action row; no test clicks them.

### B6 — Selecting "none" on a fallback writes `null`, the runtime stores it, and the resulting document cannot be decoded by the page

- `SettingsPages.ts:201` maps `"none"` to `undefined` in `setPath`; JSON serialisation
  turns that array slot into `null` (probe: wire `["deepseek-v4-pro",null]`).
- The shipped store accepts and stores it (probe above); the TS `RoleChainSchema`
  refuses it (`SchemaError ... fallbacks[1]`), and `SettingsDocSchema`
  (`SettingsPages.ts:28`) uses the same `RoleChainSchema` for props and for
  `SaveSucceeded.doc` (`SettingsPages.ts:140`). So after saving "none", the next
  mount (tab switch, refresh) decodes the fetched document and fails, and the
  `SaveSucceeded` message itself may fail to decode.
- Related, spec-defined and unimplemented: "An added but unset fallback blocks
  Save until it is filled or removed" (Roles spec card 08). `validateRoles`
  (`roles.ts:65-92`) and `validateRoles` in JS (`settings-store.js:52-81`) ignore
  empty/null entries. The three fixed slots (`SettingsPages.ts:72-74`) are always
  present, so even the visual premise of the rule is absent.

### B7 — No Scene tests, and the Save path is untested

- `packages/ui/src/SettingsPages.test.ts` contains 7 tests, **0** occurrences of
  `Scene`/`HtmlScene`; the repo's P1 convention is a companion
  `*.scene.test.ts` (`EvidencePages.scene.test.ts`, `Overview.scene.test.ts`) and
  AGENTS.md requires Story + Scene for every component. Acceptance #6
  ("Story + Scene tests cover each control group, the dirty/saved/409 cycle and
  the off states") is not met.
- No test ever sends `RequestedSave` with a valid draft, so `SaveSettings`
  (`SettingsPages.ts:143-173`) — fetch, If-Match header, 200/400/409/network
  parsing — has zero coverage. The test at `SettingsPages.test.ts:75` is named
  "... a valid Save runs the command" but only toggles and resets; the name is
  misleading.
- `SaveSucceeded` is never dispatched in any test, so the "saved" state is
  untested. There is no Roles-page interaction test at all (every Story test is
  `page: "context"`), no test of `OpenedPage`, no test of the rendered switch
  `aria-pressed`, the disabled Save, or the row-level error.
- This is why B1/B4/B5/B6 pass the suite: nothing exercises the mount, the wire
  payloads or the view.

---

## SHOULD-FIX

### S1 — The "off" and no-telemetry states are not implemented (R-25-03, R-25-07)

R-25-07 acceptance #1: "off keeps the values and disables the rows". Context spec
card 04 / Roles spec card 06 say the same. The view renders every row enabled
regardless of `toolSubset.enabled`, `prune.enabled`, `lazySummary.enabled` or the
role switches (`SettingsPages.ts:231-264`); no row receives a disabled state.
The no-telemetry state (Context spec card 05: "trigger shows window unknown and
prune disables itself", note names the last sample) has no model fields and no
rendering: `SettingsModel` (`SettingsPages.ts:121-130`) has no window/stale
state, and `windowTokens` is never supplied.

### S2 — "saving" disables nothing and allows a second submit

Spec: "Save reads Saving… and every control is disabled". Only the label changes
(`SettingsPages.ts:284`); `RequestedSave` (`:204-211`) does not check
`status === "saving"` and controls stay live, so a double click can fire two
PUTs with the same If-Match (the second 409s).

### S3 — Save is `aria-disabled`, not `disabled`

`SettingsPages.ts:281-283`: the button is always focusable and clickable; the
"Save disabled until a control changes" acceptance is met only visually. A
keyboard user gets a no-op (guarded at `:207`) with no announcement.

### S4 — Field errors are not row-level and use the wrong red

Spec (both boards): "Row-level message in #B4261A under the control; Save stays
enabled". The page renders one footer alert (`SettingsPages.ts:297-300`) with the
raw path, not a message under the row, and uses `var(--danger)` = `#B42318`
(`tokens.ts:14`), not the spec's `#B4261A`.

### S5 — The catalogue rule is dead and the model select is hard-coded

Roles spec: "Every assigned model must be present and healthy" blocks Save; state
"catalogue" is specified. `validateRoles` supports it (`roles.ts:65,83-90`) and
`settings-store.js:71-78`, but no caller passes a catalogue
(`settings-api.ts:81`, `settings-store.js:99`, `SettingsPages.ts:116`), and the
select options are the literal list `["deepseek-flash","deepseek-v4-pro","flash-next"]`
(`SettingsPages.ts:79`). The "catalogue-stale" state from acceptance #5 is absent.

### S6 — The reserve cap is enforced nowhere in production

`validateContext(settings, windowTokens?)` only checks the cap when a window is
passed (`context-settings.ts:88,98-100`); the UI (`SettingsPages.ts:114-117`) and
the served route (`settings-store.js:95`) never pass one. The rule therefore
exists only in `context-settings.test.ts:51-58`. Acceptance #3 of R-25-03 ("caps
at a quarter of the model window") is not met by the product.

### S7 — "mode off forces trigger off" is UI-only; "warn when write/edit is excluded" missing

`normaliseContext` (`context-settings.ts:108-111`) runs only on a local edit
(`SettingsPages.ts:177`). Neither server path normalises or rejects
(`settings-api.ts:76-79`, `settings-store.js:95`, `settings-route.js:17`), so a
PUT can persist `mode: "off", trigger: "always"`, contradicting Context spec
card 07. The same card's "warn when write or edit is excluded" is not implemented
anywhere.

### S8 — The new write route has no authorization gate

Every sibling route checks `authorize(req)` before reading or writing
(session-routing `index.js:687-693`, policy `:762-767`, engine-provider
`:843-848`) and reports `authLabel()`. The new `/api/router/settings/pages`
handler (`index.js:811-831`) does neither on GET or PUT. Any local page can read
and rewrite the settings document.

### S9 — The shipped host module is the untested one

`settings-api.ts` (the 7 passing tests) is imported only by its own test; the
runtime is `settings-store.js`/`settings-route.js`. The tested host design and the
shipped host design are different code with different rule coverage (B3). Given
the repo's existing `policy-api.ts` ↔ `host.js` pattern this is understandable,
but the run's evidence presents "7 passing settings-api tests" as host coverage;
it is not.

### S10 — `run.json` traceability is stale, so the requirement → code → test map does not exist

- R-25-01..05 still say "UI page pending — S3 cycle 3/4" (`run.json:75,101,127,153,181`)
  and list only the domain test, although UI cycles 4/5 are claimed done.
- R-25-06 is `"status": "uncovered"`, "pending — S3", "pending — S2B"
  (`run.json:197-209`) — the one requirement that owns the tokens/column grammar
  has no implementation item and no test.
- S3-4 and S3-5 are still `pending` (`run.json:313-321`) while the evidence says
  cycles 4/5 shipped.
- `paperSync` is `pending / 0 nodes` (`run.json:13-16`) while E-25-24 claims 36
  nodes and green.
A requirement is covered only when code + named test + review exist; the current
file cannot be used to check that.

### S11 — The token gate does not cover the new page, and the page carries raw colours

- `packages/ui/src/tokens.test.ts:20-26` scans `PageFrame`, `EvidencePages`,
  `Overview`, `RouterPage` and `client/index.ts` — **not**
  `packages/ui/src/SettingsPages.ts`. So R-25-06's "no raw radius/font-size"
  guard (which E-25-29 says caught the new styles) never looks at the page that
  carries R-25-06.
- The page carries literals that have token equivalents: `#EAEAEA`
  (`SettingsPages.ts:22`, = `--line`), and `#B4B4B4` (`:220`), `#A3A3A3`
  (`:223`), `#FAFAFA` (`:252`) which have no token at all — R-25-06 says
  "tokens only"; the honest fix is new named tokens, not literals.
- Spec type/row values also drift: labels are `var(--font-ui)` Inter at
  `--type-caption-size` 10.5px (`SettingsPages.ts:23`) where the board says
  Geist 11/500 `#111` (`10H7-0` row label), eyebrow weight is 400 vs the
  board's 500, row `paddingBlock` is 8px vs the board's 10px, and the saved hint
  is "saved · rev N" (`:271`) vs the spec's "saved · policy rev N". The UI
  reviewer should arbitrate Geist-vs-Inter, but the 11px and 10px paddings are
  mechanical.

### S12 — The page renders its own Context/Roles tab bar, on top of the section's

`SettingsPages.ts:286-294` renders Context/Roles buttons; the client wrapper also
renders Context/Roles/Connection (`client/index.ts:97-106`). The design boards
have no in-page tab row, so this is "a control with no row in the table"
(`docs/DSH-UI.md:161-162`). Worse, clicking the inner Roles tab changes
`model.page` while the outer tab still marks Context pressed — the two tab bars
disagree.

### S13 — `docs/DSH-UI.md` names but does not link the spec boards

Acceptance #7: "docs/DSH-UI.md links both spec boards." The section
(`docs/DSH-UI.md:146-156`) names "13 · Roles — spec" / "14 · Context — spec" with
no URL or node id; the file links p-2-0 and p-4-0 (`:7,9`) but not p-1-0 or the
spec boards. A reader cannot reach the contract.

### S14 — The build-id contract does not include the new files

`scripts/build-id.mjs:21-37` hashes 9 lib + 6 domain sources. The new
`lib/settings-store.js`, `lib/settings-route.js`, `domain/context-settings.ts`
and `domain/roles.ts` are **not** in the list, so a change to this feature's
rules alone does not move the host/client build id. `lib/index.js` is hashed,
which is why the id moved in this run, but future edits to the store or the
domain value objects will be invisible to the handshake the run relies on.

---

## NITS

- **N1 — spec field name mismatch.** Context spec row 14 binds
  `context.lazySummary.identifierMode` (`12L4-0` cell), the implementation stores
  and renders `identifiers` (`context-settings.ts:53`, `SettingsPages.ts:60`).
  Pick one and make the board/code agree.
- **N2 — Roles field targets.** None of the Roles binding-table fields is the
  field written (`dsh.agents.<role>.model`/`.fallbacks[]`/`.enabled`,
  `dsh.advisor.parent`, `policy.roles.<role>.floorTps` vs
  `settings.roles.<role>.*`). `policy.roles` does not exist (`policy.ts:26-30`).
  Even if Erik accepts the settings-document resolution for Context, the Roles
  column needs the same explicit decision recorded.
- **N3 — Advisor acceptance copy.** R-25-05 #2 asks for "spawned on demand" and a
  model row that "states strong". The implementation has the called-by row
  (`SettingsPages.ts:71`, hard-coded "Controller", not read from
  `roles.advisor.parent`) but no "spawned on demand" and no
  "strong — the best you have" text, both of which are on `10H6-0`.
- **N4 — Context model select values.** The board shows "the agent's own model";
  the page shows the raw token `agent` (`SettingsPages.ts:57`).
- **N5 — Fallback slot count.** Three fixed slots per role
  (`SettingsPages.ts:72-74`) vs the board's L1=2, L2=2, L3=1, Advisor=1 rows plus
  "+ add fallback".
- **N6 — Slider keys.** Roles spec card 07: shift steps 10. Native
  `input[type=range]` gives step 1 and Home/End but no shift modifier.
- **N7 — HEAD returns a JSON body** (`index.js:812-815`).
- **N8 — `parseInt` accepts "1junk"** (`settings-route.js:10`).
- **N9 — `expectedRev` is sent in both the body and If-Match**
  (`SettingsPages.ts:153-154`); the route ignores the body copy.
- **N10 — two blank lines** at `index.js:838-839`.

---

## Requirement coverage (my assessment against the spec boards)

| Req | Verdict | Evidence |
|---|---|---|
| R-25-01 tool subset | **not met** | switch row ✓ (`SettingsPages.ts:43`); Edit subset inert (`:44,265-267`); no chips row (board `10H7-0`); note keeps the measured figures ✓ (`:45`) |
| R-25-02 prune at append | **partial** | all six controls present and validated (`context-settings.ts:92-94`); none of them reach the pruner (B2) |
| R-25-03 lazy summary + no-telemetry | **not met** | rows present; reserve cap dead (S6); no-telemetry state absent (S1) |
| R-25-04 L1/L2/L3, fallbacks, floor | **partial** | rows present; L1/L2 no switch ✓; add fallback inert (B5); empty slots never block (B6) |
| R-25-05 Advisor | **partial** | titled outside the levels ✓ (`:83`), off by default ✓ (`roles.ts:47`), own fallbacks/floor ✓, called-by ✓; "spawned on demand"/"strong" missing (N3) |
| R-25-06 tokens / 620px / no header | **not covered** | no test (run.json says uncovered); gate omits the page (S11); page uses raw colours |
| R-25-07 states + If-Match | **not met** | If-Match header ✓ and missing-If-Match 400 ✓ at route level (`settings-route.test.js:35-40`); off/saving not implemented (S1,S2); 409/400 client parsing broken (B4); Reset after conflict broken (B4) |

---

## TDD honesty

- **What is honest:** the domain validators are genuinely behavioural
  (`context-settings.test.ts:34-65` exercises boundaries and defaults;
  `roles.test.ts:36-66` exercises duplicates, floor bounds, always-on and the
  catalogue parameter). The route tests cover the 409 current-document shape, the
  missing If-Match 400 and the field-naming 400 (`settings-route.test.js:27-49`).
  `evidence.test.js:612-629` updates the exact route/message list rather than
  widening it — legitimate.
- **What restates constants:** `context-settings.test.ts:28-32` and
  `roles.test.ts:14-20` compare defaults to the same literals; acceptable as a
  pin, not as behaviour.
- **What is untested despite the plan:**
  - reserve cap end to end — tested in isolation only (S6);
  - Advisor parent — only asserted as a default (`roles.test.ts:31-34`); no write
    refuses `parent !== "l1"` on the shipped path (B3);
  - the 409 path as a client behaviour — the test injects a synthetic message
    (B4); no `SaveSettings` test at all (B7);
  - missing If-Match over HTTP — only the pure handler is tested, not
    `index.js:829`;
  - empty fallback slot, "warn when write/edit is excluded", saving/off states
    (B6, S1, S2, S7).
- **Closest thing to weakening a gate:** `SettingsPages.test.ts:101` constructs
  `SaveFailed` with a `current` the real command cannot derive from the route
  response, so the 409 test validates the reducer's assumption instead of the
  integration. Combined with the absence of a Scene test, the suite certifies a
  component that never mounts.
- **Two-worlds duplication:** documented, but the stated mitigation is not a
  mechanism; the two sides have already drifted and there is no shared parity
  test. The JS side should at minimum decode the same structure (or share a
  generated schema) and a parity test should import both defaults and both
  validators.

## Test hygiene / CI

- No test touches the network, the clock, a live DSH instance or a browser: the
  new suites use `node:test` + Effect `Story` only (`SettingsPages.test.ts:76-105`),
  and the route/store tests are pure functions. They passed in one clean run in
  this checkout and will pass on a clean machine with Node ≥ 24
  (`package.json:8,16`). The 2 skipped tests are pre-existing.
- Note the irony: the suite is hermetic precisely because nothing integrates the
  client mount or the HTTP handler, which is where every blocking defect lives.

## What I verified positively

- Domain factories and defaults match the approved pages (11 tools,
  20000/10000/4000, 4096 reserve, 35/45/40/30 tps, Advisor off, parent l1) on both
  sides.
- Switches are labelled row values, never header controls
  (`SettingsPages.ts:231-239`); L1/L2 carry no switch (`:69` +
  `roles.ts:51-53`); `aria-pressed` is present on switches and tabs
  (`:234,289`); every control is a native focusable element and has an
  `aria-label` (`:243,251,259`).
- The route's If-Match guard, 409 payload and 400 field semantics are correct at
  the handler level; the Connection tab would keep the existing S5 settings
  because `SettingsStub` is intact (which is also B1).
- Both tsconfigs are clean and the full suite is green (re-run above).

---

VERDICT: CHANGES REQUESTED
