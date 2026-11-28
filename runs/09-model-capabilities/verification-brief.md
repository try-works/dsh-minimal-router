# Run 09 verification brief

Repo: /Users/erik/DEV/dsh-local-router. You are independent (did not write this).

## Verify on a separate instance
1. Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
2. Boot an isolated instance: export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run9 ; unset OMLX_API_KEY DSH_ROUTER_OMLX_API_KEY OMLX_BASE_URL DSH_ROUTER_OMLX_URL ; "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52220
   Then use the printed token with curl to check:
   - GET /api/router/engine → capabilities {sources.models, sources.admin, advertised, excluded}; health.status healthy
   - GET /api/router/health → capabilities summary present
   - GET /api/router/models → residents carry inputModalities/contextWindow where oMLX reports them
   Kill the instance when done.
3. Image probe (lead already ran one; you must reproduce independently): use the engine adapter directly with the key from ~/.omlx/settings.json:
   node --input-type=module -e 'import {createEngineAdapter} from "./packages/plugin/lib/engine-adapter.js"; ...' sending a 1x1 red PNG as a DSH image block {type:"image",mimeType:"image/png",data:"<base64>"} plus a text question, and confirm the answer names red and reasoning references the image. Save the transcript.
4. Check R-09-03 wiring by reading packages/plugin/lib/index.js syncCapabilities: resident signature change invalidates adapter cache and refreshes catalog.

## Output
Write runs/09-model-capabilities/verification.md (only write): verdict PASS/FAIL per requirement R-09-01..04 with commands and observed output, plus any gaps. Reply with the verdict and max 5 findings.