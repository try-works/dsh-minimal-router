# Run 08 review brief

Repository: /Users/erik/DEV/dsh-local-router (DSH Router plugin: host + Effect UI page + React shell).

## What to verify (Paper p-2-0 S1–S5)

S1 Overview
- GET /api/router/overview -> { policy, floorTps, headroom {used, atFloor, engineMax}, recent[], staleAt } with ETag and 304 on If-None-Match; 10s cache.
- Page: header (breadcrumb, title), chips for subagentScope/mainScope/floorTps/mainModel editing policy, floor bar from policy.floorTps, headroom from payload, recent decisions from payload, LIVE/STALE badge, Cmd+R and 1-5 keyboard.
S2 Models
- GET /api/router/models view has { pool, models[], selected, pressure, staleAt }; page has KPI row, pressure strip, Ttft column ("—" because oMLX exposes none).
S3 Routing
- GET /api/router/routing view has { policy, order[], escapes[], ceiling, contextBuckets[], limits, pinned }; page renders five-gate order with sources, escapes, ceiling, context bands, contract limits, pinned.
S4 Activity
- GET /api/router/activity?range=24h view has { kpis, rows[], joined, nextCursor }; page has filters, KPIs, table, joined record (queue/prefill/decode/outcome, join-missing), CSV export with filter parity.
S5 Settings
- GET/PUT /api/router/settings { endpoint, ledgerDir, pollSeconds, advisory, version }; stale If-Match -> 409; page never writes policy; Open Overview button.

## Commands
NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
cd /Users/erik/DEV/dsh-local-router
"$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))")
"$NODE" node_modules/typescript/bin/tsc -p tsconfig.json

## Live verification (separate instance)
export OMLX_API_KEY="$(python3 -c "import json,os;print(json.load(open(os.path.expanduser('~/.omlx/settings.json')))['auth']['api_key'])")"
export DSH_ROUTER_OMLX_URL="http://127.0.0.1:8000"
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52185
Use the printed token (cookie jar) with curl: GET overview (+ If-None-Match 304), GET settings, PUT settings stale If-Match (409), GET models/routing/activity. Kill the instance afterwards.

## Output
Write runs/08-spec-compliance/reviews/reviewer-report.md (only write allowed): verdict APPROVE/REVISE/BLOCK, per-spec PASS/PARTIAL/FAIL with evidence (file:line, test names, curl codes), P0/P1/P2 findings, fix list.
Reply with verdict + top findings.