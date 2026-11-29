# Issue — why a remote decision used deepseek-v4-pro, not the policy's main model

Investigated 2026-11-29 from a live ledger row in Erik's app. Verdict: **the router
did not pick v4-pro as a fallback. It escalated to remote (correctly) and then
kept the session's existing remote model, overriding `policy.mainModel`.**

## The evidence

Row `route-mx1e8qzb-l9aj6k` in `~/.dsh/storages/dsh-local-router/ledger/ledger.jsonl`
(the 05:23 entry in Activity):

```json
{"requestId":"7956ee61-…:1","decision":"remote","model":"deepseek-v4-pro",
 "reason":"local 6.9 tps is below floor 9.0 tps","gate":"floor",
 "scope":"localAndRemote","policyRev":3,"applied":true,
 "surface":"agent/status","appliedBy":"agent/status",
 "provider":"deepseek-official","selectedModel":"deepseek-v4-pro"}
```

So the two halves of the question have different answers:

1. **Why remote at all** — `gate: floor`, `reason: local 6.9 tps is below floor
   9.0 tps`. The local model measured 6.9 tps against the 9 tps floor, so the
   engine escalated. That is exactly what the Overview sentence says, and the
   reason string is the engine's own.
2. **Why `deepseek-v4-pro`** — because of `routeFor` in
   `packages/plugin/lib/route-application.js:379-393`:

```js
// The session's own model is the router's main model. When the decision is
// remote and the session already sits on a concrete remote model (e.g.
// deepseek-flash), record that model instead of the policy's stale default.
if (decision.target === "remote" && current !== null &&
    current.provider !== "router" && !mapper.isLocalProvider(current.provider)) {
  decision.model = current.model
  decision.provider = current.provider
}
```

The session was on `deepseek-v4-pro`, so the decision was rewritten to v4-pro and
that is what the ledger recorded and what was applied. The pure engine
(`packages/domain/src/routing.ts:78-95`) names `policy.mainModel` — flash — so
the override happens in the host, not in the decision engine. There is no
fallback chain and no cost or capability ranking anywhere in the path.

## What this means

- **The sentence overstates the policy.** "Main model is deepseek-flash" is the
  default for a session that has no remote model of its own; a session already on
  v4-pro keeps v4-pro for every remote decision. The comment's own example says
  "(e.g. deepseek-flash)", i.e. the rule was written to preserve flash, but it
  preserves whatever is there.
- **It is self-reinforcing.** Once a session has been on v4-pro, every remote
  decision keeps it, so the policy's main model is effectively never applied to
  that session.
- **No capability or cost gate.** Nothing in the route checks that the chosen
  model accepts the request's content (v4-pro does not accept image input) or
  that it is the cheaper of the remote models. The first is a correctness risk
  for image turns, the second is a billing risk.
- **The escalation itself was right.** 6.9 tps < 9 tps floor; nothing to fix in
  the engine.

## Candidate fixes (not implemented)

| Option | What it means | Risk |
| --- | --- | --- |
| A. Enforce `policy.mainModel` on every remote decision | the router stops preserving the session's remote model; the sentence becomes literally true | overrides a deliberate user pick of another remote model |
| B. Preserve only when it matches the policy, otherwise pin to `mainModel` | keeps a user pick when it agrees with policy, corrects drift | a user pick that disagrees is silently replaced |
| C. Keep preserving, and say so in the Overview | change the sentence to "Main model is flash, unless the session already uses another remote model" | the ledger stays truthful but the policy stays advisory |
| D. Add a capability gate | refuse a remote model that cannot serve the request (image input) and fall to one that can | needs a capability source per remote model; v4-pro/flash metadata is not in the policy today |

A and D are the two with user-visible value; C is the honest minimum if the
current behaviour is intended. The choice is a product decision, so it is
recorded as intent T-028 on T5 rather than fixed here.

## Where to look

- `packages/plugin/lib/route-application.js:379-398` — the override.
- `packages/domain/src/routing.ts:78-95` — `remoteDecision` uses `policy.mainModel`.
- `packages/plugin/lib/route-application.js:266-267` — main agents are narrowed to
  `mainScope` before the engine runs.
- The ledger already records `provider`, `selectedModel`, `applied`, `appliedBy` and
  `surface`, so the evidence needed to prove any fix is already captured.
