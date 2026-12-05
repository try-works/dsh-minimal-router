# Run 25 — R1a addendum: can the plugin write the DSH agent profile?

Analyst: profile-analyst (subagent of lead). Scope: analysis only, no code changed, no UI harness run.
Question: **how can this plugin write the DSH agent profile so that per-role model, fallbacks,
enabled and per-role floors take effect on spawning and routing?**

Installed harness under analysis: `@deepseek-ai/* 0.2.2-rc.5` inside
`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar` (verified: `app.asar!/dsh/package.json`).
The repo cites the same version (`packages/plugin/lib/route-application.js:3-9`). Active profile:
`~/.dsh/profiles/desktop/` (`cordis.yml` is `[]`, `cordis.patch.yml` is the user layer).

---

## VERDICT (read this first)

1. **`dsh.agents.<role>.model`, `dsh.agents.<role>.fallbacks[]`, `dsh.agents.<role>.enabled` and
   `dsh.advisor.parent` do not exist in DSH.** `LC_ALL=C grep -a -c 'dsh[.]agents'` over the whole
   210 MB `app.asar` returns **0**; the same for `dsh[.]advisor`. The installed docs
   (`app.asar!/dsh/node_modules/@deepseek-ai/dsh/docs/**`) have no role, level, agent-profile or
   per-level model concept. There is **no agent-profile document** (no JSON/YAML file, no cordis
   service) keyed by role. The spec board 12L3-0 binding table names a schema this harness does not
   have, so it cannot be implemented literally — it has to be **re-bound to real targets**.
2. **Per-role model, enabled and floor can take effect today without any profile write.** The router
   already selects a model per agent per step (`agent.model.select`), for subagents as well as main
   sessions, and it receives the child agent at the hook. A role is derivable from
   `session.header.delegationDepth` (0 = L1, 1 = L2/advisor, 2 = L3). Floors and the role model are
   router policy, not DSH profile state.
3. **Supported profile-write paths do exist**, but none is role-keyed:
   `ctx.settings.update/replace/mutate(ns, ...)` (volatile fields of one profile row, revision-checked,
   live) delegates to `ctx.configEditor.edit(entry, change)` (whole row config, atomic, live), which
   writes the profile patch `~/.dsh/profiles/<name>/cordis.patch.yml`.
   The only facts worth writing there for this feature are `agent-default-model`
   (`provider/model`, volatile), `subagent` (`maxDepth`, volatile) and the plugin's **own** `router`
   row. Writing another plugin's row (`tool-subagent.agentOptions`) is possible but **unsafe**
   (sections 2.6 and 7) — it sets ONE route for ALL children and freezes that row's ordinary fields.
4. **Recommendation: implement roles as router state plus runtime selection now; do not write the
   profile in this run.** Amend the binding table on 12L3-0 (Owner-owned) to the real targets and carry
   an optional, narrow profile mirror (own row / `agent-default-model`) as a second run with a decision.
   Fallbacks need their own decision because DSH has no fallback chain at all.

---

## 1. How DSH really represents agent configuration

