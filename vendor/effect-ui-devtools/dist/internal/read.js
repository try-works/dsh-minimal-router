import * as MessageLog from "@effect/ui/MessageLog";
import * as Predicate from "effect/Predicate";
const updateTags = /*#__PURE__*/new Set(["Update", "Failed", "PropsChanged", "QueryChanged"]);
const commandTags = /*#__PURE__*/new Set(["CommandStarted", "CommandAwaiting", "CommandEnded", "CommandInterrupted", "CommandDropped", "SendDropped"]);
const instanceTags = /*#__PURE__*/new Set(["Mounted", "Unmounted", "Waiting"]);
export const matches = (entry, filter) => {
  switch (filter) {
    case "all":
      return true;
    case "messages":
      return updateTags.has(entry._tag) || commandTags.has(entry._tag) || instanceTags.has(entry._tag);
    case "commands":
      return commandTags.has(entry._tag) || isIssuing(entry) && entry.commands.length > 0 || issuedOf(entry) !== undefined;
  }
};
export const isIssuing = entry => entry._tag === "Update" || entry._tag === "Mounted";
export const isRun = entry => entry._tag === "CommandStarted" || entry._tag === "CommandEnded" || entry._tag === "CommandInterrupted" || entry._tag === "CommandAwaiting" || entry._tag === "CommandDropped";
export const issuedOf = entry => isRun(entry) ? entry.issued : entry._tag === "Failed" ? entry.issued : undefined;
export const tagOf = value => Predicate.hasProperty(value, "_tag") && typeof value._tag === "string" ? value._tag : undefined;
export const nameOf = path => {
  const boundary = path.lastIndexOf("]/");
  if (boundary !== -1) return path.slice(boundary + 2);
  const bracket = path.indexOf("[");
  return bracket === -1 ? path.slice(1) : path.slice(path.lastIndexOf("/", bracket) + 1);
};
export const labelOf = entry => {
  switch (entry._tag) {
    case "Update":
      return {
        text: tagOf(entry.message) ?? "Update"
      };
    case "SessionStarted":
      return {
        text: "SessionStarted",
        detail: entry.app
      };
    case "FetchStarted":
      return {
        text: "FetchStarted",
        detail: entry.query
      };
    case "QueryChanged":
      return {
        text: "QueryChanged",
        detail: entry.name
      };
    case "Failed":
      return {
        text: "Failed",
        detail: entry.name === undefined ? entry.in : entry.in + " " + entry.name,
        tone: "bad"
      };
    case "LayerFailed":
      return {
        text: "LayerFailed",
        tone: "bad"
      };
    case "SubscriptionStarted":
    case "SubscriptionStopped":
      return {
        text: entry._tag,
        detail: subscriptionText(entry)
      };
    case "MountStarted":
      return {
        text: "MountStarted",
        detail: entry.name
      };
    case "MountEnded":
      return {
        text: "MountEnded",
        detail: entry.name,
        tone: entry.reason === "failed" ? "bad" : undefined
      };
    case "CommandStarted":
      return {
        text: entry.name,
        detail: "started"
      };
    case "CommandAwaiting":
      return {
        text: entry.name,
        detail: "waiting",
        tone: "open"
      };
    case "CommandEnded":
      return {
        text: entry.name,
        detail: reasonText.ended
      };
    case "CommandInterrupted":
      return {
        text: entry.name,
        detail: reasonText[entry.reason],
        tone: "bad"
      };
    case "CommandDropped":
      return {
        text: entry.name,
        detail: reasonText.server,
        tone: "bad"
      };
    case "SendDropped":
      return {
        text: "SendDropped",
        detail: entry.owner,
        tone: "bad"
      };
    default:
      return {
        text: entry._tag
      };
  }
};
export const rowOf = (session, entry) => {
  const label = labelOf(entry);
  if (entry._tag !== "CommandStarted") return label;
  const run = session.run(entry.issued);
  return run !== undefined && run.end === undefined ? {
    ...label,
    detail: "running",
    tone: "open"
  } : label;
};
export const subscriptionText = subscription => subscription.deps === null ? subscription.name : subscription.name + " " + JSON.stringify(subscription.deps);
export const instanceOf = entry => "instance" in entry ? entry.instance : undefined;
export const statusesOf = summary => {
  const statuses = [];
  for (const {
    count,
    reason
  } of summary.ended) {
    statuses.push({
      text: count + " " + reasonText[reason],
      tone: reasonTone[reason] === "bad" ? "bad" : undefined
    });
  }
  if (summary.running > 0) {
    statuses.push({
      text: summary.running + " running",
      tone: "open"
    });
  }
  if (summary.waiting > 0) {
    statuses.push({
      text: summary.waiting + " waiting",
      tone: "open"
    });
  }
  if (summary.unmounted !== undefined) {
    statuses.push({
      text: "unmounted",
      tone: "bad"
    });
  }
  return statuses;
};
export const toneOf = summary => summary.ended.some(({
  reason
}) => reasonTone[reason] === "bad") ? "bad" : summary.running + summary.waiting > 0 ? "open" : undefined;
export const duration = ms => ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(1) + " s";
export const position = ms => {
  if (ms < 1000) return duration(ms);
  const total = Math.round(ms);
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor(total / 1000) % 60;
  return minutes + ":" + String(seconds).padStart(2, "0") + "." + String(total % 1000).padStart(3, "0");
};
export const markOf = entry => {
  if (entry._tag !== "Outside" && isFailure(entry)) return "bad";
  switch (entry._tag) {
    case "Update":
      return "message";
    case "CommandStarted":
    case "CommandAwaiting":
      return "start";
    case "CommandEnded":
      return "end";
    case "CommandInterrupted":
    case "CommandDropped":
    case "SendDropped":
      return "bad";
    case "Mounted":
      return "mount";
    case "Unmounted":
      return "unmount";
    default:
      return "ring";
  }
};
export const isFailure = entry => entry._tag === "Failed" || entry._tag === "LayerFailed" || entry._tag === "MountEnded" && entry.reason === "failed";
export const refOf = (session, seq) => ({
  seq,
  entry: session.resolve(seq)
});
export const summaryOf = entry => {
  if (entry._tag === "Outside") return "outside the buffer";
  const label = labelOf(entry);
  return entry._tag === "Update" ? "Update " + label.text : [label.text, label.detail].filter(Boolean).join(" ");
};
const sourceLink = (session, seq) => {
  const link = session.back(seq).find(link => link.rel === "source");
  return link === undefined ? undefined : refOf(session, link.seq);
};
const runSteps = (session, issuing, index, selected) => {
  const steps = [];
  const run = session.run({
    seq: issuing.seq,
    index
  });
  if (run === undefined) return steps;
  if (run.start !== undefined) {
    steps.push({
      _tag: "Started",
      ref: refOf(session, run.start),
      selected: run.start === selected
    });
  } else steps.push({
    _tag: "NotStarted",
    ended: run.end !== undefined
  });
  for (const link of session.forward(issuing.seq)) {
    if (link.rel === "source" && link.index === index) {
      steps.push({
        _tag: "Result",
        ref: refOf(session, link.seq)
      });
    }
  }
  if (run.end === undefined) {
    steps.push({
      _tag: "Running",
      since: run.start === undefined ? undefined : refOf(session, run.start)
    });
    return steps;
  }
  const end = refOf(session, run.end);
  steps.push({
    _tag: "End",
    ref: end,
    selected: run.end === selected,
    after: end.entry._tag === "Outside" ? undefined : end.entry.at - issuing.at
  });
  if (end.entry._tag === "CommandInterrupted" && end.entry.causedBy !== undefined) {
    steps.push({
      _tag: "CausedBy",
      ref: refOf(session, end.entry.causedBy)
    });
  }
  return steps;
};
const groupOf = (session, issued) => {
  const issuing = session.resolve(issued.seq);
  return isIssuing(issuing) ? issuing.commands[issued.index]?.group : undefined;
};
const stoppedBy = (session, issuing) => {
  const byCommand = new Map();
  const unattributed = [];
  for (const link of session.forward(issuing.seq)) {
    if (link.rel !== "causedBy") continue;
    const ref = refOf(session, link.seq);
    const end = ref.entry;
    if (end._tag !== "CommandInterrupted") continue;
    const group = groupOf(session, end.issued);
    const candidates = end.reason !== "interrupt" ? [] : issuing.commands.flatMap((command, index) => command._tag === "Interrupt" && command.name === end.name && (group === undefined || command.group === null || command.group === group) ? [index] : []);
    if (candidates.length === 1) {
      const list = byCommand.get(candidates[0]) ?? [];
      list.push(ref);
      byCommand.set(candidates[0], list);
    } else unattributed.push(ref);
  }
  return {
    byCommand,
    unattributed
  };
};
const issuingSteps = (session, issuing, selected, only) => {
  const steps = [];
  if (issuing._tag === "Update") {
    steps.push({
      _tag: "Source",
      source: issuing.source,
      link: sourceLink(session, issuing.seq)
    });
  } else if (issuing.causedBy !== undefined) {
    steps.push({
      _tag: "Link",
      rel: "causedBy",
      ref: refOf(session, issuing.causedBy)
    });
  }
  const {
    byCommand,
    unattributed
  } = stoppedBy(session, issuing);
  steps.push({
    _tag: "Entry",
    ref: {
      seq: issuing.seq,
      entry: issuing
    },
    selected: issuing.seq === selected,
    stopped: unattributed
  });
  issuing.commands.forEach((command, index) => {
    if (only !== undefined && index !== only) return;
    if (command._tag === "Interrupt") {
      steps.push({
        _tag: "Command",
        index,
        command,
        stopped: byCommand.get(index) ?? []
      });
      return;
    }
    steps.push({
      _tag: "Command",
      index,
      command,
      stopped: []
    });
    steps.push(...runSteps(session, issuing, index, selected));
  });
  return steps;
};
export const chainOf = (session, entry) => {
  if (isIssuing(entry)) return issuingSteps(session, entry, entry.seq);
  const issued = issuedOf(entry);
  if (issued !== undefined) {
    const issuing = session.resolve(issued.seq);
    if (isIssuing(issuing)) {
      const steps = issuingSteps(session, issuing, entry.seq, issued.index);
      if (entry._tag === "CommandAwaiting" || entry._tag === "CommandDropped") {
        steps.push({
          _tag: "Entry",
          ref: {
            seq: entry.seq,
            entry
          },
          selected: true
        });
      }
      return steps;
    }
  }
  const steps = [];
  for (const link of session.back(entry.seq)) {
    steps.push({
      _tag: "Link",
      rel: link.rel,
      ref: refOf(session, link.seq)
    });
  }
  steps.push({
    _tag: "Entry",
    ref: {
      seq: entry.seq,
      entry
    },
    selected: true
  });
  const named = session.forward(entry.seq).map(link => ({
    ...link,
    entry: session.resolve(link.seq)
  }));
  if (named.length > 0) steps.push({
    _tag: "Names",
    links: named
  });
  return steps;
};
export const inRun = step => step._tag === "Command" ? step.command._tag !== "Interrupt" : step._tag === "Started" || step._tag === "NotStarted" || step._tag === "Result";
export const chainSeqs = steps => {
  const seqs = new Set();
  for (const step of steps) {
    switch (step._tag) {
      case "Source":
        if (step.link !== undefined) seqs.add(step.link.seq);
        break;
      case "Entry":
        seqs.add(step.ref.seq);
        for (const ref of step.stopped ?? []) seqs.add(ref.seq);
        break;
      case "Link":
      case "Started":
      case "End":
      case "Result":
      case "CausedBy":
        seqs.add(step.ref.seq);
        break;
      case "Command":
        for (const ref of step.stopped) seqs.add(ref.seq);
        break;
    }
  }
  return seqs;
};
const pathKey = path => JSON.stringify(path);
const isBranch = value => typeof value === "object" && value !== null && !MessageLog.isPlaceholder(value);
const previewKeys = 3;
const previewOf = value => {
  if (Array.isArray(value)) {
    return "[ " + value.length + (value.length === 1 ? " item ]" : " items ]");
  }
  const tag = tagOf(value);
  const prefix = tag === undefined ? "" : tag + " ";
  const keys = Object.keys(value).filter(key => key !== "_tag");
  if (keys.length === 0) return prefix + "{}";
  return prefix + "{ " + keys.slice(0, previewKeys).join(", ") + (keys.length > previewKeys ? ", … }" : " }");
};
export const treeOf = (value, changes, expanded) => {
  const byPath = new Map();
  const removedUnder = new Map();
  const changesUnder = new Map();
  for (const change of changes) {
    byPath.set(pathKey(change.path), change);
    if (change.kind === "removed") {
      const parent = pathKey(change.path.slice(0, -1));
      const list = removedUnder.get(parent) ?? [];
      list.push(change);
      removedUnder.set(parent, list);
    }
    if (change.kind !== "unknown") {
      for (let length = 1; length < change.path.length; length++) {
        const ancestor = pathKey(change.path.slice(0, length));
        changesUnder.set(ancestor, (changesUnder.get(ancestor) ?? 0) + 1);
      }
    }
  }
  const rows = [];
  const visit = (value, key, path, depth) => {
    const id = pathKey(path);
    const found = byPath.get(id);
    const change = found?.kind === "unknown" ? undefined : found;
    const nested = depth > 0 || key !== undefined;
    const hidden = changesUnder.get(id) ?? 0;
    if (!isBranch(value) || change !== undefined && (expanded === undefined || change.kind === "changed") || expanded !== undefined && nested && hidden === 0 && Object.keys(value).length === 0) {
      rows.push({
        id,
        depth,
        key,
        value,
        change
      });
      return;
    }
    const array = Array.isArray(value);
    if (nested) {
      const open = expanded?.has(id) ?? true;
      rows.push({
        id: id + "{",
        depth,
        key,
        value: undefined,
        open: array ? "[" : "{",
        change,
        branch: expanded && {
          path: id,
          expanded: open,
          preview: previewOf(value),
          changes: hidden
        }
      });
      if (!open) return;
    }
    const inner = nested ? depth + 1 : depth;
    if (array) {
      value.forEach((item, index) => visit(item, index, [...path, index], inner));
    } else {
      for (const [name, item] of Object.entries(value)) {
        visit(item, name, [...path, name], inner);
      }
    }
    for (const removed of removedUnder.get(id) ?? []) {
      visit(removed.before, removed.path[removed.path.length - 1], [...removed.path], inner);
    }
    if (nested) {
      rows.push({
        id: id + "}",
        depth,
        key: undefined,
        value: undefined,
        close: array ? "]" : "}"
      });
    }
  };
  visit(value, undefined, [], 0);
  return rows;
};
export const statusOf = changes => changes.length === 0 ? "same" : changes.some(change => change.kind !== "unknown") ? "changed" : "unknown";
export const reasonText = {
  ended: "ended",
  completed: "completed",
  closed: "closed",
  ready: "ready",
  stopped: "stopped",
  failed: "failed",
  server: "dropped on the server",
  interrupt: "interrupted",
  switch: "interrupted (switch)",
  unmount: "interrupted (unmount)",
  layer: "interrupted (layer)",
  self: "interrupted (self)"
};
export const reasonTone = {
  ended: "ok",
  completed: "ok",
  closed: "ok",
  ready: "ok",
  stopped: "ok",
  failed: "bad",
  server: "bad",
  interrupt: "bad",
  switch: "bad",
  unmount: "bad",
  layer: "bad",
  self: "bad"
};
//# sourceMappingURL=read.js.map