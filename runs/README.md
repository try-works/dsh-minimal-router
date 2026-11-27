# Run state files

One JSON file per run: `runs/<NN-slug>/run.json`. It is the running record of
stages, todos, statuses and gates. Paper remains the review surface; this file is
the machine-readable state the agent updates at each gate.

Statuses: `intent → promoting → ready → in_progress → review → done`; `blocked`
is a tag. A stage/todo is `pending | in_progress | done | blocked`.

Update it at run start, gate changes, review, closeout, and whenever a todo is
completed. Validate it against `run-state.schema.json`. Never mark a run
`done` without `review.userApproval: "approved"`, an approval date and a
`closeout.receipt`.

Run 01 is archived as `runs/01-m0-mount-spike/run.json`; Run 02 is the live
example.