| Question | Answer (evidence) |
|---|---|
| What is "the agent profile"? | A **cordis profile**: an entry list composed from bundle patches plus `~/.dsh/profiles/<name>/cordis.patch.yml`. `cordis.yml` is `[]`; the user layer is the patch (`desktop/cordis.yml:1-4`, `desktop/cordis.patch.yml:1-3`). |
| Where is it persisted? | Plain YAML at `<profile>/cordis.patch.yml`; bundle defaults come from each package's `dsh.bundle.patch` (`app.asar!/dsh/node_modules/@deepseek-ai/dsh-base/cordis.patch.yml:1-15`). No JSON store, no DB. |
| What carries the **model** of a top-level agent? | The `agent-default-model` row (`provider/model/reasoningEffort`, **volatile**): `dsh-base/cordis.patch.yml:88-94`; consumed live by `dsh-api-session-controller/src/agent.ts:453-461` and `dsh-headless/src/index.ts:327`. |
| What carries a **child's** model? | Nothing per role. At spawn: `tool-subagent` config `agentOptions` (`dsh-tool-subagent/src/index.ts:45-102`) merged over the parent route in `resolveChildAgentOptions` (`dsh-subagent/src/child-agent.ts:98-119`), stamped with depth at `:114`, then `agents.create({agentOptions})` (`dsh-subagent/src/manager.ts:337-397`). |
| What carries **depth**? | The `subagent` row `maxDepth` (**volatile**, default 1) — `dsh-subagent/src/index.ts:186-198`, resolved by `resolveMaxDepth` at `:239-245`; `tool-subagent` may override it per instance (`index.ts:70-80`). The child's depth is persisted in the session header `delegationDepth` (`dsh-session/src/types.ts:104-140`) and read by `delegationDepthOf` (`dsh-subagent/src/depth.ts:28-36`). |
| What carries **presets**? | The `agent-preset-registry` row `default` and the user's `selectedDefault` (`dsh-web-app/cordis.patch.yml:616-620`; this profile overrides to `ptc`). A preset is a **plugin composition**, not model config: "The registry writes no declarations" (`dsh-agent-preset-registry/README.md:44-48`). |
| What carries an **allowlist** for child models? | The `subagent-model-selection-settings` row (`enabled` plus `allowedModels[]`, both **volatile**) — `dsh-tool-subagent/src/model-selection-settings.ts:26-48`; the policy is appended to the child session as `subagent/model-selection-policy` (`:57-74`) and enforced in `assertAllowedModelSelection` (`model-selection.ts:136-150`). Its entries are absolute `{provider, model}` routes. |
| Is there a per-level or per-role model? | **No.** No role, level, agent-profile, advisor or per-depth model anywhere (0 grep hits; absent from `docs/subsystems/subagent.md`, `docs/config-catalog.md`, `docs/tool-catalog.md`). |
| What reads the profile when a subagent is spawned? | `tool-subagent.execute` calls `requestedAgentOptions(config.agentOptions, request, ...)` (`dsh-tool-subagent/src/index.ts:291-324`) then `ctx.subagents.startActivation` (`:326-333`), which reaches `manager.startLocalNamed`: `resolveChildDepth` and `resolveChildAgentOptions` (`dsh-subagent/src/manager.ts:337-343`), then `ctx.agents.create` (`:392-397`). The parent's **request header** is the base route (`child-agent.ts:68-85`). |
| Where can a model still change after spawn? | `agent.model.select({provider, model, reasoningEffort?})` appends `model/selection` (`dsh-agent/src/model-selection.ts:112-115`, projected at `:72-90`). The last hook before the step's selection is fixed is `agent/inbox/claimed`: `dsh-agent-loop/src/agent.ts:293-294` claims then reads `model.current()`; the event is emitted synchronously inside `claim` (`dsh-agent-loop/src/inbox.ts:108-113`). `agent/pre-step` (`agent.ts:302-303`) is already too late, exactly as the router documents (`packages/plugin/lib/route-application.js:11-26`). |

---
## 2. Can a cordis plugin write that profile? Yes — three supported paths, none role-keyed

### 2.1 `ctx.configEditor.edit(entry, change)` — the primitive (`dsh-config-editor`)

Source: `app.asar!/dsh/node_modules/@deepseek-ai/dsh-config-editor/src/index.ts`.

- API: `async edit(entry, change: (current, inherited) => Record<string, unknown>): Promise<void>` (`:87-153`).
- Addressable rows: `entries()` returns active Loader entries whose parent is the root `include` and whose
  profile id is **unique** (`:39-44`). So `tool-subagent`, `subagent`, `agent-default-model` and
  `router` are addressable; anything inside a nested Include is not (`dsh-settings/README.md:73`).
- Target file: `this.ownerContext.profileContext.patchPath` (`:34`) = `~/.dsh/profiles/<name>/cordis.patch.yml`.
- Ordering and safety: `withFileLock(<profile>/package.json)` (`:93`), reconcile external edits
  (`:95-97`), `fiber.resolveConfig(next)` validates the **complete** candidate against the plugin's
  Config schema **before** disk (`:103`), re-derive and compare, refuse when a home patch or command-line
  overlay would win (`:134-140`), `writeFileAtomic(path, ..., {mode:0o600})` (`:141`), then
  `reconcileProfilePatches(root, patches, 'dsh', [id])` (`:143`) which hot-applies through Loader. A
  failed reconcile restores the prior document and patches (`:145-147`). HMR exclusive lock (`:151-152`).
