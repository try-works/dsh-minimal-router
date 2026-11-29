# Run 20 S2A — live measurement (baseline defect)

Own instance: port 52280, DSH_ROUTER_DATA_DIR=/tmp/router-r20, OMLX_* unset, profile router-test.
Browser: headless Chrome 158, CDP 9350, user-data-dir /tmp/r20-chrome.

## Measured

1. Open Router -> open floor editor -> set draft "42" (range input + input event).
   before: popover present, range "42", label "FLOOR | × | 42 tps | Save | Cancel".
2. POST /api/router/policy (real change): floor 44->30, rev 2->3 (200 OK).
3. Click Refresh (button[aria-label="Refresh evidence"]).
   after: popover absent, range null -> draft lost.

## Mechanism (two independent causes)

- Outside-click close: instrumenting router:close-editor showed it fired exactly
  once on the Refresh click (closeEvents:1), closing the editor before any remount
  (RouterPage.ts onDocumentClick dispatches router:close-editor for any click
  outside [data-router-editor]/.router-chip, including the Refresh button).
- Remount path: tab-mounts.ts signatureForTab hashes projectOverview(overview)
  (everything except fetchedAt/staleAt, policy included), so a genuine policy
  change changes the signature and planTabs emits dispose+mount, re-running
  Overview.init and rebuilding editor/draft.

## Framework constraint

An @effect/ui root's props are fixed at mount (Renderer.Root exposes only
path/session/model()/send()/adopted; props run once before init). So option (a)
"pass the new payload as props" is realised as a router:overview-refreshed
document event the page subscribes to, not a literal prop re-delivery.

## Captures

- docs/assets/runs/20-refresh-keeps-draft/s2a-before-refresh.png
- docs/assets/runs/20-refresh-keeps-draft/s2a-after-refresh.png
