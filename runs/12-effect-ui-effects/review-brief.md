# Run 12 review brief (Effect UI Commands)

Repo: /Users/erik/DEV/dsh-local-router. Independent reviewer; no code changes.

- Diff: git show dc8b979 plus the follow-up docs commit; focus packages/ui/src/Overview.ts, RouterPage.ts, tests.
- Verify: update/init pure (no fetch/CustomEvent); SavePolicy Command args/body; PolicySaved replaces server policy; PolicySaveFailed sets saveError without rev bump; untyped router:policy-save-failed listener removed; Story tests resolve success/409 and assert fetch not called; Scene inline error.
- Run full suite + both tsc configs; read runs/12-effect-ui-effects/verification.md and the live capture docs/assets/runs/12-effect-ui-effects/policy-command-write-1440.png.
- Verdict APPROVE/REVISE/BLOCK + findings by severity. Write runs/12-effect-ui-effects/review.md.
Reply with verdict + max 5 findings.