- Atomicity: `dsh-atomic-write/src/index.ts:1-15,66-80` — temp sibling plus `rename`, so readers see old
  or new; **"Crash durability (fsync) is out of scope"**.
- Shipped precedent for a plugin writing its own row: `agent-default-model.saveSelection`
  (`dsh-agent-default-model/src/index.ts:82-94`) calls `editor.edit(this.ownerContext.fiber.entry, () => config)`
  and serializes saves in submission order.

### 2.2 `ctx.settings` — volatile fields, revision-checked (`dsh-settings`)

Source: `app.asar!/dsh/node_modules/@deepseek-ai/dsh-settings/src/index.ts`.

- `configure({auto:false}, fiber)` (`:266`) lets a plugin that ships its own page opt out of the
  generated Settings form (`dsh-settings/README.md:39`).
- `describe()` returns descriptors with a `revision` (`:302-330`); `update(ns, patch, expectedRevision)`
  (`:348`), `replace` (`:358`), `mutate(ns, ops, expectedRevision)` (`:368`).
- `write()` (`:378-424`): the namespace **is a profile entry id** (`:383`); only `.volatile()` paths may
  be written (`:386-389,400-410`); a stale revision throws `SettingsConflictError` with
  `code = 'SETTINGS_CONFLICT'` (`:45-60,394-396`); persistence is delegated to `configEditor.edit`
  (`:391-422`), i.e. section 2.1. There is **no ownership check**: any plugin holding the `settings`
  reference can rewrite the volatile fields of any unique profile entry.
- Docs: `dsh/docs/subsystems/settings.md:27-71` (service) and `:75-129` (`ctx.settingsController` remote
  surface, `settings/conflict` versus `settings/rejected`).

### 2.3 `plugin_manager` (tool and Web Plugins page) — enable or disable rows, bundles

`dsh-plugin-manager/README.md`: toggles `disabled` in the last matching override in `cordis.patch.yml`
(or appends one), changes `package.json dsh.profile.bundles`, and needs `danger-full-access` or
approval per call. "With HMR enabled in YAML, configuration changes apply immediately; without HMR, the
running composition remains until restart." It **cannot** set arbitrary config values and cannot insert
a role mapping.

### 2.4 Bundle inserts — the static, supported way for a bundle to contribute rows

`dsh-base/cordis.patch.yml:15-16` is one `insert:` of every core row; this plugin already uses that
(`packages/plugin/cordis.patch.yml:1-12`). A bundle may insert extra rows with their own config, for
example a second `@deepseek-ai/dsh-tool-subagent` instance with a distinct `toolName` and
`agentOptions` (`dsh-tool-subagent/src/index.ts:45-102`; base already loads two instances:
`dsh-base/cordis.patch.yml:391-405`). Those rows then accept user overrides through 2.1 and 2.2.

### 2.5 Hot reload versus restart

- Profile config and volatile settings: **live**. `hmr` is mounted by default in every base-backed
  profile with a profileContext (`dsh-base/cordis.patch.yml:27-32`) and `configEditor.edit` reconciles
  the entry directly. No restart.
- Host or module code and bundle additions: **restart** (HMR "module roots are opt-in"). Changing
  `package.json` bundles also implies an install step.
- The router's own `settings-pages.json` is read **once at boot** (`packages/plugin/lib/index.js:90`),
  the same defect the reviewer already recorded for the pruner budget (SF-1, `review/reviewer.md:154-160`).

### 2.6 What a wrong write can corrupt

1. **Freezing another plugin's row.** "A complete config override preserves ordinary fields but pins
   their current raw values at the profile layer" (`config-editor/README.md:68`). Writing
   `tool-subagent.agentOptions` also pins `provider` and `toolName`; a later DSH release that renames or
   removes a field makes the row fail to load, and a failed `tool-subagent` row means **no `subagent`
   tool at all**.
2. **Schema drift surfaces at boot, not at write time.** Validation happens when writing (`:103`); a
   future schema change is only detected at load, where the profile degrades.
