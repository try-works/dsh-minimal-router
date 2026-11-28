# Run 10 verification — UI SDK parity

Status: PARTIAL — live Overview check blocked (Router view did not render).

## Commands run

1. Tests: `node --experimental-strip-types --test <scripts.test>` with the repo's primary runtime node: PASS — full test suite passed (exit 0).
2. `tsc -p tsconfig.json`: PASS (TSC1-OK)
3. `tsc -p tsconfig.test.json`: PASS (TSC2-OK)
4. Isolated boot: `dsh --profile router-test --no-open --port 52217` with DSH_ROUTER_DATA_DIR=/tmp/router-verify-run10, OMLX_* unset: instance started; URL token http://127.0.0.1:52217/?token=OTVi_Bns1YBXNbhZ8Xl5kF5DbV5UJAYY5UiqVIR-LBY

## Live checks (Chrome DevTools 9333)

- The page loads (title "DeepSeek Harness", sidebar shows Router entry) but clicking the Router button did NOT navigate to the Router Overview view. `ui-select` elements count: 0. aria-label probe: no ui-select elements found. The main area still shows the workspace landing content.
- No button[aria-label="Edit subagentScope"] or custom "Set subagentScope to …" list could be confirmed because the Router view never rendered.
- Screenshots: not captured (Router view never rendered).

## Per-requirement verdict

- R-10-01 (tests+types): PASS (unit evidence; not UI parity)
- R-10-02 (three ui-select elements with aria-labels Subagent scope / Main scope / Main model): NOT VERIFIED — view did not render
- R-10-03 (no Edit-button / custom list; subagent scope pick updates sentence; screenshots): NOT VERIFIED — view did not render

## Blocker

The Router Overview did not render in the isolated instance even after clicking the Router sidebar button (confirmed via CDP Runtime.evaluate over ~2 min; page still shows workspace landing, 0 ui-select elements). Possibly the Router slot needs an interaction/route we have not triggered, or the isolated instance has the Router plugin loaded but not activated. Instance was not killed; background job bash-f0d7f78d2e474d93 is still running.

## Next steps for lead

Re-check the isolated instance (Router nav/slot activation, or navigate directly to the Router slot URL), then run the three live checks and capture 1440/390 screenshots, or kill the instance (job bash-f0d7f78d2e474d93) and retry.
