# Run 10 verification brief (UI SDK parity)

Repo: /Users/erik/DEV/dsh-local-router. Independent verifier; do not modify code.

1. Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
2. Boot isolated: export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run10 ; unset OMLX_API_KEY DSH_ROUTER_OMLX_API_KEY OMLX_BASE_URL DSH_ROUTER_OMLX_URL ; "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52217
   Use the token with Chrome DevTools (a headless Chrome on port 9333 may exist; otherwise start one). Verify in the running Router Overview:
   - exactly three ui-select elements; aria-labels "Subagent scope", "Main scope", "Main model";
   - no button[aria-label="Edit subagentScope"] or custom "Set subagentScope to …" list;
   - open the subagent scope select, pick "Remote models only", confirm the sentence shows "remote models only";
   - capture 1440 and 390 screenshots.
   Kill the instance when done.
3. Write runs/10-ui-sdk-parity/verification.md with commands, observed output, capture paths, PASS/FAIL per R-10-01..03.
Reply with verdict and any findings.