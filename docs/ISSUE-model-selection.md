# Issue — remote decisions flip between deepseek-flash and deepseek-v4-pro

Investigated 2026-11-29 from Owner's live ledger. Verdict: **there are two sources of
truth for the remote model, and which one wins depends on what the session happened
to be on. Owner is right that the logic is inconsistent.**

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
one-off. Owner's picker was set to `DeepSeek-V4.1-Flash`, and the policy's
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
something changes it (Owner's picker, a local route, a new session).

So `policy.mainModel` is never the applied value in that path; it is only what the
pure decision would have said. There is a third disagreeing seed too:
`packages/plugin/lib/host.js:22` defaults the policy to `mainModel: "deepseek-v4-pro"`.

## Why the policy value cannot be applied today

`policy.mainModel` is a display label (`"DeepSeek 4.1 Flash"`,
`packages/domain/src/policy.ts:42`), and nothing in the host maps it to a
provider/model pair — grep finds only reads and writes of the string, no
resolution. The config pin is the only *applicable* value, which is why it wins by
default. Any real fix has to give the policy an applicable identity.

## Policy vs config — different kinds of thing, so "keep them in sync" is the wrong goal

| | plugin config (`cordis.patch.yml`) | policy (`runtime.get()`, rev + events) |
| --- | --- | --- |
| What it holds | install-time facts: provider ids, which providers are local, endpoints, transport | the single writable object — the Overview sentence |
| Written by | whoever installs the plugin | the user, through the UI or the policy API |
| Lifetime | fixed per install | changes at runtime, every change an event with a rev |
| Agents | may not edit | may only act through typed commands |
| Validation | schema at load | rev-checked patches with field errors |

They should share exactly one thing — **which model is the main model** — and today
both carry it, which is the defect. Sync is not the fix: two copies of a value kept
consistent by convention is the same bug with more code. One of them must stop
holding the field.

## A vs B

**A — the policy owns the main model, config loses it.**
`remoteModel` is removed from the config (or kept only as a write-once seed used
when the store is empty). The policy grows an applicable identity:
`mainModel: { provider, model, label }` (or `mainModel` label plus
`mainModelRef: { provider, model }`), the picker resolves the chosen label to a
provider/model from the discovered catalogue, and `decide()` returns the reference
that the host can apply with no override. The sentence becomes true by
construction, rev/validation/events apply to the field, and the "preserve the
session's model" rule in `routeFor` can be deleted rather than reasoned about.
Cost: a policy schema change + migration + one label→reference resolver.

**B — the config owns the main model.**
The Policy UI writes the install-level pin (or the pin is simply authoritative and
the sentence renders it). No mapping problem, because the config already stores
provider/model. Cost: the Overview loses a genuinely editable field and becomes a
mirror of deployment config; changing the main model needs a config edit, which
contradicts "the policy is the only writable object" and makes the sentence a
read-only echo.

**Consequence for the field order.** In A, config → policy is a one-way seed; the
decision path never reads config for the model. In B, policy → config writes would
be the one-way direction and the decision path reads config. Either way: **one
reader, one writer.** A is the only one that keeps the product promise that the
sentence is the thing you edit, so A is the recommendation, with D (capability +
cost gate) as the follow-up and C (a loud warning row) as cheap interim
instrumentation.

## Why this matters

- **The Overview sentence is false in the common case.** "Main model is
  deepseek-flash" is not what a remote step uses when the session is on a local
  model at that moment. That is precisely the inconsistency Owner observed.
- **Capability risk.** v4-pro does not accept image input. A request that needs
  images can be routed to it whenever the pin wins, and nothing in the path checks
  capabilities.
- **Cost risk.** v4-pro is more expensive than flash, and the pin can select it
  without any policy saying so.
- **The ledger flip-flop is a symptom, not the disease** — it records the applied
  model, which is why it looks erratic.
- **A stale host is a different cause of the same symptom.** A host process started
  before Run 23 still serves `mainModel` as a label string, so the current client
  reads `null` (an empty chip) and every policy write fails with "invalid policy
  value". The Run 30 build-id handshake makes that skew visible — a persistent
  "reload, then restart DSH" banner plus a console warning — instead of a silent
  decode/write failure. The two-sources bug above is a logic defect the handshake
  does not fix; it only surfaces a host/client version mismatch.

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
