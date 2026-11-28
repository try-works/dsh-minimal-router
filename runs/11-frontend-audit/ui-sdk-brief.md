# Run 11 — UI SDK + tokens audit brief

Repo: /Users/erik/DEV/dsh-local-router. Independent auditor; do NOT change code.

Part A — UI SDK usage:
- Inventory @ui-sdk/web primitives available in node_modules/@ui-sdk/web/dist (list component modules).
- Inventory what the Router UI actually uses: search packages/ui/src, packages/plugin/client for Html.customElement, "ui-select", "ui-sdk", and hand-built controls (chips, popovers, toggles, segmented controls, dialogs, lists).
- For each interactive control: does a shipped UI SDK primitive exist? Is it used? If hand-built, is that justified (no primitive) or a replacement?
- Check bridge correctness: tag, properties/events schemas match the vendor element; props set beside attributes; events handled.
- Check client entry imports (packages/plugin/client/index.ts) cover the components used.

Part B — design tokens + theme:
- Scan packages/ui/src and packages/plugin/client for hardcoded colors (#hex, rgb), font-family stacks, font sizes, spacing, radii, shadows.
- Read Paper p-4-0 (read-only; use mcp__paper__get_basic_info/get_jsx on page p-4-0) for the canonical token rows; map each hardcoded value to the nearest p-4-0 token or flag "no token".
- Theme consistency: light theme only? any dark-mode assumptions/var(--dsw-*) usage; contrast issues.
Write runs/11-frontend-audit/ui-sdk-audit.md and runs/11-frontend-audit/tokens-audit.md with tables (file:line, value, expected token, severity).
Reply with counts + top 5 findings each part.