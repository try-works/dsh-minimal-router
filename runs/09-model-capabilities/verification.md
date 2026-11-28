# Run 09 verification — Run 09-model-capabilities

Verifier: run9-verifier (independent). Date: 2026-11-28.

## Commands run

1. Tests + typechecks (runtime node):
   NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
   $NODE --experimental-strip-types --test <test files>   # 251 tests
   $NODE node_modules/typescript/bin/tsc -p tsconfig.json   # exit 0
   $NODE node_modules/typescript/bin/tsc -p tsconfig.test.json  # exit 0
   Result: 251 pass / 0 fail. Both tsc exit 0.

2. Isolated instance (DSH_ROUTER_DATA_DIR=/tmp/router-verify-run9, profile router-test, port 52220).
   Auth: cookie jar from GET /?token=<token> (dsh-auth cookie). Token in URL query alone does not authorize;
   must capture Set-Cookie and reuse it.

3. Image probe via packages/plugin/lib/engine-adapter.js createEngineAdapter (endpoint http://127.0.0.1:8000, key sk-erik).

4. Code review of syncCapabilities in packages/plugin/lib/index.js.

## Verdicts

### R-09-01 — PASS
Tests 251/251; both tsc exit 0. Engine route reports capabilities { sources.models: true, sources.admin: true,
advertised: 7, excluded: [] } and health.status healthy (httpStatus 200). Health route reports capabilities
{ sources.models: true, sources.admin: true, advertised: 7, excluded: 0, drift: false }.

### R-09-02 — PASS
GET /api/router/models returns view.status ready; both local residents carry inputModalities: ["text","image"]
and contextWindow: 1048576. Remote rows deepseek-flash/deepseek-v4-pro have no modalities (expected: not local).
Image probe (1x1 red PNG, model Inkling-2-Mini-Uncensored-oQ8-mtp): answer text references the image
("The image appears tiny/dark red... Visually it's predominantly red/dark red... red") and ends "red".
Reasoning field came back empty for this response (usage.reasoningTokens: 60 reported, but no reasoning chunks
streamed). Answer names red.

### R-09-03 — PASS (code)
packages/plugin/lib/index.js:190-207 syncCapabilities(): builds sorted resident-id signature from
application.cache.snapshot(); when ids change (lastResidentSignature set), calls
engineAdapter.invalidateCapabilities() (drops adapter cache) and void refreshCatalog(). Confirmed by read;
first-run behavior (lastResidentSignature === null) records the signature without invalidating (by design).

### R-09-04 — PASS (code)
Engine route is the same capabilities surface: GET /api/router/engine returns capabilities
{ sources: {models: true, admin: true}, advertised: 7, excluded: [], stale: false, drift: null } plus health
healthy, adapter, connection (keyPresent: true, masked), models[], discovery, config. Routes are read-only;
health route carries the same capabilities summary. No backend endpoint or key leaks into output.

## Gaps / findings
1. Reasoning field empty on the image probe despite reasoningTokens=60 in usage — the answer is correct but
   reasoning does not reference the image via a streamed reasoning chunk. Worth confirming whether
   the harness should surface reasoning from engine usage/metadata.
2. Auth for curl is cookie-based, not token-in-query: /?token=... sets dsh-auth-* cookie and 401s on /api/*
   until the cookie is reused. A naive token header/query check fails closed.
3. Image probe initial PNG (hand-crafted) was rejected by the engine (400 decodable image); a freshly
   generated PIL PNG was required. Probe then succeeded.

Instance killed. No files other than this report were written.