3. **Silent refusals** (not corruption, but confusing): home patch or CLI precedence (`:134-140`),
   "Configuration entry changed during reload" (`:97`), "no longer active" (`:102`).
4. **A hand edit racing the writer.** The lock is `<profile>/package.json.lock` for DSH writers; a user's
   editor does not take it. A hand edit inside the reconcile-to-rename window is lost.
5. **Crash mid-write** loses fsync durability (the temp is complete and the rename atomic, but not fsynced).
6. **Two writers of one fact** — see section 7 (the `policy.mainModel` versus `agent-default-model` twin).

---
## 3. What the router does per request, and the smallest per-role shape change

### Today (all in the repo)

- Policy runtime: `createRouterRuntime` with `initialPolicy()` = `{subagentScope, mainScope, floorTps,
  mainModel, advisoryModel, rev}` (`packages/plugin/lib/host.js:18-25`). Writes are If-Match on `rev` and
  **closed** to unknown keys via `PATCH_KEYS` (`:15, :108-143`); `floorTps` is validated 0..100
  (`:119-121`). The policy is **in memory only** — there is no persisted policy store (R-23-05,
  `:56-59`; the config seed is in `index.js:55-59`).
- Decision: `decide(policy, telemetry)` — scope, residency, headroom, **floor**, fallback
  (`packages/plugin/lib/routing.js:63-119`). The floor gate reads exactly one number:
  `observedTps < policy.floorTps` (`:100`), and both decision builders copy `policy.floorTps` into the
  decision and therefore the ledger row (`:46, :58`).
- Scope view: `policyForScope(policy, scope)` maps main to `mainScope` (`:121-122`).
- Guard: `isPolicy()` (`:151-159`) requires `subagentScope`, `mainModel`, a finite numeric `floorTps`
  and a finite numeric `rev`. **A policy field this guard does not expect makes every route silently
  degrade to the remote fallback** (`route-application.js:228-236,238-245`).
- Application: `createRouteApplication` (`route-application.js:185-642`). Role-relevant seams:
  `isSubagent(agent)` (`:221`), `policyForAgent` (`:225-226`, *the seam*), `decisionSync`
  (`:255-265`), `decisionFresh` (`:267-297`), `decisionForCache` (`:299-321`), `attemptSelect`
  which calls `agent.model.select(route)` (`:328-346`), and `handleClaimed` (`:465-509`).
- Host wiring: `inject = ["tools","agents","llm"]` (`index.js:47`); `readPolicy: runtime.get`
  (`:355`); `isRouted` lets a child inherit the parent's routing opt-in (`:364-369`), so **children are
  already routed and already receive `agent.model.select`**. Hooks are registered at `:935-942`; the
  durable roles document is the Router Settings store (`index.js:83-92`, `settings-store.js:33-49,304-336`).

### Smallest shape change that adds `roles.<role>.floorTps` without breaking the global floor

```
+ routing.js
    export const roleOf = (agent) =>                     // header-only, survives restart
      depth === 2 ? "l3"
      : depth === 1 ? (advisorMarker(agent) ? "advisor" : "l2")
      : "l1"
    export const policyForRole = (policy, chain, role) => chain?.[role]
      ? { ...policy, floorTps: chain[role].floorTps, role }
      : { ...policy, role }                              // no chain -> the single global floor
+ route-application.js
    policyForAgent(policy, agent) also applies policyForRole after policyForScope,
    at the same three decision sites; carry role into buildDecisionRow
+ host.js
    add "role" to the optional-string list in validateRow; add role to the router_ledger schema
    NO change to PATCH_KEYS, initialPolicy or isPolicy   <- this is the point
```

Why this is the smallest safe change: `decide()` is untouched (it already copies `policy.floorTps`),
`isPolicy()` is untouched (roles never enter the policy object, so the fall-back-everything trap is not
reachable), and the main session keeps the global floor because `policyForRole` passes the policy through
verbatim when no chain exists.

The spec's `policy.roles.<role>.floorTps` is therefore satisfied as a **derived policy view**, not a
stored policy field: the policy has no persisted store, so a stored `policy.roles` would evaporate on
restart while the roles document (`settings-pages.json`) is the durable thing.

---

## 4. Minimal design

