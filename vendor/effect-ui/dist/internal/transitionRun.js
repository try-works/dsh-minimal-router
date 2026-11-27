import { defer } from "./due.js";
import * as Kernel from "./kernel.js";
class Running {
  tree;
  start;
  types = undefined;
  holding = false;
  starting = false;
  waiting = [];
  constructor(tree, start) {
    this.tree = tree;
    this.start = start;
  }
  request(types) {
    if (this.holding) return;
    const set = this.types ??= new Set();
    for (const type of types) set.add(type);
  }
  waits(inst) {
    if (!this.holding && this.types === undefined) return false;
    for (let at = inst.parent; at !== undefined; at = at.parent) {
      if (at.dirty) return true;
    }
    return false;
  }
  wait(f) {
    this.waiting.push(f);
  }
  hold() {
    const types = this.types;
    if (types === undefined) return false;
    this.types = undefined;
    this.holding = this.starting = true;
    this.start(() => this.resume(), [...types]);
    this.starting = false;
    return this.holding;
  }
  settle() {
    this.types = undefined;
    this.resume();
  }
  resume() {
    if (!this.holding) return;
    this.holding = false;
    const tree = this.tree;
    if (tree.closed) return;
    const waiting = this.waiting;
    this.waiting = [];
    for (let index = 0; index < waiting.length; index++) {
      defer(tree, waiting[index]);
    }
    if (!this.starting) Kernel.flush(tree);
  }
}
/** @internal */
export const make = start => tree => new Running(tree, start);
//# sourceMappingURL=transitionRun.js.map