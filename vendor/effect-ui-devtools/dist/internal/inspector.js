import * as MessageLog from "@effect/ui/MessageLog";
import { isRun, nameOf, reasonTone, tagOf } from "./read.js";
const isActivity = entry => entry._tag === "Update" || entry._tag === "Failed" || isRun(entry);
const isObject = value => typeof value === "object" && value !== null && !Array.isArray(value);
const walk = (before, after, path, emit) => {
  if (MessageLog.isPlaceholder(before) || MessageLog.isPlaceholder(after)) {
    return emit("unknown", before, after);
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index++) {
      path.push(index);
      const stop = index >= before.length ? emit("added", undefined, after[index]) : index >= after.length ? emit("removed", before[index], undefined) : walk(before[index], after[index], path, emit);
      path.pop();
      if (stop) return true;
    }
    return false;
  }
  if (isObject(before) && isObject(after)) {
    for (const key of Object.keys(before)) {
      path.push(key);
      const stop = Object.hasOwn(after, key) ? walk(before[key], after[key], path, emit) : emit("removed", before[key], undefined);
      path.pop();
      if (stop) return true;
    }
    for (const key of Object.keys(after)) {
      if (Object.hasOwn(before, key)) continue;
      path.push(key);
      const stop = emit("added", undefined, after[key]);
      path.pop();
      if (stop) return true;
    }
    return false;
  }
  return before !== after && emit("changed", before, after);
};
const compare = (before, after) => {
  let unknown = false;
  const changed = walk(before, after, [], kind => {
    if (kind !== "unknown") return true;
    unknown = true;
    return false;
  });
  return changed || (unknown ? "unknown" : false);
};
export const diff = (before, after) => {
  const changes = [];
  const path = [];
  walk(before, after, path, (kind, from, to) => {
    changes.push({
      kind,
      path: path.slice(),
      ...(from === undefined ? undefined : {
        before: from
      }),
      ...(to === undefined ? undefined : {
        after: to
      })
    });
    return false;
  });
  return changes;
};
const runKey = issued => `${issued.seq}:${issued.index}`;
const push = (map, key, value) => {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);else list.push(value);
};
export const matchTags = tags => entry => {
  if (entry._tag !== "Update") return false;
  const tag = tagOf(entry.message);
  return tag !== undefined && tags.has(tag);
};
const makeSession = (id, size, isExcluded) => {
  const entries = new Map();
  const hidden = new Set();
  const coalesced = new Map();
  const instances = new Map();
  const runs = new Map();
  const mounts = new Map();
  const back = new Map();
  const forward = new Map();
  const previous = new Map();
  const ended = new Map();
  const roots = new Set();
  const byPath = new Map();
  const active = new Set();
  let app;
  let last = -Infinity;
  const link = (from, rel, seq, index) => {
    push(back, from, index === undefined ? {
      rel,
      seq
    } : {
      rel,
      seq,
      index
    });
    push(forward, seq, index === undefined ? {
      rel,
      seq: from
    } : {
      rel,
      seq: from,
      index
    });
  };
  const parentFor = (path, instance) => {
    for (let end = path.lastIndexOf("/"); end > 0; end = path.lastIndexOf("/", end - 1)) {
      const there = byPath.get(path.slice(0, end));
      if (there === undefined) continue;
      for (let index = there.length - 1; index >= 0; index--) {
        if (there[index].info.instance < instance) return there[index];
      }
    }
    return undefined;
  };
  const ancestors = (inst, f) => {
    for (let at = inst.parent; at !== undefined; at = at.parent) f(at.below);
  };
  const tally = (record, by) => {
    if (record.kind !== "command") return;
    const inst = instances.get(record.instance);
    if (record.end === undefined) {
      if (record.start === undefined) inst.waiting += by;else inst.running += by;
      return;
    }
    const count = (inst.ended.get(record.reason) ?? 0) + by;
    if (count === 0) inst.ended.delete(record.reason);else inst.ended.set(record.reason, count);
  };
  const refresh = inst => {
    let failing = false;
    for (const reason of inst.ended.keys()) {
      if (reasonTone[reason] === "bad") failing = true;
    }
    const going = inst.running > 0;
    if (failing !== inst.failing) {
      inst.failing = failing;
      ancestors(inst, below => below.failing += failing ? 1 : -1);
    }
    if (going !== inst.going) {
      inst.going = going;
      ancestors(inst, below => below.running += going ? 1 : -1);
    }
    if (inst.waiting + inst.running + inst.ended.size > 0 || inst.lastActive !== undefined) active.add(inst);else active.delete(inst);
  };
  const add = inst => {
    instances.set(inst.info.instance, inst);
    push(byPath, inst.info.path, inst);
    (inst.parent?.children ?? roots).add(inst);
    ancestors(inst, below => below.instances++);
  };
  const droppable = inst => inst.buffered === 0 && inst.records.length === 0 && inst.children.size === 0 && (inst.info.unmounted !== undefined || inst.info.mounted === undefined);
  const drop = inst => {
    const path = inst.info.path;
    instances.delete(inst.info.instance);
    const same = byPath.get(path);
    if (same.length === 1) byPath.delete(path);else same.splice(same.indexOf(inst), 1);
    (inst.parent?.children ?? roots).delete(inst);
    ancestors(inst, below => below.instances--);
    if (inst.parent !== undefined && droppable(inst.parent)) drop(inst.parent);
  };
  const amend = (record, patch) => {
    tally(record, -1);
    Object.assign(record, patch);
    tally(record, 1);
    refresh(instances.get(record.instance));
  };
  const open = (inst, record) => {
    inst.records.push(record);
    tally(record, 1);
    return record;
  };
  const close = (record, seq, reason) => {
    amend(record, {
      end: seq,
      reason
    });
    push(ended, seq, record);
  };
  const end = (seq, issued, reason) => {
    link(seq, "issued", issued.seq, issued.index);
    const run = runs.get(runKey(issued));
    if (run !== undefined && run.end === undefined) close(run, seq, reason);
  };
  const linkSource = (inst, from, source) => {
    switch (source._tag) {
      case "Command":
        return link(from, "source", source.issued.seq, source.issued.index);
      case "Subscription":
        {
          const start = inst.subscriptions.get(source.key)?.start;
          return start === undefined ? undefined : link(from, "source", start);
        }
      case "Query":
      case "Emit":
      case "Failure":
      case "Send":
      case "Shared":
      case "Mount":
        return link(from, "source", source.seq);
    }
  };
  const track = entry => {
    let inst = instances.get(entry.instance);
    if (inst === undefined) {
      inst = {
        info: {
          instance: entry.instance,
          path: entry.path,
          component: entry.component
        },
        records: [],
        subscriptions: new Map(),
        layer: undefined,
        state: undefined,
        latest: undefined,
        baseline: undefined,
        buffered: 0,
        search: (nameOf(entry.path) + "\n" + entry.component).toLowerCase(),
        waiting: 0,
        running: 0,
        ended: new Map(),
        lastActive: undefined,
        failing: false,
        going: false,
        parent: parentFor(entry.path, entry.instance),
        children: new Set(),
        below: {
          instances: 0,
          failing: 0,
          running: 0
        }
      };
      add(inst);
    }
    inst.buffered++;
    if (isActivity(entry) && !hidden.has(entry.seq)) {
      inst.lastActive = entry.seq;
    }
    change(inst, entry);
    refresh(inst);
  };
  const change = (inst, entry) => {
    const {
      instance,
      seq
    } = entry;
    switch (entry._tag) {
      case "Waiting":
      case "Mounted":
      case "Update":
        {
          if (inst.state !== undefined) {
            const before = entries.get(inst.state);
            previous.set(seq, before !== undefined && "model" in before ? {
              seq: inst.state,
              changed: compare(before.model, entry.model)
            } : inst.baseline?.seq === inst.state ? {
              ...inst.baseline,
              changed: compare(inst.baseline.model, entry.model)
            } : {
              seq: inst.state
            });
          }
          inst.state = seq;
          inst.latest = {
            seq,
            model: entry.model,
            props: entry.props
          };
          if (entry._tag === "Waiting") return;
          if (entry._tag === "Mounted") inst.info.mounted = seq;else linkSource(inst, seq, entry.source);
          for (let index = 0; index < entry.commands.length; index++) {
            const command = entry.commands[index];
            if (command._tag === "Interrupt") continue;
            const issued = {
              seq,
              index
            };
            runs.set(runKey(issued), open(inst, {
              kind: "command",
              instance,
              name: command.name,
              issued
            }));
          }
          return;
        }
      case "Failed":
        {
          if (entry.update !== undefined) {
            linkSource(inst, seq, entry.update.source);
          }
          if (entry.issued !== undefined) end(seq, entry.issued, "failed");
          return;
        }
      case "Unmounted":
        {
          inst.info.unmounted = seq;
          inst.latest = undefined;
          inst.baseline = undefined;
          if (inst.layer !== undefined) close(inst.layer, seq, "unmount");
          inst.layer = undefined;
          for (const record of inst.subscriptions.values()) {
            close(record, seq, "unmount");
          }
          inst.subscriptions.clear();
          return;
        }
      case "LayerPending":
        {
          inst.layer ??= open(inst, {
            kind: "layer",
            instance,
            name: entry.component,
            start: seq
          });
          return;
        }
      case "LayerReady":
      case "LayerFailed":
        {
          if (inst.layer !== undefined) {
            close(inst.layer, seq, entry._tag === "LayerReady" ? "ready" : "failed");
          }
          inst.layer = undefined;
          return;
        }
      case "SubscriptionStarted":
        {
          const record = open(inst, {
            kind: "subscription",
            instance,
            name: entry.name,
            key: entry.key,
            start: seq
          });
          inst.subscriptions.set(entry.key, record);
          return;
        }
      case "SubscriptionStopped":
        {
          const record = inst.subscriptions.get(entry.key);
          if (record === undefined) return;
          close(record, seq, "stopped");
          inst.subscriptions.delete(entry.key);
          return;
        }
      case "MountStarted":
        {
          mounts.set(seq, open(inst, {
            kind: "mount",
            instance,
            name: entry.name,
            start: seq
          }));
          return;
        }
      case "MountEnded":
        {
          link(seq, "started", entry.started);
          const record = mounts.get(entry.started);
          if (record === undefined) return;
          close(record, seq, entry.reason);
          mounts.delete(entry.started);
          return;
        }
      case "CommandStarted":
        {
          link(seq, "issued", entry.issued.seq, entry.issued.index);
          const key = runKey(entry.issued);
          let run = runs.get(key);
          if (run === undefined) {
            run = open(inst, {
              kind: "command",
              instance,
              name: entry.name,
              issued: entry.issued
            });
            runs.set(key, run);
          }
          amend(run, {
            start: seq
          });
          return;
        }
      case "CommandAwaiting":
      case "SendDropped":
        return link(seq, "issued", entry.issued.seq, entry.issued.index);
      case "CommandEnded":
      case "CommandInterrupted":
      case "CommandDropped":
        return end(seq, entry.issued, entry._tag === "CommandEnded" ? "ended" : entry.reason);
    }
  };
  const evict = (seq, entry, prune = true) => {
    entries.delete(seq);
    hidden.delete(seq);
    previous.delete(seq);
    for (const named of back.get(seq) ?? []) {
      const kept = forward.get(named.seq)?.filter(naming => naming.seq !== seq);
      if (kept === undefined) continue;
      if (kept.length === 0) forward.delete(named.seq);else forward.set(named.seq, kept);
    }
    back.delete(seq);
    for (const record of ended.get(seq) ?? []) {
      const owner = instances.get(record.instance);
      owner.records.splice(owner.records.indexOf(record), 1);
      if (record.issued !== undefined) runs.delete(runKey(record.issued));
      tally(record, -1);
      refresh(owner);
    }
    ended.delete(seq);
    if (entry._tag === "SessionStarted" || entry._tag === "FetchStarted") return;
    const inst = instances.get(entry.instance);
    inst.buffered--;
    if (seq === inst.lastActive) {
      inst.lastActive = undefined;
      refresh(inst);
    }
    if (prune && droppable(inst)) drop(inst);
  };
  const summarize = inst => ({
    ...inst.info,
    ...(inst.parent === undefined ? undefined : {
      parent: inst.parent.info.instance
    }),
    waiting: inst.waiting,
    running: inst.running,
    ended: Array.from(inst.ended, ([reason, count]) => ({
      reason,
      count
    })),
    ...(inst.lastActive === undefined ? undefined : {
      latest: inst.lastActive
    }),
    below: {
      ...inst.below
    }
  });
  const session = {
    id,
    get app() {
      return app;
    },
    entries: () => {
      const all = Array.from(entries.values());
      return hidden.size === 0 ? all : all.filter(entry => !hidden.has(entry.seq));
    },
    resolve: seq => entries.get(seq) ?? {
      _tag: "Outside",
      seq
    },
    instances: () => Array.from(instances.values(), inst => ({
      ...inst.info
    })),
    instanceCount: () => instances.size,
    summary: instance => {
      const inst = instances.get(instance);
      return inst === undefined ? undefined : summarize(inst);
    },
    active: () => Array.from(active, summarize).sort((a, b) => (b.latest ?? -1) - (a.latest ?? -1)),
    children: instance => Array.from(instance === undefined ? roots : instances.get(instance)?.children ?? [], summarize),
    find: text => {
      const needle = text.toLowerCase();
      const found = [];
      for (const inst of instances.values()) {
        if (inst.search.includes(needle)) found.push(summarize(inst));
      }
      return found;
    },
    records: instance => (instance === undefined ? Array.from(instances.values()).flatMap(inst => inst.records) : instances.get(instance)?.records ?? []).map(record => ({
      ...record
    })),
    run: issued => {
      const record = runs.get(runKey(issued));
      return record === undefined ? undefined : {
        ...record
      };
    },
    back: seq => back.get(seq)?.slice() ?? [],
    forward: seq => forward.get(seq)?.slice() ?? [],
    previous: seq => previous.get(seq),
    clear: () => {
      for (const inst of instances.values()) inst.baseline = inst.latest;
      for (const [seq, entry] of Array.from(entries)) evict(seq, entry);
      coalesced.clear();
    }
  };
  return {
    session,
    ingest: entry => {
      if (entry.seq <= last) return;
      last = entry.seq;
      if (entry._tag === "Update" && isExcluded(entry)) {
        const replaced = coalesced.get(entry.instance);
        if (replaced !== undefined) {
          const inst = instances.get(entry.instance);
          if (inst?.state === replaced.seq) {
            inst.state = previous.get(replaced.seq)?.seq;
          }
          evict(replaced.seq, replaced, false);
        }
        hidden.add(entry.seq);
        coalesced.set(entry.instance, entry);
      } else coalesced.clear();
      entries.set(entry.seq, entry);
      if (entry.causedBy !== undefined) {
        link(entry.seq, "causedBy", entry.causedBy);
      }
      if (entry._tag === "SessionStarted") app = entry.app;else if (entry._tag !== "FetchStarted") track(entry);
      for (const [seq, oldest] of entries) {
        if (entries.size - hidden.size <= size) break;
        evict(seq, oldest);
      }
    }
  };
};
export const make = options => {
  const size = Math.max(1, options.size ?? 1_000);
  const sessions = new Map();
  return {
    ingest: batch => {
      for (const entry of batch) {
        let state = sessions.get(entry.session);
        if (state === undefined) {
          state = makeSession(entry.session, size, options.isExcluded);
          sessions.set(entry.session, state);
        }
        state.ingest(entry);
      }
    },
    sessions: () => Array.from(sessions.values(), state => state.session),
    remove: session => {
      sessions.delete(session);
    }
  };
};
//# sourceMappingURL=inspector.js.map