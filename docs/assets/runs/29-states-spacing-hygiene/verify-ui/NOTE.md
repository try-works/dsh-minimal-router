# verify-ui report provenance (Run 29 verification)

`report.json` in this directory was produced by a **verifier-local copy** of
`scripts/verify-ui.mjs`, not by the committed script.

The committed script crashes before it writes the report:

```
node scripts/verify-ui.mjs --run runs/29-states-spacing-hygiene/run.json --port 52354 --cdp 9416
TypeError: text.includes is not a function
    at Object.ok (scripts/verify-ui.mjs:162:24)
    at scripts/verify-ui.mjs:196:29
exit 1 — no report.json
```

Cause: lines 173, 175 and 195 evaluate `(()=>document.body.innerText)` **without**
the trailing `()`, so CDP evaluates an arrow function, not its body
(`Runtime.evaluate` raw: `{"type":"function","value":{}}`).

Local fix applied only to the copy: append `()` at the two occurrences. With
that, the same command PASSES on port 52360 / CDP 9419 and writes this report.

This is **F-29-V1** in [../../../../runs/29-states-spacing-hygiene/verification.md](../../../../runs/29-states-spacing-hygiene/verification.md).
The report proves the sweep's logic works; it is not evidence that the committed
harness works.
