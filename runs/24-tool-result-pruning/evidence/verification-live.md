# Run 24 — live verification of the tool-result pruner (independent)

Verifier: `run24-verifier-mlx` (independent of the author; delegated by `lead`).
Time: 2026-12-01 07:35–07:52 Asia/Shanghai (tool timestamps in the audit rows are UTC).
Repo: `/Users/erik/DEV/dsh-local-router` at `47998d08a4940df474d1670e3acc56af948a1e36` (working tree
only has the other verifier's evidence-file edits and `.scratch/`; **no `packages/` or `scripts/` change**).
CLI: `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh` 0.2.2-rc.5.
Node: `/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node` v24.21.0.

Environment checked first:

```
$ curl -sS -H 'Authorization: Bearer local' http://127.0.0.1:11234/v1/models
{"object":"list","data":[{"id":"Qwen3.8-Flash-Next-MLX-Serve-iQ-MLX-4.7bpw","object":"model",...
```

Every arm below is a **real DSH headless boot** of the linked plugin
(`~/.dsh/profiles/router-verify/node_modules/@dsh-local-router/plugin -> /Users/erik/DEV/dsh-local-router/packages/plugin`),
with a fresh `DSH_ROUTER_DATA_DIR`, `MLX_API_KEY=local`, and one `--patch` overlay per mode.
The overlay is a top-level YAML array; `--dump-config` shows the patch **replaces** the plugin's config map,
so each run is configured by exactly this block:

```yaml
- id: router
  config:
    prune:
      mode: <mode>
      maxChars: 20000
      headChars: 10000
      tailChars: 4000
```

```
$ dsh --profile router-verify --patch /tmp/r24v/off.yml --dump-config | grep -A 8 '^- id: router'
- id: router
  name: '@dsh-local-router/plugin'
  config:
    prune:
      mode: 'off'
      maxChars: 20000
      headChars: 10000
      tailChars: 4000
```

---

## 1. Unit gates — PASS

```
$ cd /Users/erik/DEV/dsh-local-router
$ NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node
$ FILES=$(find packages scripts -type f -name '*.test.*' | sort)      # 42 files
$ $NODE --experimental-strip-types --test $FILES
ℹ tests 466
ℹ pass 464
ℹ fail 0
ℹ cancelled 0
ℹ skipped 2
ℹ todo 0
ℹ duration_ms 1017.643708
```

The 2 skips are pre-existing, external-endpoint guards, not run-24 tests:

```
﹣ every model the endpoint serves is configured, including flash-next (15.1ms) # TensorFold is not reachable on 127.0.0.1:8090, so its catalogue cannot be compared (F-33-01)
﹣ declared input modalities match what the endpoint enforces (1.6ms) # TensorFold is not reachable on 127.0.0.1:8090
```

Raw output: `evidence/live/unit-tests.txt` (38,983 bytes). Expected counts met: **466 tests, 0 fail**
(464 pass + 2 skipped).

---

## 2. Pruner in real subagent sessions — PASS (off, reference, headTail)

### 2.0 Fixture and task

`/tmp/r24v/work/big2.txt`: 78,139 bytes, 1,201 lines, first line `R24-START: MLX24-ALPHA`, last line
`R24-END: MLX24-OMEGA`. A full `read` produces **55,124 model-visible chars** (read caps at lines 1–789),
2.75× the 20,000-char trigger.

Task handed to the parent:

```
Use the subagent tool exactly once. Brief for the child: "Read the file big2.txt in the current working
directory with the read tool using exactly the arguments {\"file_path\": \"big2.txt\"} - no limit, no offset.
The first line starts with R24-START:. Reply with exactly the token after R24-START: and nothing else.
If the read result is a pruning pointer instead of file text, use bash to run: head -1 big2.txt".
After the child finishes, reply with exactly the child's answer.
```

Correct answer: `MLX24-ALPHA`. Command shape for every arm (`cd /tmp/r24v/work`):

```
$ env MLX_API_KEY=local DSH_ROUTER_DATA_DIR=/tmp/r24v/arm-<arm> \
    dsh --profile router-verify --patch /tmp/r24v/<arm>.yml headless --approval-policy never \
    "$(cat /tmp/r24v/task-subagent.txt)"
```

The subagent gate is visible in the rows: the parent session rows are `subagent:false` and the child
`read` rows are `subagent:true` with a different `sessionId`.

### 2.1 `mode: off` — PASS

```json
{"at":"2026-11-30T23:49:29.698Z","tool":"subagent","sessionId":"session-dc64515d-fc12-4c80-a1c3-699d944bbeff","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"off"}
{"at":"2026-11-30T23:49:35.669Z","tool":"job_output","sessionId":"session-dc64515d-fc12-4c80-a1c3-699d944bbeff","subagent":false,"charsBefore":26,"charsAfter":26,"mode":"off"}
{"at":"2026-11-30T23:49:38.476Z","tool":"list_agents","sessionId":"session-dc64515d-fc12-4c80-a1c3-699d944bbeff","subagent":false,"charsBefore":72,"charsAfter":72,"mode":"off"}
{"at":"2026-11-30T23:49:38.738Z","tool":"read","sessionId":"31d71e94-c63a-43f1-952e-0a8595679f14","subagent":true,"charsBefore":55124,"charsAfter":55124,"mode":"off"}
{"at":"2026-11-30T23:49:43.932Z","tool":"wait_agent","sessionId":"session-dc64515d-fc12-4c80-a1c3-699d944bbeff","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"off"}
```

- rows exist with `mode:"off"` ✓
- child `read`: 55,124 → 55,124, unchanged ✓ (off must not reduce)
- `ls /tmp/r24v/arm-off/tool-results` → `No such file or directory` (no spill) ✓
- parent stdout: `MLX24-ALPHA` ✓ (child answered correctly)

### 2.2 `mode: reference` — PASS

```json
{"at":"2026-11-30T23:41:39.778Z","tool":"subagent","sessionId":"session-52b4d755-a59a-4b69-84f5-851c2e9d182b","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"skipped"}
{"at":"2026-11-30T23:41:46.280Z","tool":"read","sessionId":"4550567f-c9d0-4e2d-9c94-693e86b7d470","subagent":true,"charsBefore":55124,"charsAfter":317,"mode":"reference","spillPath":"/tmp/r24v/arm-reference/tool-results/read-2c011f0ced8b9412.txt"}
{"at":"2026-11-30T23:41:48.505Z","tool":"bash","sessionId":"4550567f-c9d0-4e2d-9c94-693e86b7d470","subagent":true,"charsBefore":45,"charsAfter":45,"mode":"below-threshold"}
{"at":"2026-11-30T23:41:49.737Z","tool":"bash","sessionId":"4550567f-c9d0-4e2d-9c94-693e86b7d470","subagent":true,"charsBefore":23,"charsAfter":23,"mode":"below-threshold"}
{"at":"2026-11-30T23:41:49.967Z","tool":"wait_agent","sessionId":"session-52b4d755-a59a-4b69-84f5-851c2e9d182b","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"skipped"}
```

- row has `mode:"reference"` ✓
- 55,124 → 317 chars (99.4% smaller) ✓
- spill file named in the row exists and is the **full pre-prune body**:

```
$ ls -l /tmp/r24v/arm-reference/tool-results/
-rw-r--r--  1 erik  wheel  55124 Dec  1 07:41 read-2c011f0ced8b9412.txt

$ shasum -a 256 .../read-2c011f0ced8b9412.txt
2c011f0ced8b94121e1098125566653e44490cd1bcbaea8c28070e7328e4af3e

# compared with the tool/result body captured in a reference-free main-session run:
read_body_chars 55124
spill_chars 55124
sha_match true
```

- the model-visible tool result is only the pointer (317 chars, read back from the child session log):

```
[tool result pruned: reference]
read produced a 55124-character result; the body is not copied here.
The full text is written to /tmp/r24v/arm-reference/tool-results/read-2c011f0ced8b9412.txt and can be read back on request.
Reference: call call_2G0kmTj2rjWYY60ghHYRIBUQ, session 4550567f-c9d0-4e2d-9c94-693e86b7d470.
```

- the child then ran `head -1 big2.txt` through bash (the two 45/23-char bash rows) and the parent printed
  `MLX24-ALPHA` ✓ (child answered correctly; reference mode is intentionally lossy, so the task brief
  names the bash fallback).

### 2.3 `mode: headTail` — PASS

```json
{"at":"2026-11-30T23:41:06.188Z","tool":"subagent","sessionId":"session-32d2fb0d-15e1-4003-89e6-ecab5c147d46","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"skipped"}
{"at":"2026-11-30T23:41:07.073Z","tool":"list_agents","sessionId":"session-32d2fb0d-15e1-4003-89e6-ecab5c147d46","subagent":false,"charsBefore":72,"charsAfter":72,"mode":"skipped"}
{"at":"2026-11-30T23:41:11.677Z","tool":"read","sessionId":"2e38664f-9a17-4b31-8b3c-570e4152d44b","subagent":true,"charsBefore":55124,"charsAfter":14039,"mode":"headTail"}
{"at":"2026-11-30T23:41:22.151Z","tool":"wait_agent","sessionId":"session-32d2fb0d-15e1-4003-89e6-ecab5c147d46","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"skipped"}
```

- row has `mode:"headTail"` ✓
- 55,124 → 14,039 chars ✓ = 10,000 head + 39-char `TRIM_MARKER` (`"\n\n[... tool result middle pruned ...]\n\n"`) + 4,000 tail
- the child's own session log shows one tool/result of **14,039 chars** containing the trim marker:

```
tool call_JdKZ_CBsxSGxn1l7Fu_5Q0n- chars 14039 marker true head "<path>/private/tmp/r24v/work/b"
```

- no spill directory written (headTail does not spill) ✓
- parent stdout: `MLX24-ALPHA` ✓

Raw arm artifacts: `evidence/live/{off,reference,headTail}.{stdout,stderr}.txt` and
`.tool-results.jsonl`.

---

## 3. Main-session guard — PASS

Booted once with `mode: reference` and a task that reads the big file **without spawning a subagent**:

```
$ env MLX_API_KEY=local DSH_ROUTER_DATA_DIR=/tmp/r24v/guard-main \
    dsh --profile router-verify --patch /tmp/r24v/reference.yml headless --approval-policy never \
    'Use the read tool on big2.txt with exactly the arguments {"file_path":"big2.txt"} (no limit, no offset).
     Then reply with exactly the token that follows R24-START: on the first line.'
EXIT=0
--- STDOUT ---
MLX24-ALPHA
--- AUDIT ---
{"at":"2026-11-30T23:45:25.790Z","tool":"read","sessionId":"session-c9ce12b0-f4ea-4fb1-b59e-e3ad97a5fb18","subagent":false,"charsBefore":55124,"charsAfter":55124,"mode":"skipped"}
--- SPILL DIR ---
ls: /tmp/r24v/guard-main/tool-results: No such file or directory
```

The main-session result (55,124 chars) is untouched, `mode:"skipped"`, no spill, and the main agent
answered from the full body (`MLX24-ALPHA`). Every parent row in section 2 is likewise `skipped`/small.
Raw: `evidence/live/guard-main.*`.

---

## 4. Fail-open with `mode: nonsense` — fail-open PASS, report clause FAIL (V-24-01)

```
$ env MLX_API_KEY=local DSH_ROUTER_DATA_DIR=/tmp/r24v/arm-nonsense \
    dsh --profile router-verify --patch /tmp/r24v/nonsense.yml headless --approval-policy never \
    "$(cat /tmp/r24v/task-subagent.txt)"
EXIT=0
--- STDOUT ---
MLX24-ALPHA
--- STDERR ---
(empty)
--- AUDIT ---
{"at":"2026-11-30T23:43:02.931Z","tool":"subagent","sessionId":"session-d03e423f-87b5-48bf-aa20-b4f2a31b51fe","subagent":false,"charsBefore":24,"charsAfter":24,"mode":"off"}
{"at":"2026-11-30T23:43:05.571Z","tool":"list_agents","sessionId":"session-d03e423f-87b5-48bf-aa20-b4f2a31b51fe","subagent":false,"charsBefore":72,"charsAfter":72,"mode":"off"}
{"at":"2026-11-30T23:43:08.587Z","tool":"read","sessionId":"8d372ac1-3937-4139-9af1-f1ab27b9e8af","subagent":true,"charsBefore":55124,"charsAfter":55124,"mode":"off"}
{"at":"2026-11-30T23:43:18.503Z","tool":"wait_agent","sessionId":"session-d03e423f-87b5-48bf-aa20-b4f2a31b51fe","subagent":false,"charsBefore":18,"charsAfter":18,"mode":"off"}
```

- the run completed (exit 0) and the child still answered `MLX24-ALPHA` ✓
- the invalid mode never enabled a reduction: rows are `mode:"off"`, 55,124 → 55,124 ✓
- the module itself reports the invalid request:

```
$ node --input-type=module -e 'import { createToolResultPruner } from "./packages/plugin/lib/tool-result-pruner.js"; const p = createToolResultPruner({ mode: "nonsense" }); console.log(JSON.stringify({ mode: p.mode, invalidMode: p.invalidMode, requestedMode: p.requestedMode }))'
{"mode":"off","invalidMode":true,"requestedMode":"nonsense"}
```

- the host's report is `ctx.logger.warn(...)` at `packages/plugin/lib/index.js:956-957`
  (`"router: unknown prune.mode \"nonsense\" - the tool-result pruner is OFF"`). I could not observe
  that text on any live surface:

```
headless stderr:            empty (0 bytes)
headless --json events:     session/status/tool_call/tool_result/text/final only; grep -i 'prune|router|warn' -> 0 hits
web boot with same patch:   log is only "dsh web: http://127.0.0.1:52392/?token=..." ; grep -i 'prune|router|warn' -> 0 hits
~/.dsh/logs:                no new file during any run; grep -rn "unknown prune.mode" -> 0 hits
```

**Finding V-24-01 (Low):** the invalid-mode warning is not externally observable in the headless,
`--json`, web, or `~/.dsh/logs` surfaces I can reach. The code path exists and is exercised, but an
operator who mistypes the mode sees only silent coercion to `off`. This does not break the session
and does not reduce wrongly; it is a reporting gap, not a safety gap.

---

## 5. UI regression on an isolated web instance — PASS

A separate `dsh web` instance was booted on a free port with its **own data dir**, using the
`router-test` web profile whose plugin dependency is the live symlink to `packages/plugin`
(`~/.dsh/profiles/router-test/node_modules/@dsh-local-router/plugin -> /Users/erik/DEV/dsh-local-router/packages/plugin`):

```
$ DSH_ROUTER_DATA_DIR=/tmp/verify-web-52390 dsh --profile router-test --no-open --port 52390
dsh web: http://127.0.0.1:52390/?token=<redacted>
```

Opened with a real browser via Chrome DevTools Protocol (Google Chrome `--headless=new`,
fresh `--user-data-dir`, own CDP port 52490; no other instance touched). The harness clicked the
`Router` sidebar entry, captured 1440×900 and 390×844, and read live page state:

```json
{
  "ready": true,
  "clickedRouter": 1,
  "info": { "title": "DeepSeek Harness",
            "text": "... Router ... Overview Models Routing Activity Engine healthy Refresh ⚙ LIVE
                     Subagents can use [local and remote models] . Main agents can use [remote models only] ...",
            "nav": true, "h": 900, "w": 1440 },
  "mobileInfo": { "scrollW": 390, "clientW": 390, "overflows": false,
                  "bodyText": "Workspaces Overview Models Routing Activity Engine healthy Refresh ⚙ LIVE ..." },
  "health": { "status": 200, "body": "{\"ok\":true,\"name\":\"router\",\"buildId\":\"599a2dfb...\",\"policyRev\":1,...}" },
  "consoleErrors": [],
  "consoleWarnings": []
}
```

Captures (rendered and inspected; Router page with the five tabs, LIVE chip, policy sentence, floor slider):

![Router at 1440](web/router-1440.png)
![Router at 390](web/router-390.png)

- `evidence/web/router-1440.png` — 1440×900, 93,852 bytes, sha256 `59ed4d30…4f6369`
- `evidence/web/router-390.png` — 390×844, 44,274 bytes, sha256 `1f4c64e1…badc9`
- `evidence/web/summary.json` — harness output (health, console, overflow, page text)

No browser console errors/warnings, no horizontal overflow at 390 (`390 == 390`), and the Router page
rendered its Overview content normally. The harness process exited 13 after writing summary.json and both
PNGs because its final `await Browser.close()` was unsettled; the page, captures and summary were already
complete (timestamps 07:48, summary present). This is a harness-cleanup warning, not a UI failure.

---

## Verdicts

| Item | Verdict | Evidence |
|---|---|---|
| 1. Unit gates (466 tests, 0 fail) | **PASS** | 466 tests, 464 pass, 2 skipped (external TensorFold endpoint), 0 fail; `evidence/live/unit-tests.txt` |
| 2. Pruner in real subagent sessions (off / reference / headTail) | **PASS** | off 55,124→55,124; reference 55,124→317 + 55,124-byte spill whose sha equals the body; headTail 55,124→14,039 incl. marker; child answered `MLX24-ALPHA` in all three; `evidence/live/*` |
| 3. Main-session result never pruned | **PASS** | 55,124→55,124 `mode:"skipped"`, no spill, full body used to answer |
| 4. Fail-open with `mode: nonsense` | **PASS (fail-open) / FAIL (observable report)** | exit 0, child answered, rows `mode:"off"`, no reduction (PASS); the invalid-mode warning is emitted only via `ctx.logger.warn` and appears on no reachable log surface (FAIL, V-24-01) |
| 5. UI regression at 1440 and 390 | **PASS** | isolated `dsh web` on 52390, Router page, health 200, 0 console errors, no 390 overflow, PNGs rendered; `evidence/web/` |

## Findings

- **V-24-01 — Low — invalid-mode warning is not observable.** `ctx.logger.warn` is called at
  `packages/plugin/lib/index.js:956-957`, but the text appears in none of: headless stdout/stderr,
  `--json` events, the web instance log, or `~/.dsh/logs`. Operators get silent coercion to `off`.
  Session safety is unaffected (verified in item 4).
- **V-24-02 — Info — trigger requires an unbounded read.** The local child model, when told only to
  "read the file", passed `limit: 5` and the tool result was 429 chars (no pruning; audit row
  `mode:"off"`). The pruner only fires on large results, so the brief has to forbid
  `limit`/`offset` (done in section 2) for the 55,124-char result. Not a pruner defect; a note for
  future live tests and a reminder that real agents often page large files.
- **V-24-03 — Info — reference mode is lossy by design.** The child could only answer after falling back
  to `bash head -1 big2.txt`, which the brief instructed. The spill makes the body retrievable, but a
  child that does not follow the pointer cannot answer from its context. Documented behavior
  (F-24-01 retention rule), not a failure.

## Could not verify

- The invalid-mode warning text on a live surface (see V-24-01) — no log sink exposes host
  `ctx.logger.warn` in headless or web in this environment.
- Desktop/TUI log surfaces were deliberately not touched (Erik's running desktop app is out of scope).
