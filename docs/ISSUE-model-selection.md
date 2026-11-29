# Issue — remote decisions flip between deepseek-flash and deepseek-v4-pro

Investigated 2026-11-29 from Erik's live ledger. Verdict: **there are two sources of
truth for the remote model, and which one wins depends on what the session happened
to be on. Erik is right that the logic is inconsistent.**

## The evidence

Ledger (`~/.dsh/storages/dsh-local-router/ledger/ledger.jsonl`, 144 rows):

| count | decision · model · gate |
| --- | --- |
| 67 | remote · deepseek-flash · scope |
| 30 | remote · deepseek-flash · floor |
| 23 | local · Inkling-2-Mini · floor |
| **11** | **remote · deepseek-v4-pro · floor** |
| **9** | **remote · deepseek-v4-pro · scope** |
| 5 | local · Qwen3.8-27B · floor |

So the split is real and interleaved (…flash, flash, v4-pro, flash, flash…), not a
one-off. Erik's picker was set to `DeepSeek-V4.1-Flash`, and the policy's
`mainModel` is flash.

## The mechanism (read from the code)

`packages/plugin/lib/route-application.js:205-215` — the remote branch of the
mapper, in order:

```js
// 1. the session's own remote selection wins
if (current !== null && current.provider !== "router" && !isLocalProvider(current.provider)) return current
// 2. otherwise the CONFIGURED REMOTE PIN
if (remoteFixed !== null) return remoteFixed
// 3. otherwise the remote baseline captured before the first router selection
return input.remoteSelection ?? null
```

`remoteFixed` is built from the plugin config, not from the policy:
`packages/plugin/cordis.patch.yml` holds

```yaml
remoteProvider: deepseek-official
remoteModel: deepseek-v4-pro        # <- the pin
localSelectionProvider: engine
```

and `packages/plugin/lib/index.js:286-288` passes exactly that into the mapper.

The pure engine names `policy.mainModel` (`packages/domain/src/routing.ts:78-95`),
but `routeFor` overwrites the decision with the session's current model before
mapping (`route-application.js:379-393`), and then the mapper replaces it again
with the pin when the current selection is local or synthetic.

**Consequence.** When the session sits on a real remote model (flash), a remote
decision keeps it — that is the 97 flash rows. When the session sits on a local
model (23 Inkling + 5 Qwen rows) or on the synthetic `router` provider, the next
remote decision falls through to the **pin, v4-pro** — those are the 20 v4-pro
rows. The session is then on v4-pro, which gets captured and preserved until
something changes it (Erik's picker, a local route, a new session).

So `policy.mainModel` is never the applied value in that path; it is only what the
pure decision would have said. There is a third disagreeing seed too:
`packages/plugin/lib/host.js:22` defaults the policy to `mainModel: "deepseek-v4-pro"`.

## Why this matters

- **The Overview sentence is false in the common case.** "Main model is
  deepseek-flash" is not what a remote step uses when the session is on a local
  model at that moment. That is precisely the inconsistency Erik observed.
- **Capability risk.** v4-pro does not accept image input. A request that needs
  images can be routed to it whenever the pin wins, and nothing in the path checks
  capabilities.
- **Cost risk.** v4-pro is more expensive than flash, and the pin can select it
  without any policy saying so.
- **The ledger flip-flop is a symptom, not the disease** — it records the applied
  model, which is why it looks erratic.

## Candidate fixes

| Option | Change | Risk |
| --- | --- | --- |
| **A. One source of truth: policy** | resolve `policy.mainModel` (a display name) to a provider/model pair and drop `remoteModel` from the config (keep it only to seed the store); the pin becomes derived | the config pin stops being declarative |
| **B. One source of truth: config** | the Policy UI writes the pin; keep `remoteModel` authoritative and render it (not a second field) in the sentence | mainModel display name vs model id mapping remains |
| **C. Keep three, make the conflict loud** | when pin, policy and session disagree, log a warning row and show it in Activity | still two authorities, just visible |
| **D. Capability + cost gate** | refuse a remote model that cannot serve the request (image input) or that costs more, when an eligible cheaper one exists | needs per-model capability/cost metadata |

Recommended: **A + D**, with C's warning row as the interim instrumentation. A makes
the Overview sentence true by construction; D closes the image and cost hazards that
prompted the report.

## Where to look

- `packages/plugin/cordis.patch.yml` — the pin (`remoteModel: deepseek-v4-pro`).
- `packages/plugin/lib/route-application.js:205-215` — selection order.
- `packages/plugin/lib/route-application.js:379-398` — decision override.
- `packages/plugin/lib/index.js:286-288` — mapper construction from config.
- `packages/plugin/lib/host.js:22` — the policy default seed.
- `packages/domain/src/routing.ts:78-95` — `remoteDecision` uses `policy.mainModel`.
