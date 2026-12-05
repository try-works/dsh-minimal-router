import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const file = resolve(process.argv[2] ?? "runs/02-m1-policy-domain/run.json")
const run = JSON.parse(readFileSync(file, "utf8"))
const errors = []
const statuses = ["intent", "promoting", "ready", "in_progress", "review", "done", "blocked"]
const itemStatuses = ["pending", "in_progress", "done", "blocked"]

if (run.version !== 1) errors.push("version must be 1")
if (!/^[0-9]{2}-[a-z0-9-]+$/.test(run.run ?? "")) errors.push("run must be NN-slug")
if (!statuses.includes(run.status)) errors.push("invalid run.status")
if (!run.paper?.pageId) errors.push("paper.pageId required")
for (const [stage, value] of Object.entries(run.stages ?? {})) {
  if (!["pending", "in_progress", "done", "blocked"].includes(value.status)) errors.push(stage + ": invalid status")
  for (const todo of value.todos ?? []) {
    if (!todo.id || !todo.text) errors.push(stage + ": todo id/text required")
    if (!itemStatuses.includes(todo.status)) errors.push(stage + "/" + todo.id + ": invalid status")
  }
}
if (run.specVersion === 3) {
  if (!Array.isArray(run.stateMachines) || run.stateMachines.length === 0) errors.push("specVersion 3 requires stateMachines[]")
  for (const req of run.requirements ?? []) {
    for (const key of ["architecture","ui","stack"]) {
      if (!req[key]) errors.push((req.id ?? "requirement") + ": " + key + " required")
    }
    if (req.architecture?.status === "changed" && (req.architecture.changes ?? []).length === 0) errors.push((req.id ?? "requirement") + ": architecture changes required")
    if (req.ui?.status === "changed") {
      if ((req.ui.screens ?? []).length === 0) errors.push((req.id ?? "requirement") + ": UI screens required")
      if ((req.ui.states ?? []).length === 0) errors.push((req.id ?? "requirement") + ": UI states required")
      if ((req.ui.captures ?? []).length === 0) errors.push((req.id ?? "requirement") + ": UI captures required")
    }
    const primitives = ["effect","effectUi","uiSdk","alchemyDomain","other"].reduce((n,k)=>n+((req.stack?.[k] ?? []).length),0)
    if (primitives === 0 && (req.stack?.notes ?? []).length === 0) errors.push((req.id ?? "requirement") + ": stack primitives or notes required")
  }
}

// A run is only visible to Owner through its T1 card: a run page without a card
// is invisible work, and the workflow forbids a card without a run page.
if (run.status !== undefined && ["review", "done"].includes(run.status)) {
  if (typeof run.paper?.t1Card !== "string" || !/^[A-Z0-9-]+$/.test(run.paper.t1Card)) {
    errors.push("paper.t1Card required (the T1 card node id) once the run reaches Review")
  }
  if (typeof run.paper?.t1Column !== "string" || run.paper.t1Column.length === 0) {
    errors.push("paper.t1Column required (ready | in_progress | review | done)")
  }
}

if (run.specVersion === 2) {
  for (const req of run.requirements ?? []) {
    for (const key of ["description","acceptance","phases"]) {
      if (req[key] === undefined || (Array.isArray(req[key]) && req[key].length === 0)) errors.push((req.id ?? "requirement") + ": " + key + " required")
    }
    for (const phase of req.phases ?? []) {
      if (!phase.tasks || phase.tasks.length === 0) errors.push((req.id ?? "requirement") + "/" + (phase.id ?? "phase") + ": tasks required")
      for (const task of phase.tasks ?? []) {
        if (!task.tdd?.red?.length || !task.tdd?.green?.length || !task.tdd?.refactor?.length) errors.push((req.id ?? "requirement") + "/" + (task.id ?? "task") + ": tdd required")
        if (!task.verification?.length) errors.push((req.id ?? "requirement") + "/" + (task.id ?? "task") + ": verification required")
      }
    }
  }
}

if (Array.isArray(run.requirements)) {
  for (const req of run.requirements) {
    if (!req.id || !(req.text || req.title)) errors.push("requirement id/text required")
    if (!["covered", "partial", "uncovered"].includes(req.status)) errors.push((req.id ?? "requirement") + ": invalid coverage")
    for (const key of ["implementation", "tests", "reviews"]) {
      if (!Array.isArray(req[key]) || req[key].length === 0) errors.push((req.id ?? "requirement") + ": " + key + " required")
    }
  }
}
if (Array.isArray(run.reviews)) {
  for (const rev of run.reviews) {
    if (!rev.reviewer || !rev.scope || !rev.date || !rev.commit) errors.push("review: reviewer/scope/date/commit required")
    if (!["approve", "revise", "invalid", "pending"].includes(rev.verdict)) errors.push("review: invalid verdict")
  }
}
if ((run.status === "review" || run.status === "done") && Array.isArray(run.requirements) && run.requirements.length > 0) {
  if (!Array.isArray(run.reviews) || run.reviews.length === 0) errors.push("review/done requires a review register")
  else if (run.status === "done" && !run.reviews.some((r) => r.verdict === "approve")) errors.push("done requires an approve verdict")
}

// State-machine gate: Review/Done must record the p-G-0 impact and may not
// carry an entry that still needs updating.
if ((run.status === "review" || run.status === "done") && run.stateMachineGate !== "pre-policy") {
  const machines = run.stateMachines
  const impact = run.stateMachineImpact
  const impactNone =
    impact !== null && typeof impact === "object" && impact.status === "none" &&
    typeof impact.reason === "string" && impact.reason.length > 0
  if (!Array.isArray(machines) && !impactNone) {
    errors.push("state gate: stateMachines[] or stateMachineImpact{none,reason} required")
  }
  if (Array.isArray(machines)) {
    for (const entry of machines) {
      if (!entry.id || !entry.boardId) errors.push("state gate: entry needs id + boardId")
      if (!["updated", "none", "not-updated"].includes(entry.status)) errors.push("state gate: invalid entry status")
      if (entry.status === "updated" && !entry.evidence) errors.push("state gate: updated entry needs evidence")
      if (entry.status === "not-updated") errors.push("state gate: " + (entry.id ?? "SM") + " not updated on p-G-0")
    }
  }
}

if (run.status === "done") {
  if (run.review?.userApproval !== "approved") errors.push("done requires review.userApproval=approved")
  if (!run.review?.approvedAt || !run.review?.approvedBy) errors.push("done requires approvedAt/approvedBy")
  if (run.closeout?.status !== "done") errors.push("done requires closeout.status=done")
  if (!run.closeout?.receipt) errors.push("done requires closeout.receipt")
}

const stageRows = Object.entries(run.stages ?? {}).map(([key, value]) => {
  const done = (value.todos ?? []).filter((t) => t.status === "done").length
  const total = (value.todos ?? []).length
  return key + " " + value.status + " " + done + "/" + total
})
console.log(run.run + " — " + run.title)
console.log("status: " + run.status + " · paper: " + run.paper?.pageId)
console.log(stageRows.join("\n"))
for (const [stage, value] of Object.entries(run.stages ?? {})) {
  const next = (value.todos ?? []).find((t) => t.status === "pending" || t.status === "in_progress")
  if (next) console.log("next " + stage + ": " + next.id + " — " + next.text)
}
if (errors.length) {
  console.error("INVALID: " + errors.join("; "))
  process.exit(1)
}
console.log("valid")