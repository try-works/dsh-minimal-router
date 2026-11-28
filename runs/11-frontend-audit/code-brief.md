# Run 11 — Effect UI code audit brief

Repo: /Users/erik/DEV/dsh-local-router. Independent auditor; do NOT change code or tests.

Audit every frontend component for Effect UI correctness:
- packages/ui/src/Overview.ts, EvidencePages.ts
- packages/plugin/client/index.ts, RouterPage.ts, mount.ts, keys.ts
- tests: packages/ui/src/*.test.ts, packages/plugin/client/*.test.ts

Check:
1. Html.component patterns: props/model/message Schemas, init, update handlers returning $.evolve only, view pure; no hidden mutable state outside the model.
2. Typed messages: every interaction goes through a tagged message; no ad-hoc DOM listeners mutating state; keys guard via isTypingTarget.
3. Story + Scene coverage per component: does each component have meaningful Story and Scene tests (state changes, not only render)? Flag components with none/shallow.
4. Lifecycle: mounts/dispose cleanup, subscriptions/timers cleaned, no stale closures.
5. Dead/duplicated code: unused messages/branches, duplicated chip/editor code, customElement bridge misuse.

Write runs/11-frontend-audit/code-audit.md: per-file table (file, finding, severity P0-P3, evidence line numbers), then top 10 issues and coverage gaps. Use file:line references; no speculation — read the code.
Reply with counts by severity + top 5 findings.