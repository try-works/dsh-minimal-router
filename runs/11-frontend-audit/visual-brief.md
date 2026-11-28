# Run 11 — visual/design-system audit brief

Repo: /Users/erik/DEV/dsh-local-router. Independent auditor; do NOT change code.

A live instance is running: http://127.0.0.1:52220/?token=oq3DjXomhwGMsqjpu0oE5LLpTPAhIUJ9z3V9wBqxrdg
Chrome DevTools is on http://127.0.0.1:9333. Helper scripts: /tmp/capture-route.mjs <url> <out> <w> <h> <tab> and /tmp/capture-ui-select.mjs <url> <out> <w> <h> <eval>. If Chrome is not reachable, start headless Chrome with --remote-debugging-port=9333.

Capture and judge at 1440x900 and 390x844: Overview, Models, Routing, Activity, Engine, and the Router settings section if reachable. Save captures under docs/assets/runs/11-frontend-audit/ (only write here).
Compare against:
- Paper p-2-0 canonical screens (read-only; mcp__paper__get_screenshot/get_jsx on artboards D1–D5) — use get_basic_info for ids.
- Existing accepted captures docs/assets/runs/08-spec-compliance/ui/*.png as the implementation baseline.
Report visual/design-system findings: spacing rhythm, typography scale/line-height, color/token mismatches, alignment, borders/radii, hierarchy, responsive breakpoints, empty/loading states, interactive affordances (chips/selects), focus visibility.
Write runs/11-frontend-audit/visual-audit.md: capture paths per screen/viewport, a table of findings (screen, issue, severity, evidence), and top 10.
Reply with counts + top 5 findings.