### 4.1 Settings document (durable, already exists) — `packages/plugin/lib/settings-store.js`

- Keep `roles.<role>.{model, fallbacks[], enabled, floorTps}` and `roles.advisor.parent` as the single
  durable source (`:31-49`, validation `:145-163, :210-239`).
- Add **no** policy fragment for floors. Add a host-derived, read-only route view per role model so the
  page can say "applies as provider/model" or show a field error instead of a silent no-op (the same
  pattern as the existing host-derived `windowTokens`, `:46-49, :308-312`).
- Make persistence honest: `createSettingsStore` gains an injected `persist(document)`; state commits
  **only after** `persist` resolves, and a rejection returns `{ok:false, invalid:true, field:"storage",
  message}` with `rev` unchanged. Today the handler answers 200 and then swallows the disk error
  (`index.js:853-865`), so "Saved" can be a lie.

### 4.2 Host (`packages/plugin/lib/index.js`)

- `readRoles = () => settingsStore.get().roles`, passed into `createRouteApplication`
  (`index.js:353-370`) as a **live read**, not a boot snapshot (the SF-1 lesson).
- L3 off: register a `tools/pre-execute` waterfall (`dsh/docs/subsystems/tools.md:829-844`) that denies
  a `subagent` or `subagent_fork` call whose child depth would be 2 while `roles.l3.enabled` is false,
  returning a typed `deny` naming the setting. That keeps the decision in router state, is live, and
  needs no profile write. (Contrast: writing `subagent.maxDepth = 1` is possible and volatile, but it is
  global, silent, and a profile write.)
- No profile writer in this run. If one is approved later, it enters through
  `ctx.inject(['settings'], child => ...)` (`dsh-settings/README.md:39`, `dsh-agent-default-model/src/index.ts:60`).

### 4.3 Routing (`routing.js` and `route-application.js`)

- `roleOf(agent)` from `session.header.delegationDepth` (durable, survives resume:
  `dsh-subagent/src/depth.ts:28-36`), with the advisor marker from `session.header.agentPreset`
  (durable: `dsh-session/src/types.ts:104-140`) or, when the controller spawns without a preset, from the
  subagent identity projection label (`dsh-subagent/src/projection.ts:110-181`).
- `policyForRole` as in section 3; carry `role` in the decision and the ledger row.
- Role model: resolve `roles.<role>.model` (a bare id) to a DSH route with the catalogue the host already
  keeps (`index.js:228-346`, `ctx.llm.listProviders/listModels`). Ordered `fallbacks` are tried when the
  primary cannot be resolved to a reachable route, recording `gate:"fallback"` with an explicit reason
  that is never conflated with the existing remote-fallback gate. Ambiguous or unreachable means keep the
  policy route and surface a field error, never a guess.
- `attemptSelect` is already the applier (`route-application.js:328-346`); nothing new is needed to
  reach a child.

### 4.4 UI (`packages/ui/src/SettingsPages.ts`)

- Rows stay as they are (`:78-106`); add a per-role "applies as" line from the host-derived route view,
  and a "reaches" note when a model is not reachable. This also closes reviewer BLK-2: the catalogue is
  never supplied today, although `settings-store.js:229-236` supports it and `SettingsPages.ts:102` is a
  hard-coded list.
- The Save command (`:194-219`) already keeps the draft on a failed save; add the `storage` field to the
  issue rows and a Scene test asserting the document stays dirty.
- No new page, no new tab, nothing in the sidebar.

---
## 5. TDD plan (named tests first)

Host and domain (repo convention: `node --experimental-strip-types --test`):

1. **`routing.test.js` — "a role floor replaces the global floor at the floor gate"**
   red: policy floor 50, chain l2 floor 35, telemetry 40 tps, so `decide(policyForRole(...))` is local
   and `decision.floorTps === 35` with 35 in the reason. Then 30 tps means remote with gate `floor`.
2. **`routing.test.js` — "no role chain keeps the single global floor"** (main-session regression):
   `policyForRole(policy, undefined, "l1")` is the policy verbatim, `floorTps` unchanged, `isPolicy` true.
