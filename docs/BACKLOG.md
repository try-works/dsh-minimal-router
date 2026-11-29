# Backlog — intents on T5 (no run page yet)

Paper is the record; this file only mirrors the T5 intent rows so git carries the
same list. An intent becomes a T1 card when its run page exists (docs/WORKFLOW.md).

| Intent | Title | Area | Source | T5 node ids |
| --- | --- | --- | --- | --- |
| T-025 | Refresh with real data drops an open draft | ui · M3 · tab mount signature | F-19-01, carried from Run 19 | row `RRR-0` (id `RRY-0`, title `RRV-0`) |

## T-025 — Refresh with real data drops an open draft

A Refresh that observes a real change in the overview payload still remounts the
Overview tab, so a chip editor open at that moment is discarded together with its
draft. The tab signature was narrowed in Run 19 to ignore the volatile clocks
(`fetchedAt`/`staleAt`), which stops needless remounts; the remaining case is a
payload that genuinely changed. Options to investigate before a plan:

- keep the tab mounted and let the new payload flow in as props, so the editor
  survives (needs the page to re-render on props rather than remount);
- keep the remount and survive it by holding the draft outside the page (the shell)
  for the duration of an edit;
- remount only when the editor is closed, deferring a genuine refresh while a draft
  is dirty and surfacing that state.

Acceptance sketch: with an editor open and a payload that changes, the draft and
its editor survive (or the refresh is visibly deferred), and no data is lost.
