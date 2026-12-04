# d36-probe handoff (Run 36 slice 2b, speed probe) — STOPPED per order

## Files touched
- packages/plugin/lib/telemetry.test.js — ONE edit applied: import line replaced to add BELOW_FLOOR_REPROBE_MS, createSpeedProbe, PROBE_MAX_TOKENS, PROBE_PROMPT, PROBE_TIMEOUT_MS, SPEED_SAMPLE_TTL_MS from ./telemetry.js. These exports DO NOT exist yet, so telemetry.test.js now fails to import (all its tests error). Either revert that import to the original single-symbol import or land the GREEN implementation before running the suite.

## Nothing else touched
- telemetry.js: UNCHANGED (no createSpeedProbe yet). engine-adapter.js/.test.js: UNCHANGED. No tests run (no RED confirmed, no GREEN). No commits.

## Design agreed from run.json/plan.md (for whoever resumes)
- telemetry.js adds: SPEED_SAMPLE_TTL_MS=15*60*1000, BELOW_FLOOR_REPROBE_MS=10*60*1000, PROBE_MAX_TOKENS=8, PROBE_PROMPT (tiny), PROBE_TIMEOUT_MS (bounded); createSpeedProbe({generate: async({model, signal})->tps, now?=Date.now ms, ttlMs?, reprobeMs?, logger?}) -> {sampleFor, speedFor(modelId, liveTps)->{tps, source: measured|probe|unknown}, sweep(modelIds, opts?), reprobeDue(floors), lastSample(modelId)}.
- Rules: sweep probes SEQUENTIALLY only models lacking a fresh sample; failure records error, KEEPS previous sample, leaves model unknown, never throws, never blocks. sampleFor: expired (now-at>ttl) or never-probed or tps null -> null (expired = UNKNOWN, cannot skip; DEC-36-07). speedFor: finite liveTps wins (measured) > fresh probe sample > unknown; live traffic refreshes TTL. reprobeDue(floors): latest sample tps < max(floors) AND last probe >= reprobeMs ago; lastSample ignores freshness. No sticky penalty. Caller (index.js) passes ONLY local model ids; probe never contacts remote.
- engine-adapter.js needs NO change: prepareCall(provider, model).stream({messages, maxTokens, signal}) already exists and emits a usage chunk with outputTokens — index.js can wire generate as: prepareCall("engine", id).stream({maxTokens: PROBE_MAX_TOKENS, signal}) , measure elapsed between chunks, tps = outputTokens/elapsedSeconds.
- index.js must pass to createSpeedProbe: { generate wired to engineAdapter.prepareCall, now: () => Date.now(), logger } and call sweep() at boot + catalogue change only — never inside decide()/route-application.
- Red tests to write (planned, not written): constants; sweep probes unsampled models sequentially; probe failure records error + keeps prior sample + never throws; sample carries timestamp and expires after ttlMs -> sampleFor null -> unknown; speedFor prefers measured > probe > unknown; traffic refresh renews TTL; reprobeDue lists below-floor models past 10-min cadence; empty sweep runs no probes.