3. **`routing.test.js` — "isPolicy never rejects a role-scoped view"** (the fall-back-everything trap).
4. **`route-application.test.js` — "a depth-1 child decides on L2, a depth-2 child on L3"** using fake
   agents whose `session.header.delegationDepth` is set; assert the applied `agent.model.select` route
   and the row's `role`.
5. **`route-application.test.js` — "roles are read live"**: change the store between two turns and assert
   the second turn uses the new floor (the SF-1 boot-snapshot bug, asserted as a test).
6. **`role-route.test.js` (new) — "a role model resolves through the catalogue"**, **"an unknown role
   model is a field error, not a silent no-op"**, **"fallbacks are tried in order, primary first"**.
7. **`delegation-gate.test.js` (new) — "l3 off denies a depth-2 delegation with a typed code"** and
   **"l1 and l2 can never be disabled"** (reuses the store rule at `settings-store.test.js:26`).
8. **`settings-store.test.js` — "a failed persist keeps the document dirty and returns a field error"**:
   an injected `persist` throws, so the result is `{ok:false, field:"storage"}`, `rev` is unchanged and
   `get()` is unchanged.
9. **`settings-route.test.js` — "a failed persist answers 500 with field storage, not 200"** and
   **"a stale If-Match is a 409 carrying current"** (the existing 409 test stays green).
10. **`SettingsPages.test.ts` and `.scene.test.ts` — "each role row states its real target"**,
    **"a model missing from the catalogue blocks Save with roles.<role>.model"**, **"a storage failure
    leaves the draft dirty"**.
11. **Profile-write tests, only if the section 7 decision says yes** (`profile-write.test.js`):
    "writes only the router's own row", "a stale revision is a conflict", "a home-patch override is
    refused with a field error", "an unaddressable entry is refused before any disk write".

Per-cycle verification: the two `tsc` projects (`tsconfig.json`, `tsconfig.test.json`) and the full
`node:test` run; the two UI assertions also need a DevTools dispatch in S6, not here.

---

## 6. Ordered tasks (rough size: S is half a day or less, M about a day, L more than a day)

| # | Task | Size | Depends on |
|---|---|---|---|
| T1 | `roleOf` plus `policyForRole` plus live `readRoles` through the three decision sites; tests 1-5 | S | — |
| T2 | `role` on the decision and the ledger row; `host.js` validateRow and schema; test in `routing.test.js` | S | T1 |
| T3 | Role-model route resolution through the catalogue plus ordered fallbacks; test 6 | M | T1 |
| T4 | L3-off delegation gate through `tools/pre-execute`; test 7 | M | T1 |
| T5 | Honest persistence (persist then commit) plus the storage field; tests 8-9 | S | — |
| T6 | UI: per-role applies-as and reaches rows, catalogue wiring (BLK-2), dirty on storage failure; test 10 | M | T3, T5 |
| T7 | Docs and spec re-binding: amend the 12L3-0 binding table, note it in `docs/DSH-UI.md`, record followUps | S | Owner approval |
| T8 | *(deferred)* profile mirror: own `router` row with volatile `roles`, or an `agent-default-model` L1 mirror, or `subagent.maxDepth`; tests 11 | L | decision |

T1 and T2 alone make per-role floors real. T3 and T4 make model, fallback and enabled real. T8 is the
only task that writes the DSH profile, and it is separable.

---

## 7. RISK and VERDICT

### Risks of writing the profile

| Risk | Severity | Why |
|---|---|---|
| Pinning another plugin's row | **high** | `config-editor/README.md:68`; a pinned `tool-subagent` row can stop loading after an upgrade and **removes the `subagent` tool** |
| Two writers for the main model | **high** | `policy.mainModel` (`host.js:18-25`) and `agent-default-model` are the same fact; Run 23 exists because two copies drifted (`packages/domain/src/policy.ts:13-18`) |
| Per-role semantics do not exist | **high** | `agentOptions` is one route for **all** children; a role-keyed write has no target |
| A hand edit racing the writer | medium | the lock covers DSH writers only (`dsh-atomic-write` README) and there is no fsync (`config-editor:141`) |
| Silent refusal | medium | a home or CLI override (`:134-140`) arrives as an exception the page must translate |
| Migration | medium | existing profiles have no such rows; the roles document would need a format or rev bump and `loadSettingsOr` defaults (`settings-store.js:249-258`) |
| Restart | low | volatile config is live; only code and bundle changes restart |
| Concurrent instances | medium | `settings-pages.json` has no cross-process lock and `rev` is per process (`index.js:83-92`) |

