# Run 13 verification — Engine wiring

Verifier: run13-verifier (independent subagent)
Date: 2026-11-28 (Asia/Shanghai)
Commit under verification: 356b8b0 — feat 25d9607 + fix 007db40 + docs 356b8b0
Re-verified after repair: 0b564fa (HEAD) — fix 391fcd6 + docs 0b564fa
Scope: packages/ui/src/EvidencePages.ts, packages/plugin/client/RouterPage.ts,
       packages/ui/src/EvidencePages.{test,scene.test}.ts, live isolated DSH instance.
No code changes made by the verifier.

## 1. Commands and observed output

### 1.1 Full node test suite
    NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
    "$NODE" --experimental-strip-types --test <all 27 test files from package.json>

Result (exit 0):
    ℹ tests 257
    ℹ pass 257
    ℹ fail 0
    ℹ skipped 0
    ℹ duration_ms 2989

### 1.2 Typecheck (both configs)
    "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json        → exit 0, clean
    "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json   → exit 0, clean

### 1.3 Isolated live instance
    export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run13
    unset OMLX_*
    "/Applications/DeepSeek Harness.app/.../cli/bin/dsh" --profile router-test --no-open --port 52224
    → dsh web: http://127.0.0.1:52224/?token=…

Headless Chrome CDP on 9333 drove the flow (Router sidebar → Engine tab →
click "Test connection"), captured DOM state and a 1440 screenshot. Instance
killed after capture; port 52224 confirmed free.

### 1.4 Live DOM observations (source of truth)
Segments:
    oMLX · current      disabled=false  aria-disabled=null   aria-pressed="true"
    mtplx · later       disabled=true   aria-disabled="true" aria-pressed="false"
    mlx-serve · later   disabled=true   aria-disabled="true" aria-pressed="false"
Save button:      text "Save", disabled=false
Test connection:  text "Test connection", disabled=false
Admin endpoint input:  value "http://127.0.0.1:8000" (from server config)
API key input:         type="password", readonly=false
After probe:           Save still "Save" (pending clears); health "admin API 200 · 1 of 1 models"
Console errors:        []   Exceptions: []

Capture: /tmp/engine-verify-run13-1440.png (87,488 bytes)

## 2. Per-requirement verdict

### R-13-01 — Engine save/probe are Commands (typed args, no DOM scrape) — PASS
- EngineSave = Command.make("EngineSave", { args: { endpoint, apiKey } }) →
  POST /api/router/engine with typed args from model (EvidencePages.ts:1305).
- EngineProbe = Command.make("EngineProbe", { args: {} }) (EvidencePages.ts:1339).
- RouterPage.ts contains no querySelector/querySelectorAll/getElementById and
  no document.* access; the save click handler only refetches evidence (the
  Engine page owns endpoint/key and sends them via its own Command).
- Live: zero console errors / exceptions during the Engine+probe flow.

### R-13-02 — Redacted secret + server-driven status — PASS
- keyDraft: Schema.Redacted(Schema.String) in EnginePageModel (:1278); key input
  rendered type="password" (:1431).
- Save result is server-driven: SaveSucceeded/SaveFailed messages; saveError
  rendered in a role="alert" node; the shell refetches evidence so payload.connection
  re-seeds endpointDraft on remount (no local "saved" flag).
- Minor: SaveSucceeded carries saved: Boolean but the handler ignores it
  ($.evolve({ pending: false }) at :1371) — the field is unread (not a defect,
  but a carried-and-unused field).

### R-13-03 — Honest Engine controls (segment semantics, no dead controls) — PASS
- Segments render native disabled + aria-disabled="true" + aria-pressed (:1396-1400).
- Dead local flags removed: the model no longer has saved/probeRequested (old
  "story: engine edits…" test removed in 25d9607); no unread probeRequested/saved.
- Live DOM confirms only the current adapter is enabled, others disabled+aria-disabled.
- Minor: saveEngineConnection is still exported by evidence-client.ts and still
  imported (unused) at RouterPage.ts:7; it is dead in the shell (tree-shaken from
  the built bundle) but remains in source and evidence-client.test.ts.

### R-13-04 — Focused coverage (Story + Scene for save/probe) — FAIL
- Scene: "scene: engine shows adapter, endpoint, masked key, models and health"
  renders EnginePage and resolves EngineProbe → ProbeStarted
  (EvidencePages.scene.test.ts:111-130). Probe resolve is covered.
