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
## Traceability and reviews

Every new run records:

- `requirements[]` — ID, statement, implementation, named tests, review IDs, coverage.
- `reviews[]` — one row per verdict (a reviewer can have several): reviewer, scope,
  verdict, date, commit, findings, repairs.

R0 and R6b on the Paper run page mirror these arrays. A requirement is covered only
with code + named test + review. The validator checks the shape and that Review/Done
has a registered verdict.
## Plans, summaries, verification

Each requirement also carries `plan: { red, green, refactor, verification }`; the
run page mirrors it on R1b. `verification` records the dedicated subagent, the
separate DSH instance, commands, result and evidence; R2c is the implementation
summary. A run is not Reviewable without plans/summary, and not Done without a
passing separate-instance verification.
## Agent roster

`agents[]` records name, role, provider/model, reasoning effort, stage,
continuable and status. R8 mirrors it. Verifier and reviewer are separate agents
from the author; reuse them for repairs.
## Comprehensive requirement specs

New runs set `specVersion: 3` and each requirement carries:

- title/description/rationale/priority
- acceptance (Given/When/Then)
- dependencies/outOfScope/risks
- phases[] with tasks[]; every task has role, status, TDD (red/green/refactor) and verification
- verification, implementationSummary, reviews, coverage

See `runs/requirement-template.json`. Paper mirrors each requirement on **R1c**.
For specVersion 3, each requirement must also define `architecture` (changes/status/
Paper rows), `ui` (screens/components/states/viewports/captures, or none + R7c),
and `stack` (Effect, Effect UI, UI SDK, Alchemy Domain primitives + other services).
