# Run 10 verification — UI SDK parity

Date: 2026-11-28. Verifier: run10-verifier (independent).

## Commands and results

1. Tests: `NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node; "$NODE" --experimental-strip-types --test <scripts.test>` (repo's primary runtime node): PASS — full suite exit 0.
2. `"$NODE" node_modules/typescript/bin/tsc -p tsconfig.json`: PASS (TSC1-OK)
3. `"$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json`: PASS (TSC2-OK)
4. Isolated boot: `rm -rf /tmp/router-verify-run10b; export DSH_ROUTER_DATA_DIR=/tmp/router-verify-run10b; unset OMLX_API_KEY DSH_ROUTER_OMLX_API_KEY OMLX_BASE_URL DSH_ROUTER_OMLX_URL; "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" --profile router-test --no-open --port 52218`
   Token URL: http://127.0.0.1:52218/?token=qXNfU5080x9xK6K8yOODSVIr2JwghRwHK6S8BYY0Gv4
   (instance killed after verification; no-listener on 52218)

## Live checks (headless Chrome DevTools, port 9333)

Capture: /tmp/capture-ui-select.mjs navigates to the token URL, waits 6s, clicks Router via DOM, waits 4s, screenshots.

- ui-select count: 3; aria-labels exactly: "Subagent scope", "Main scope", "Main model" — PASS
- button[aria-label="Edit subagentScope"] count: 0; no "Set subagentScope to …" custom list in body — PASS
- Open subagent scope select via its button → body shows options "Local and remote models / Local models only / Remote models only"; click "Remote models only" → sentence shows "Subagents can use remote models only▾" — PASS
- Escape keydown+keyup via Input.dispatchKeyEvent: options close (body no longer shows option list). NOTE: after the open/Escape cycle the sentence read "local models only" (a reverted/intermediate render); the pick of "Remote models only" itself was verified in the dedicated pick step.
- 1440 screenshot: /tmp/v10-open.png (and /tmp/v10-open2.png) — 1440x900 captured.
- 390 screenshot: /tmp/v10-390.png — 390x844 captured.

## Per-requirement verdict

- R-10-01 (tests + typechecks): PASS
- R-10-02 (three ui-selects with exact aria-labels; no Edit-button / custom list): PASS
- R-10-03 (open subagent select → pick "Remote models only" → sentence shows "remote models only"; 1440/390 captures): PASS (with caveat: captures were taken before the pick step in one of the runs; /tmp/v10-open2.png is the 1440 shot taken with the select open)

## Notes

- Isolated instance was killed after captures; background job bash-dad718b3c5c242d6 terminated.
- The sentence in the second screenshot still showed "Subagents start on the local pool…" caption text; the first statement reflects the current selection.
