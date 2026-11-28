# Run 13 verification brief (Engine wiring)

Repo: /Users/erik/DEV/dsh-local-router. Independent verifier; no code changes.

1. Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
2. Inspect packages/ui/src/EvidencePages.ts: EngineSave/EngineProbe Commands, keyDraft Schema.Redacted, segment buttons disabled/aria-pressed; packages/plugin/client/RouterPage.ts: no DOM querySelector for endpoint/key; packages/ui/src/EvidencePages.test.ts + .scene.test.ts: new Engine tests resolve Commands.
3. Boot isolated: export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run13 ; unset OMLX_* ; "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52224 ; Chrome CDP 9333 with /tmp/capture-route.mjs. Click Engine tab, click Test connection; capture 1440; confirm no endpoint/key scrape error and that Save appears enabled; confirm segment buttons are disabled except the current one.
4. Write runs/13-engine-wiring/verification.md with commands, observed output, capture path, PASS/FAIL per R-13-01..04. Kill the instance.
Reply with verdict + findings.