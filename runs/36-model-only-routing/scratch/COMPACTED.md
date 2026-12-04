# Run 36 — compaction notes (2026-12-04 21:10)

The fan-out was stopped after the oMLX saturation incident (A-36-04: five subagents
on one local model at ~5 tps each). Children were told to write <=25-line handoffs
here; the backend was told to write runs/36-model-only-routing/backend.md.

In-flight code at stop time: packages/plugin/lib/route-application.js only
(190 insertions / 164 deletions - the decide()-only-applies-what-decide-returned
rewrite). Preserved in git stash "run36 in-flight: route-application.js". Nothing
else was modified: no domain slice, no routing.js slice, no probe slice.

Restart rule: do NOT resume these children. Spawn fresh agents with a <=25-line
brief that points at backend.md/handoffs and the plan slices; pin each child to a
REMOTE provider/model so the local pool is not shared, and run at most one local
job at a time.