### Verdict

- **Safe to implement now, with no profile write: T1, T2, T5, T7.** Per-role floors as a derived policy
  view are a small change in three files; they cannot break the global floor and cannot trip `isPolicy`.
  T5 fixes a real "Saved" lie.
- **Safe with one more decision inside this run: T3, T4, T6.** They need explicit choices: the role
  identity of the advisor, and whether "L3 off" is a denied delegation or a global `maxDepth` write.
  Both mechanisms are live and router-owned, and neither touches another plugin's row.
- **Unsafe and not implementable as specified: the literal `dsh.agents.<role>.*` and `dsh.advisor.parent`
  binding.** There is no such schema in DSH 0.2.2-rc.5 (0 grep hits), so implementing it would mean
  inventing keys DSH ignores and calling that "the profile". Spec board 12L3-0 has to be amended to the
  real targets below, by Owner, before this is claimed as done.
- **Needs a different shape, defer with a decision (T8):** DSH-visible persistence of role choices. The
  honest options are (a) the plugin's **own** `router` row with a Schemastery Config exposing volatile
  `roles` — durable in the profile, revision-checked, hot, and pinning no foreign field; (b) a narrow
  mirror to `agent-default-model` for L1 only, and only if the router stops writing the same model through
  `policy.mainModel` for main sessions; or (c) nothing, keep `settings-pages.json`. Recommendation: (c)
  now, (a) as the next run if DSH-visible persistence is required. **Fallbacks** must be specified as a
  router decision chain, because DSH has no fallback list, and must be named distinctly from the existing
  remote-fallback gate.

### Proposed binding-table correction (for 12L3-0, Owner-owned)

| Page control | Real target | Mechanism |
|---|---|---|
| `roles.<role>.model` | Router Settings document, applied as the agent's selection | `agent.model.select` at `agent/inbox/claimed` (`dsh-agent-loop/src/agent.ts:293-294`) |
| `roles.<role>.fallbacks[]` | Router decision chain (not a DSH concept) | ordered route resolution in `routing.js` |
| `roles.<role>.enabled` | Delegation gate for L3; always on for L1 and L2 | `tools/pre-execute` deny, or the volatile `subagent.maxDepth` |
| `roles.<role>.floorTps` | Derived policy view | `policyForRole` into the `decide()` floor gate |
| `roles.advisor.parent` | The top-level (L1) agent | `delegationDepth === 0` |
| *(optional profile effect)* L1 root model | `agent-default-model` row (volatile) | `ctx.settings.update('agent-default-model', {provider, model}, rev)` |
| *(optional profile effect)* maximum depth | `subagent` row `maxDepth` (volatile) | `ctx.settings.update('subagent', {maxDepth}, rev)` |

---

## Appendix — reproducing the evidence

The asar was read directly, because the `asar` CLI and `npx` are unavailable in this sandbox: read the
header size at offset 4, find the first `{"files"` marker, read the uint32 immediately before it as the
JSON length, then slice every file at `base + entry.offset`. The extracted tree used here is
`/tmp/dshx/dsh/node_modules/@deepseek-ai/**`. Paths in this document are written as
`app.asar!/dsh/node_modules/@deepseek-ai/<pkg>/<file>:<line>` so they stay reproducible after any
extraction. Negative results:

```
LC_ALL=C grep -a -c 'dsh[.]agents'  "...app.asar"  ->  0
LC_ALL=C grep -a -c 'dsh[.]advisor' "...app.asar"  ->  0
```

Repo facts re-read for this analysis: `packages/plugin/lib/{host,routing,route-application,index,settings-store,settings-route}.js`,
`packages/domain/src/{policy,roles}.ts`, `packages/ui/src/SettingsPages.ts`, `packages/plugin/cordis.patch.yml`,
`runs/25-context-page/review/reviewer.md` (BLK-3), `runs/25-context-page/run.json` (R-25-04 and R-25-05),
and `~/.dsh/profiles/desktop/{cordis.yml,cordis.patch.yml,package.json}`.
