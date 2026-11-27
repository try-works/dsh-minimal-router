import { checkLayers, dev } from "#dev";
import * as View from "../View.js";
import * as Kernel from "./kernel.js";
/** @internal */
export class Layered {
  layers = [];
  "~fire"(payload, event, onMessage) {
    let sent = false;
    let told = false;
    for (const layer of this.layers) {
      if (!layer.inst.fire(layer.handler, payload, event)) continue;
      sent = true;
      if (layer.prevents && !told) {
        told = true;
        onMessage?.();
      }
    }
    return sent;
  }
}
const running = /*#__PURE__*/new WeakMap();
class Mounts {
  own;
  owned;
  constructor(own, owned) {
    this.own = own;
    this.owned = owned;
  }
  "~attach"(rec) {
    const was = running.get(rec) ?? [];
    const next = [];
    if (this.own !== undefined) this.own["~attach"](rec);
    for (const {
      owner,
      mount
    } of this.owned) {
      if (mount === undefined) continue;
      const name = mount.name;
      const at = was.find(entry => entry.owner === owner && entry.name === name)?.rec ?? new Kernel.Rec(rec.v, rec.node, undefined, owner);
      mount["~attach"](at);
      next.push({
        owner,
        name,
        rec: at,
        mount: mount
      });
    }
    for (const entry of was) {
      if (!next.some(kept => kept.rec === entry.rec)) {
        entry.mount["~detach"](entry.rec);
      }
    }
    running.set(rec, next);
  }
  "~detach"(rec) {
    this.own?.["~detach"](rec);
    for (const entry of running.get(rec) ?? []) {
      entry.mount["~detach"](entry.rec);
    }
    running.delete(rec);
  }
}
/** @internal */
export const layer = (inst, view) => {
  const owned = view.owned ?? [];
  const mount = view.mount !== undefined || owned.some(layer => layer.mount !== undefined) ? new Mounts(view.mount, owned) : undefined;
  if (owned.length === 0) {
    return mount === undefined ? view : {
      ...view,
      mount
    };
  }
  const layers = [...(owned.length > 1 ? owned.slice().sort((a, b) => b.owner.path.length - a.owner.path.length) : owned), view];
  if (dev) checkLayers(inst, layers);
  let handlers;
  let options;
  for (const layer of layers) {
    const target = layer === view ? inst : layer.owner;
    for (const event in layer.handlers) {
      ;
      ((handlers ??= {})[event] ??= new Layered()).layers.push({
        inst: target,
        handler: layer.handlers[event],
        prevents: layer.eventOptions[event]?.preventDefault === true
      });
    }
    for (const event in layer.eventOptions) {
      const merged = (options ??= {})[event] ??= {};
      const option = layer.eventOptions[event];
      for (const key in option) {
        const value = option[key];
        if (value !== undefined && (key !== "preventDefault" || value === "always" || merged[key] !== "always" && merged[key] !== true)) merged[key] = value;
      }
    }
  }
  return {
    ...view,
    handlers: handlers ?? View.noFields,
    eventOptions: options ?? View.noFields,
    mount
  };
};
/** @internal */
export const failed = (owner, error) => {
  const inst = owner;
  Kernel.failLater(inst, error);
  return blank;
};
const blank = {
  _tag: "Text",
  text: ""
};
//# sourceMappingURL=partsRun.js.map