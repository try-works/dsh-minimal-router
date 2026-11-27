import * as MessageLog from "@effect/ui/MessageLog";
const merge = (queries, name, result) => MessageLog.isPlaceholder(queries) ? queries : {
  ...queries,
  [name]: result
};
const apply = (states, entry, keepUnmounted) => {
  switch (entry._tag) {
    case "Waiting":
    case "Mounted":
    case "Update":
      states.set(entry.instance, {
        path: entry.path,
        props: entry.props,
        model: entry.model,
        queries: entry.queries ?? states.get(entry.instance)?.queries
      });
      return;
    case "PropsChanged":
      {
        const held = states.get(entry.instance);
        if (held !== undefined) {
          states.set(entry.instance, {
            ...held,
            props: entry.props
          });
        }
        return;
      }
    case "QueryChanged":
      {
        const held = states.get(entry.instance);
        if (held !== undefined) {
          states.set(entry.instance, {
            ...held,
            queries: merge(held.queries, entry.name, entry.result)
          });
        }
        return;
      }
    case "Unmounted":
      {
        const held = states.get(entry.instance);
        if (keepUnmounted && held !== undefined) {
          states.set(entry.instance, {
            ...held,
            unmounted: entry.seq
          });
        } else states.delete(entry.instance);
        return;
      }
  }
};
const isDirty = (dirty, path) => {
  if (dirty.has(path)) return true;
  for (const ancestor of dirty) {
    if (path.startsWith(ancestor + "/")) return true;
  }
  return false;
};
const makeSession = size => {
  const base = new Map();
  const entries = [];
  const shown = new Set();
  const coalesced = new Map();
  let floor = -Infinity;
  let last = -Infinity;
  const drop = () => {
    const oldest = entries.shift();
    floor = oldest.seq;
    shown.delete(oldest.seq);
    if (oldest._tag === "Update" && coalesced.get(oldest.instance) === oldest) {
      coalesced.delete(oldest.instance);
    }
    apply(base, oldest, false);
  };
  const fold = seq => {
    const states = new Map(base);
    for (const entry of entries) {
      if (entry.seq > seq) break;
      apply(states, entry, true);
    }
    return states;
  };
  return {
    record: (entry, excluded = false) => {
      if (entry.seq <= last) return;
      last = entry.seq;
      if (excluded && entry._tag === "Update") {
        const replaced = coalesced.get(entry.instance);
        if (replaced !== undefined) {
          entries.splice(entries.lastIndexOf(replaced), 1);
        }
        const queries = replaced !== undefined && "queries" in replaced ? replaced.queries : undefined;
        const merged = entry.queries === undefined && queries !== undefined ? {
          ...entry,
          queries
        } : entry;
        entries.push(merged);
        coalesced.set(entry.instance, merged);
        return;
      }
      coalesced.clear();
      entries.push(entry);
      shown.add(entry.seq);
      while (shown.size > size) drop();
    },
    clear: upTo => {
      while (entries.length > 0 && entries[0].seq <= upTo) drop();
    },
    holds: seq => shown.has(seq),
    at: seq => {
      const states = fold(seq);
      const byPath = new Map();
      for (const instance of Array.from(states.keys()).sort((a, b) => a - b)) {
        const {
          path,
          unmounted,
          ...recorded
        } = states.get(instance);
        if (unmounted === undefined) {
          byPath.set(path, recorded);
        }
      }
      // A render can log child mounts after the selected entry, even when their
      // cause is at or before it. Changes to a path or ancestor block reuse.
      const dirty = new Set();
      for (const entry of entries) {
        if (entry.seq <= seq) continue;
        switch (entry._tag) {
          case "Mounted":
          case "Waiting":
            if (entry.causedBy !== undefined && entry.causedBy <= seq && !byPath.has(entry.path) && !isDirty(dirty, entry.path)) {
              byPath.set(entry.path, {
                props: entry.props,
                model: entry.model,
                queries: entry.queries
              });
            }
            break;
          case "Update":
          case "PropsChanged":
          case "QueryChanged":
          case "Unmounted":
            dirty.add(entry.path);
            break;
        }
      }
      return path => byPath.get(path);
    },
    instanceAt: (seq, instance) => seq < floor ? "outside" : fold(seq).get(instance)
  };
};
export const make = size => {
  const sessions = new Map();
  return {
    record: (entry, excluded) => {
      let session = sessions.get(entry.session);
      if (session === undefined) {
        sessions.set(entry.session, session = makeSession(size));
      }
      session.record(entry, excluded);
    },
    clear: (session, upTo) => {
      sessions.get(session)?.clear(upTo);
    },
    drop: session => {
      sessions.delete(session);
    },
    holds: (session, seq) => sessions.get(session)?.holds(seq) ?? false,
    at: (session, seq) => {
      const held = sessions.get(session);
      return held === undefined || !held.holds(seq) ? undefined : held.at(seq);
    },
    instanceAt: (session, seq, instance) => sessions.get(session)?.instanceAt(seq, instance)
  };
};
//# sourceMappingURL=history.js.map