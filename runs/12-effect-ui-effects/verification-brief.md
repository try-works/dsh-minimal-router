# Run 12 verification brief (Effect UI Commands)

Repo: /Users/erik/DEV/dsh-local-router. Independent verifier; no code changes.

1. Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
2. Grep: no globalThis.fetch or CustomEvent inside packages/ui/src/Overview.ts update handlers; only one fetch at the SavePolicy Command body; no "router:policy-save-failed" listeners.
3. Boot isolated: export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run12 ; unset OMLX_* ; "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52222
   Chrome CDP on 9333 with /tmp/capture-ui-select.mjs. Drive the Subagent scope select to "Remote models only"; then curl GET /api/router/policy with the cookie jar and confirm subagentScope changed and rev incremented (Command executed, not optimistic). Capture 1440.
4. Write runs/12-effect-ui-effects/verification.md with commands, observed policy/rev, capture path, PASS/FAIL per R-12-01..03. Kill the instance.
Reply with verdict + findings.