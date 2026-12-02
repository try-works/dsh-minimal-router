# Verify L1 slot — DEC-25-18 (Run 25, independent verifier ver25-l1)

**Verdict: PASS** — the Overview main-model selector and the Roles L1 model row are
one slot. policy.mainModel is the single source; the served settings document
mirrors it on every read; a save on Roles that changes the L1 row writes it through
to the policy. Verified against the working tree (uncommitted DEC-25-18 changes on
top of HEAD `c3d1e35`), not the author's summary. Date: 2026-12-03.

Minor residual risks listed at the end; none breaks the claim.

---

## 1. Test runs (exact commands and counts)

Command (per task brief):

    export PATH="/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH" && \
      node --experimental-strip-types --test packages/plugin/lib/settings-l1-policy.test.js

Result (exit 0):

    ✔ l1 model: the settings document mirrors policy.mainModel on read (29.65ms)
    ✔ l1 model: saving the Roles page writes policy.mainModel (27.50ms)
    ✔ l1 model: an id no catalogue knows is refused and the policy is untouched (27.53ms)
    ℹ tests 3   ℹ pass 3   ℹ fail 0   ℹ skipped 0

Full suite:

    node --experimental-strip-types --test $(find packages scripts -type f -name '*.test.*' | sort)

Result (exit 0, full log at /tmp/verify25-suite.log):

    ℹ tests 654   ℹ pass 652   ℹ fail 0   ℹ cancelled 0   ℹ skipped 2

654/652/0-fail/2-skipped matches the author's R6b-24 "suite 652/654" and is exactly
the prior 651/649/2 baseline plus the three new settings-l1-policy tests.

**Verification note — concurrent edit observed:** the first background suite run
(~06:58) showed a transient paper-sync.test.mjs failure (node 13CB-0 'differs':
run.json carried R6b-24, paper-snapshot.json only R6b-22). `run.json` (mtime
06:57:33) and `paper-snapshot.json` (mtime 06:58:32) were being updated **while I
was verifying**. The re-run on the settled files: 0 failures; a targeted
`node --experimental-strip-types --test scripts/paper-sync.test.mjs
packages/plugin/lib/settings-l1-policy.test.js` re-run: 24 tests, 24 pass, 0 fail.
The suite is green as it stands now.

## 2. verify-ui report evidence

`docs/assets/runs/25-context-page/verify-ui/report.json` (at 2026-12-02T22:54:47.884Z,
port 52280, consoleErrors []):

- `failures: []` ✔
- `settings.devtools.roles.l1Slot` ✔:

      { "picked": "Qwen3.8-27B-oQ4e-mtp",
        "policyModel": "Qwen3.8-27B-oQ4e-mtp",
        "documentModel": "Qwen3.8-27B-oQ4e-mtp",
        "status": "saved", "field": null, "message": null }

  picked === policyModel === documentModel, status 'saved'.

The harness assertion is real (scripts/verify-ui.mjs:563-591): it dispatches
`PickedOption{path:"roles.l1.model"}` + `RequestedSave` on the live Roles page via
the DevTools MCP, waits, then reads `/api/router/policy` and the page Model, and
pushes a failure unless `l1Slot.policyModel === picked` (line 589) and
`l1Slot.documentModel === picked` (line 590). The report was written after the
client bundle rebuild (bundle mtime 22:36:48 > SettingsPages.ts 22:36:22; the
bundle contains the new L1 sub text, em-dash escaped as \\u2014).

## 3. The read path (GET mirrors even when Overview set the policy)

Where it happens in code (packages/plugin/lib/index.js, working tree):

1. `withPolicyMainModel` — index.js:1016-1021. Reads `runtime.get().mainModel`
   **live on every call** and overwrites `payload.roles.l1.model` with it (shape
   guarded; returns the payload unchanged only when the policy has no main model).
2. GET/HEAD branch of `settingsPagesHandler` — index.js:1049-1052:
   `respondJson(res, result.status, withPolicyMainModel(result.payload))`. The store
   hands out its raw document; the response is the mirrored one.
3. The Overview's own writes land in the same runtime: `policyHandler`
   POST → `runtime.write(patch, expectedRev)` — index.js:916.

So a main model set through POST /api/router/policy (Overview) is what the next
GET /api/router/settings/pages shows, whatever the stored document holds. Proven
twice independently:
- settings-l1-policy.test.js:79-95 — POST the policy, then GET settings shows
  `deepseek-v4-pro`.
- My own fresh-boot probe: POST policy (200) → GET settings mirrors l1 =
  `deepseek-v4-pro`; `GET /api/router/overview` reports
  `policy.mainModel.model = deepseek-v4-pro`; a subsequent real save persists the
  mirrored model into settings-pages.json (raw document self-heals on save).

Nuance (not a defect): the stored document on disk is the raw one; between an
Overview policy change and the next Roles save the persisted l1.model is the older
value, invisible behind the read mirror. The claim holds for every **served** read.

The write guard is as claimed: index.js:1078 only calls `applyL1Model` when
`before.roles.l1.model !== after.roles.l1.model` (raw before/after from the store),
and `applyL1Model` (index.js:1022-1041) additionally no-ops when the wanted id
already equals the policy model, resolves via `resolveRoleModel` (index.js:547-566)
and writes `runtime.write({mainModel:{provider,model,label}}, runtime.get().rev)`.

## 4. Gap hunt

