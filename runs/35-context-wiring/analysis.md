# Run 35 · S2A Analysis — wiring the Context page to the runtime

Analysis only; no code changed. DSH sources cited as `<dsh>/…` = /Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai.
Page document on this machine: /Users/erik/.dsh/storages/dsh-local-router/settings-pages.json — prune enabled:true, mode:"reference", trigger:"auto"; toolSubset enabled:true, 11 tools; lazySummary enabled:true, model:"agent".

## 1. Where the pruner reads its configuration today

- Built once at plugin apply: index.js:1448 reads `settingsStore.get().context` via `budgetFromContext`, 1449-1463 resolves the budget, 1464-1475 constructs the pruner; it is never rebuilt (1464), so even a saved edit of the four numbers it reads needs a restart.
- Keys honoured: trimAbove→maxChars, keepHead→headChars, keepTail→tailChars, spill (settings-store.js:374-382; consumed index.js:1458-1462, spill gate 1473). config.prune is the fallback only when the fragment is unusable (index.js:1449-1457).
- Not honoured: `context.prune.enabled`, `context.prune.mode`, `context.prune.trigger` — validated (settings-store.js:152-154) and persisted, read by nothing (repo grep: settings-store, SettingsPages.ts, domain context-settings.ts, bundled client only).
- Where they would have to be read: `enabled` gating the hook/apply (index.js:1515-1541, 1522); `mode` at index.js:1465 (today `pruneConfig.mode`); `trigger` has no consumer and no DSH event to bind — the only trigger that exists is per-result size (tool-result-pruner.js:165), so auto/always/off must live there.
- Vocabulary mismatch: page/domain modes are reference|summary|off (settings-store.js:27, packages/domain/src/context-settings.ts:28), the pruner's are off|reference|summarise|headTail (tool-result-pruner.js:23). "summary" is unknown to the pruner → coerced to off with a warning (tool-result-pruner.js:118-119, index.js:1476-1477).
- Absent today: the plugin bundle sets `prune.mode: off` (packages/plugin/cordis.patch.yml:8-13); no desktop-profile override exists. Effective behaviour here: mode "off", invalidMode false, and every tool result still writes an audit row `mode:"off"` with an unchanged body (index.js:1520-1523). Observed: /Users/erik/.dsh/storages/dsh-local-router/tool-results.jsonl = 29,324 rows, all `"mode":"off"`, latest 2026-12-04T13:56:02Z. So the page shows ON/reference for a pruner that is off and the audit trail records nothing; because `enabled` is unread, switching it off cannot even stop those rows.
- The page already disables prune fields when the host reports no window (SettingsPages.ts:403,545): a UI guard, not a runtime one.

## 2. Subagent tool subset: the actual hook

- Tools are decided per step: `tools.resolve({agent})` at <dsh>/dsh-agent-loop/lib/index.js:686; visibility is `ToolsService.view(scope)` at <dsh>/dsh-tools/lib/index.js:477-508 (intersects scope-chain restrictions); model-facing schemas at 589.
- Restriction API: `ToolsService.restrict({allow,deny})` at <dsh>/dsh-tools/lib/index.js:453-467 — requires a scoped context (455), throws on unknown names (465-467), forbids naming `run_code` (463).
- The subagent already calls it, but only from a saved descriptor: <dsh>/dsh-subagent/lib/index.js:342 (`childCtx.tools.restrict(composition.toolFilter)`), composition filled in the create setup at 1944/1953; toolFilter only restored from a persisted descriptor (<dsh>/dsh-subagent/lib/types/manager.js:1147).
- No spawn-time subset exists: dsh-tool-subagent rejects config toolFilter — "toolFilter is no longer supported; … select it with agentPreset" (<dsh>/dsh-tool-subagent/lib/index.js:340); tool parameters (368-409) are cwd/description/name/prompt/agent_preset(387)/provider/model/reasoning_effort only. The supported substitute is an Agent Preset — a profile-mounted plugin tree, not a runtime value.
- Hook the router can use: `agent/created`, emitted serially with {agent, source, signal} (<dsh>/dsh-agent/lib/index.js:705; semantics 596-608), where `agent.ctx` is the scoped agent context (<dsh>/dsh-agent-loop/lib/index.js:552-553). Precedent for per-created-agent plugin work: <dsh>/dsh-cua/lib/index.js:2144-2153.
- Answer: yes, a cordis plugin can filter. On `agent/created`, for `agent.session.header.origin === "subagent"` (already derived in index.js:1494-1496), call `agent.ctx.tools.restrict({allow})` with names filtered against `tools.view(agent).restrictableNames` (dsh-tools:477-508). Limits: only inherited global tools are masked; the child's own scoped registrations stay visible (dsh-tools:497-503), so "exactly those N" is not generally achievable.

## 3. What would consume the lazy-summary block

- Nothing today: `context.lazySummary` is validated (settings-store.js:160-166, 239-243), rendered (packages/ui/src/SettingsPages.ts:198-202) and persisted; no host code reads it. The pruner's summarise mode is separate and config-mode-driven (tool-result-pruner.js:195-210; injected at index.js:1469).
- The plugin's only LLM summariser is `summariseForPruner` (index.js:1386-1413): `ctx.llm.stream` pinned to `runtime.get().mainModel` (1387), maxTokens 1024. The identifier index is always applied in summarise mode (index.js:1435-1440; tool-result-pruner.js:205-209), so `identifiers: drop` has no path today.
- DSH has no per-result summarisation hook. `ctx.compaction` is a history-span engine (<dsh>/dsh-compaction/lib/index.js:169-171); dsh-compaction-basic exports only BasicCompactionEngine (lib/index.js:1044), its LLM summariser `summarizeWithLlm` is module-private (292) and its summarizationProvider/Model config is compaction-scoped (79-80); `ctx.toolResultPruner` is deterministic head/tail and model-free (<dsh>/dsh-compaction-tool-result-pruner/lib/index.js:61-70).
- Content can only be replaced pre-commit in `tools/post-execute` (<dsh>/dsh-tools/lib/pipeline.js:668-690); after `tools/result` commits there is no per-node rewrite hook.

## 4. Blunt verdict per requirement

- R-35-01: implementable here, no DSH gap. Read the document at build time, map summary→summarise (or change the page/domain vocabulary — a decision), express auto/always/off on the per-result size test, and re-read on save or the switch still needs a restart.
- R-35-02: only partly. Enforceable as a per-child restrict() at `agent/created` (global tools only, no `run_code`, unknown names throw). "The child's tool list is exactly those N" cannot be met — scoped tools survive, and the DSH-native answer is a static Agent Preset. The page's default list is also wrong: `code_run` and `list_tools` are not DSH tool names (0 occurrences in DSH; settings-store.js:22-25); the real transport is `run_code`, which restrict() forbids naming.
- R-35-03: buildable only as plugin-owned summarisation inline on `tools/post-execute` (own LLM call, own reserve/perResult accounting). No DSH summarisation hook exists to wire, and no post-commit rewrite hook outside compaction — a truly lazy summary has nowhere to land.
- R-35-04: implementable but needs a contract change: the route returns the store document only (settings-route.js:19-20, index.js:1302) and the page has no effective-state field (SettingsPages.ts:182-202). Add an `effective` fragment and render the truth; the awkward part is truthfulness while the pruner is built once at boot.
