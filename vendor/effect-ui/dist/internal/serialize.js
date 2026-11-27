import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import { runCodec, warnOnce, warnUnencoded } from "./codecRun.js";
import * as Kernel from "./kernel.js";
import { segment, slotSegment } from "./paths.js";
import * as queryCore from "./queryCore.js";
import { encodePage, stateCodecOf } from "./stateCodec.js";
const statusOf = env => env.ctx !== undefined ? undefined : env.cause !== undefined ? "Failed" : "Pending";
const noKids = [];
/** @internal */
export const snapshot = (root, deferred, shippedQuery) => {
  const late = [];
  const instance = inst => {
    const component = inst.component;
    const shipped = inst.failure === undefined && !deferred.has(inst);
    const rendered = inst.rendered;
    let kept;
    for (const entry of inst.kept?.children() ?? []) {
      if (entry.rec === undefined && !entry.inst.closed) {
        ;
        (kept ??= []).push(instance(entry.inst));
      }
    }
    const encoded = shipped ? runCodec(Effect.provideService(encodePage(component, inst.model, inst.results, inst.owning), queryCore.Shipped, shippedQuery)) : undefined;
    if (encoded !== undefined && !Exit.isExit(encoded)) late.push(encoded);
    return {
      _tag: "Instance",
      inst,
      encoded,
      status: component.layer === undefined ? undefined : statusOf(inst.env),
      bare: inst.parent !== undefined && component.layer === undefined && inst.at.v.alive === undefined && rendered?.v._tag === "Element",
      kid: inst.failure === undefined && rendered !== undefined ? rec(inst, rendered, inst.path) : undefined,
      kept: kept ?? noKids
    };
  };
  const kidsOf = (owner, kids, base) => {
    if (kids === undefined) return noKids;
    const out = new Array(kids.length);
    for (let index = 0; index < kids.length; index++) {
      out[index] = rec(owner, kids[index], base);
    }
    return out;
  };
  const rec = (owner, at, base) => {
    const view = at.v;
    switch (view._tag) {
      case "Text":
        return view.text;
      case "Element":
        {
          const kids = at.kids;
          if (kids === undefined) return [view];
          const out = new Array(kids.length + 1);
          out[0] = view;
          for (let index = 0; index < kids.length; index++) {
            out[index + 1] = rec(owner, kids[index], base);
          }
          return out;
        }
      case "Outlet":
        {
          const path = at.inst.path + "/" + slotSegment(view.name);
          return {
            _tag: "Range",
            path,
            kids: kidsOf(at.inst.parent, at.kids, path)
          };
        }
      case "Child":
        {
          if (at.kids === undefined) return instance(at.inst);
          // The author also holds fallbacks drawn in a headless child's closure.
          const failedChild = at.inst !== Kernel.authorOf(owner);
          return {
            _tag: "Fallback",
            path: failedChild ? at.inst.path : base + "/" + segment(view),
            failedChild,
            status: failedChild ? undefined : statusOf(owner.env),
            kids: kidsOf(owner, at.kids, base)
          };
        }
    }
  };
  return {
    root: instance(root),
    late
  };
};
const awaitEncoded = late => late.length === 0 ? Effect.void : Effect.onInterrupt(Effect.forEach(late, Fiber.await, {
  discard: true
}), () => Fiber.interruptAll(late));
const encodedOf = snap => {
  const encoded = snap.encoded;
  if (encoded === undefined || Exit.isExit(encoded)) return encoded;
  return encoded.pollUnsafe();
};
const warnRedacted = (inst, ctx) => warnOnce("redacted", inst, ctx, () => "its state holds a Schema.Redacted, so the server sends no state for it and the client builds it and " + "everything under it fresh, without hydration. Keep the secret in a leaf component or in a service.");
const ignore = () => {};
const mute = {
  text: ignore,
  open: ignore,
  close: ignore,
  enter: ignore,
  leave: ignore
};
/** @internal */
export const write = ({
  late,
  root
}, query, ctx, isStatic, to) => Effect.map(awaitEncoded(late), () => {
  const state = {};
  const kept = {};
  let into = state;
  let sink = to;
  const deferredPaths = [];
  const statuses = {};
  const collected = {};
  const ship = (path, status) => {
    if (status !== undefined) statuses[path] = status;
  };
  const visit = (snap, under) => {
    if (typeof snap === "string") return sink.text(snap);
    if (Array.isArray(snap)) {
      const view = snap[0];
      sink.open(view.tag, view.attrs, view.props);
      for (let index = 1; index < snap.length; index++) {
        visit(snap[index], under);
      }
      return sink.close(view.tag);
    }
    switch (snap._tag) {
      case "Range":
        {
          sink.enter(snap.path);
          for (const kid of snap.kids) visit(kid, under);
          return sink.leave(snap.path);
        }
      case "Fallback":
        {
          if (!under) {
            if (snap.failedChild) deferredPaths.push(snap.path);else ship(snap.path, snap.status);
          }
          sink.enter(snap.path);
          for (const kid of snap.kids) visit(kid, true);
          return sink.leave(snap.path);
        }
      case "Instance":
        {
          const inst = snap.inst;
          const path = inst.path;
          let inner = under;
          if (!under) {
            const exit = encodedOf(snap);
            if (exit === undefined || Exit.isFailure(exit)) {
              if (stateCodecOf(inst.component).redacted) warnRedacted(inst, ctx);else if (exit !== undefined) {
                warnUnencoded(inst, ctx, exit.cause);
              }
              if (into === state) deferredPaths.push(path);
              inner = true;
            } else {
              into[path] = exit.value.state;
              if (exit.value.reported !== undefined) {
                collected[path] = exit.value.reported;
              }
              ship(path, snap.status);
            }
          }
          const bare = !inner && snap.bare;
          if (!bare) {
            sink.enter(path);
          }
          if (snap.kid !== undefined) visit(snap.kid, inner);
          if (!bare) sink.leave(path);
          if (snap.kept.length === 0) return;
          const was = into;
          const byChild = {};
          (was === state ? kept : was["~kept"] ??= {})[path] = byChild;
          sink = mute;
          for (const kid of snap.kept) {
            into = byChild[kid.inst.path] = {};
            visit(kid, inner);
          }
          into = was;
          if (was === state) sink = to;
        }
    }
  };
  visit(root, false);
  const add = (key, value) => Object.defineProperty(state, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
  add("~deferred", deferredPaths);
  if (Object.keys(statuses).length > 0) add("~status", statuses);
  add("~query", query);
  if (Object.keys(collected).length > 0) add("~reported", collected);
  if (Object.keys(kept).length > 0) add("~kept", kept);
  if (isStatic) add("~static", true);
  return state;
});
/** @internal */
export const nodeSink = nodes => {
  let children = nodes;
  const parents = [];
  const into = next => {
    parents.push(children);
    children = next;
  };
  const out = () => {
    children = parents.pop();
  };
  return {
    text: text => children.push({
      _tag: "Text",
      text
    }),
    open(tag, attrs, props) {
      const inner = [];
      children.push({
        _tag: "Element",
        tag,
        attrs,
        props,
        children: inner
      });
      into(inner);
    },
    close: out,
    enter(path) {
      const inner = [];
      children.push({
        _tag: "Range",
        path,
        children: inner
      });
      into(inner);
    },
    leave: out
  };
};
//# sourceMappingURL=serialize.js.map