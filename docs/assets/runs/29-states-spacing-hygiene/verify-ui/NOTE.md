# verify-ui report provenance (Run 29 verification, round 2)

`report.json` in this directory was produced by the **committed**
`scripts/verify-ui.mjs` on the verifier's own fresh instance:

```
node scripts/verify-ui.mjs --run runs/29-states-spacing-hygiene/run.json --port 52362 --cdp 9420
[verify-ui] PASS — three tabs rendered on a new instance
```

Round 1 recorded this harness crashing (`TypeError: text.includes is not a
function`) because the two `document.body.innerText` call sites were not
invoked; that is fixed in c1a6a10 (lines 173/195). See
[../../../../runs/29-states-spacing-hygiene/verification.md](../../../../runs/29-states-spacing-hygiene/verification.md).

A verifier-local instrumented copy (same script plus logging, output to /tmp) is
kept at `../verify/verify-ui-instrumented.mjs` with its report at
`../verify/verify-ui-instrumented.json`; it shows each forced scenario paused
`/api/router/models` once and rendered the expected markers.
