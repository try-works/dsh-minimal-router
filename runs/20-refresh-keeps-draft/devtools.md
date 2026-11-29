# Run 20 — Effect UI DevTools session (shell wiring evidence)

DevTools server 4774 (`--dispatch`), instance 52280 with `localStorage.routerDevtools = "1"`.
Recorded 2026-11-29 during the S3 repair (atomic remount key + planOverviewRefresh).

## Editor-open path (draft survives, no remount)

Session `mx1rrvxa-k1` (Overview, browser, 18 entries). Tag order:

1. SessionStarted
2. Mounted /Overview
3. Update OpenEditor (changed)
4-6. SubscriptionStarted keydown, router:close-editor, router:overview-refreshed (the editor-open gated subscriptions become active)
7-9. AnnounceEditorState started -> EditorStateAnnounced -> ended (open:true)
10. Update SetDraft (changed)
11. Update RefreshedOverview (changed)  <- the refreshed-overview message landed
12. Update CloseEditor (changed)  <- later, the editor-closed step
13-15. SubscriptionStopped (all three)  <- gated subscriptions detached on close
16-18. AnnounceEditorState (open:false) started -> announced -> ended

So: OpenEditor -> RefreshedOverview with NO CloseEditor in between and NO remount (one session id).

## Editor-closed path (remount, no editor messages)

Session `mx1rsnyg-k3` (Overview, browser, 2 entries):

1. SessionStarted
2. Mounted /Overview

The editor-closed refresh produced a NEW session (the mount-key remount) with no OpenEditor/CloseEditor/RefreshedOverview messages - the page was replaced, not updated in place.

## dispatch/diff cross-check (repair commit c695be6)

Fresh controllable session `mx1sehj1-k1` (server 4774 --dispatch). `get_state` showed `editor: null`; `dispatch OpenEditor {key:"floorTps",value:"50"}` returned `{"outcomes":[{"_tag":"Updated","seq":3}],"applied":1,"of":1}`; `diff_state seq 3` returned `{"changes":[{"kind":"changed","path":["editor"],"before":null,"after":{"key":"floorTps","draft":"50"}}]}`. This is the live model transition the reviewer wanted, captured against the repaired bundle (grep confirms `planOverviewRefresh` is in the committed `packages/plugin/client/index.js`).