- Story: NO Engine story test exists. The prior story test was deleted in 25d9607
  and never replaced. EngineSave's success (SaveSucceeded) and failure (SaveFailed)
  paths are never exercised by any test; RequestedSave/SaveSucceeded/SaveFailed
  are untested. mount.test.ts only checks EnginePage mounts; evidence-client.test.ts
  tests the now-dead saveEngineConnection, not the EngineSave Command.
- Evidence claim E-13-02 ("3 Engine story tests + scene probe resolve") is
  inaccurate: there are zero Engine story tests.

## 3. Verdict

REVISE.

Wiring is correct and verified live (no scrape, Redacted key, native segments,
server-driven save/health). The blocker is coverage: R-13-04 requires Story +
Scene for save success and failure, and the EngineSave Command's success/failure
paths have no test at all. E-13-02 must be corrected.

Findings (severity):
1. [High] No Story/Scene test exercises EngineSave success (SaveSucceeded) or
   failure (SaveFailed); the acceptance "Story + Scene cover save success and
   probe/failure paths" is unmet.
2. [Medium] run.json E-13-02 records "3 Engine story tests" that do not exist.
3. [Low] SaveSucceeded.saved is carried but unread (handler ignores it).
4. [Low] saveEngineConnection is dead code in RouterPage.ts (unused import) while
   still exported and tested.

## 4. Re-verification after repair (391fcd6)

Re-ran the isolated instance after repair commit 391fcd6 (+ docs 0b564fa, HEAD
0b564fa) and captured the Engine page at 1440 and 390.

### 4.1 Commands re-run
    "$NODE" --experimental-strip-types --test <all 27 test files>   → 257/257 pass, exit 0
    "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json        → exit 0
    "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json   → exit 0
    dsh --profile router-test --no-open --port 52224 (fresh DSH_ROUTER_DATA_DIR=/tmp/router-verify-run13b, OMLX_* unset)

### 4.2 Repair confirmation (source + built bundle)
- serializeKey now uses Redacted.value (EvidencePages.ts:1293-1303) — fixes the
  P0 key round-trip; the built client/index.js carries the same Redacted.value path.
- SaveSucceeded now reads `saved`: $.evolve({ pending: false, saveError: saved ? null : "Save failed." }) (:1370).
- Shell save handler now delays the refetch: setTimeout(retry, 500) (RouterPage.ts:352-357).

### 4.3 Live DOM (both viewports) — Engine render confirmed
    engineVisible: true ("CURRENT · oMLX" present)
    Segments: oMLX disabled=false aria-pressed="true"; mtplx + mlx-serve disabled=true
              aria-disabled="true" aria-pressed="false"
    Save button: "Save", disabled=false
    Admin endpoint input: "http://127.0.0.1:8000" (server config)
    API key input: type="password", value="", placeholder "•••••••••• (unchanged)"
    Console errors / exceptions: none router-related (the 1440 run logged two
    transient DSH-shell messages — SlotAssemblyError for scope 'session-maybe' and
    a cancelled cordis-client-runner sync from the fresh boot; the 390 run was []/[]).

### 4.4 Captures
- /tmp/engine-verify-run13-1440b.png (88,820 bytes) — Engine render at 1440×900
- /tmp/engine-verify-run13-390.png  (36,682 bytes) — Engine render at 390×844

### 4.5 Remaining gaps after repair
- R-13-04 Story gap is NOT closed by 391fcd6: the commit touches only source + the
  built bundle, not the test files. EvidencePages.test.ts still imports EnginePage/
  EnginePageMessage/fixtureEnginePayload without any Engine story test, and the test
  count is unchanged at 257. run.json reviewRegister claims "3 Engine story tests
  added (save success, failure, redacted key)" — that claim is not reflected in the
  committed test files (last test-file commit is 007db40).
- The dead import saveEngineConnection remains at RouterPage.ts:7 (run.json claims
  "dead import removed", but it was not; it is still tree-shaken from the bundle).
- EngineProbe remains a no-op Command (Effect.succeed(ProbeStarted)); the actual
  probe is still driven by the React shell data-router-probe + probeWanted ref.