### (a) Does Overview show the new model after a Roles save? Yes.
Overview renders policy from the `/api/router/overview` payload
(client/mount.ts:76 `initialPolicy: overview?.policy`; RouterPage.ts:438 fetches it
per tab activation/revision). The adapter reads the live policy
(evidence.js:260 `readPolicy()` = `runtime.get`, wired at index.js:419). My probe
confirmed /api/router/overview returns the Roles-written main model immediately.
Freshness caveat: the overview route caches its body up to 10 s (evidence.js:929-931),
so a switch back to Overview shows the new model within ≤10 s of the save.

### (b) 409 from another tab: policy is never touched; page adopts current.
Document-level: the store rejects a stale rev (settings-store.js:426);
`settingsHandlers.put` returns 409 `{ok:false,conflict:true,current,error:{field:'rev'}}`
(settings-route.js:39-48); the handler returns it **before** `applyL1Model` runs
(index.js:1068-1071) — a conflict writes nothing anywhere. The page adopts the
server's document (SettingsPages.ts:430-433, `doc: current, docRev: current.rev,
status: "conflict"`). Probe: with policy set by Overview and one mirror-backed save
at rev 2, a stale rev-1 PUT → 409, `current.roles.l1.model = deepseek-v4-pro`
(= policy), rev 2; the following GET still mirrors. Policy-level 409 inside
`applyL1Model` reads `runtime.get().rev` in the same synchronous tick it writes
(index.js:1030-1033), so it is practically unreachable; if it fires, the save
returns 200 + issue on roles.l1.model and the policy stays.

### (c) Paths that write roles.l1.model without a policy write — three found, all benign:
1. **Store defaults / derivation** (settings-store.js:40, 305, 311): a fresh store's
   l1.model is the policy main model when the catalogue carries it, else the first
   catalogue id — no policy write. When policy.mainModel is null
   `withPolicyMainModel` returns the payload untouched (index.js:1018), so the L1
   row shows that derived id with no policy counterpart. This is the designed
   "policy unset" state, but "single source" strictly means *mirrors when set*.
2. **PUT persisted before write-through**: `settingsHandlers.put` commits (and
   persists) the document at index.js:1067; only then does `applyL1Model` run. If the
   policy write were refused (catalog miss / invalid / conflict), the persisted
   document keeps the new id while the policy keeps the old; the response mirrors
   the policy value and carries an issue on roles.l1.model (index.js:1078-1083).
   Display-wise the doc self-heals on the next save; behaviour-wise L1 model routing
   never reads the doc's l1.model — `rolePlanFor` returns null for l1
   (route-application.js:253-255), the depth-0 main agent always uses
   policy.mainModel. Reachability is near zero: the store's catalogue union
   (`settingsCatalogueNow`, index.js:112-125) and `resolveRoleModel` draw from the
   same sources, so anything that passes store validation resolves.
3. **validateDocument** itself writes nothing (pure validator, settings-store.js:175-204).
   The catalog-membership rule rejects an unknown id with 400 `roles.l1.model` before
   anything is stored (settings-store.js:245-259) — proven by test 3 (settings-l1-policy.test.js:123-143:
   400, policy.mainModel stays null, document untouched) and by my probe.

## Claim-by-claim verdict

| Claim | Verdict | Evidence |
|---|---|---|
| Same slot; policy.mainModel is the single source | PASS | index.js:1016-1041; test 2 moves policy via Roles save; probe via 409 flow |
| Document mirrors on every read | PASS | index.js:1049-1052; test 1; probe GET; harness documentModel |
| Roles save writes through to the policy | PASS | index.js:1078 + applyL1Model; test 2; harness l1Slot (picked=policyModel, status saved) |
| PUT writes only when the row changed | PASS | index.js:1078 guard; applyL1Model early-return index.js:1025 |
| Unknown id refused, policy untouched | PASS | test 3; store rule settings-store.js:245-259; probe |
| Docs/UI text updated | PASS | docs/DSH-UI.md:176 'model (L1)' row; SettingsPages.ts:109-111 sub; in built bundle |
| Harness asserts l1Slot.policyModel === picked | PASS | verify-ui.mjs:589; report failures [] |

## Residual risks (minor)

1. **409 payload is not mirrored** (index.js:1068-1071 returns the raw payload). A
   conflict-adopted document can momentarily show a stale raw l1.model when the
   policy was changed via Overview *after* the last Roles save; the next GET
   re-mirrors. Display-only, self-healing (probe showed the common ordering already
   carries the mirrored value because saves persist the mirrored document).
2. **Persisted-doc divergence** if a policy write is ever refused after a committed
   store save (4c.2 above). Hidden by the mirror; no routing effect (L1 model is
   policy-only). Consider re-reading the policy and rewriting the doc (or rolling the
   doc rev note) if the author wants belt-and-braces persistence symmetry.
3. **Label identity**: the write-through sets `label = resolved.model` (raw id,
   index.js:1031), while Overview's own picker writes a friendly label; after a
   Roles-driven change Overview shows the raw id as the label. Cosmetic only.
4. **Overview ≤10 s staleness** after a Roles save (overview route cache,
   evidence.js:929) — bounded, resolves on tab switch.
5. **Not yet committed**: the DEC-25-18 change set is working-tree only
   (M docs/DSH-UI.md, M packages/plugin/lib/index.js, M packages/ui/src/SettingsPages.ts,
   M scripts/verify-ui.mjs, ?? packages/plugin/lib/settings-l1-policy.test.js; HEAD
   c3d1e35 is DEC-25-17). A commit ID is still required for the run's review gate.
   Also: run.json + paper-snapshot.json were being updated by the lead during this
   verification (see §1); the record state verified here is the 06:58+ snapshot.

No code, run.json or Paper was modified by this verification.
