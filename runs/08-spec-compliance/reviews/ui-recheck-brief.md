# Run 08 post-approval UI re-check

Repo: /Users/erik/DEV/dsh-local-router. Independent reviewer: you did not write this code.
The earlier reviewer (run8-reviewer-d) APPROVED at commit 49f394d. Since then, user-requested changes landed. Audit commits 49f394d..f6185bb (HEAD).

## What changed
1. Removed the page header/breadcrumb/title above the Router tab bar (user called it a regression).
2. Chip editors: absolute overlay popover anchored inside the sentence that owns the chip (position:relative sentence, position:absolute card top:calc(100%-6px), z-index 20), compact card; option pick applies policy and closes (PickedOption).
3. floorTps editor: input[type=range] min=1 max=100 + live "N tps" indicator + Save/Cancel.
4. subagentScope chip: replaced ui-select with the same list popover; 3 options; auto-closes and applies.
5. Persistence: connection.json (0600), ledger/ledger.jsonl replayed on boot, session-routing.json per-session auto-routing.
6. Routing/Activity: defined empty states; RouterPage no longer short-circuits these tabs when empty; persisted history renders after restart.

## Verify
- Read the diff (git log --oneline 49f394d..HEAD; git diff 49f394d..HEAD -- packages/ui/src/Overview.ts packages/ui/src/EvidencePages.ts packages/plugin/lib/index.js packages/plugin/client).
- Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json
- Inspect captures with read_image in docs/assets/runs/08-spec-compliance/ui/post-review/: overview-no-header-1440.png, overview-popover-overlay-1440.png, floor-slider-popover-1440.png, subagent-scope-options-1440.png, subagent-scope-after-close-1440.png, routing-empty-state-1440.png, activity-empty-state-1440.png, routing-persisted-history-1440.png, activity-persisted-history-1440.png.
- Judge: header removal correct? popover truly overlays (no reflow)? slider bounded 1..100 with numeric indicator? scope options list vertical and auto-close? empty states defined and readable? history/credentials/session-routing persistence plausible from code + tests?

## Output
Write runs/08-spec-compliance/reviews/ui-recheck-report.md (only write allowed): verdict APPROVE / REVISE / BLOCK, findings by severity, capture observations. Reply with verdict + top findings (max 8).