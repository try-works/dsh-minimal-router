/**
 * Where the runtime runs its work: the Scheduler its fibers (Commands,
 * Subscriptions, Layer builds, mounts) use, and how it queues the render flush.
 * `TestHost` swaps in a queue that `settle` drains.
 *
 * @internal
 */
import * as Context from "effect/Context";
/** @internal */
export const microtask = {
  scheduler: undefined,
  schedule: task => {
    Promise.resolve().then(task);
  }
};
/** @internal */
export const CurrentExecutor = /*#__PURE__*/Context.Reference("@effect/ui/internal/Executor", {
  defaultValue: () => microtask
});
/**
 * One queue for every fiber task and the render flush, ordered by priority
 * and then FIFO. Nothing runs until it's drained.
 *
 * @internal
 */
export class TestExecutor {
  tasks = [];
  random;
  flushes;
  scheduler;
  constructor(flushes = "queued") {
    this.flushes = flushes;
    this.random = typeof flushes === "string" ? 0 : flushes.seed >>> 0;
    this.scheduler = {
      executionMode: "sync",
      shouldYield: fiber => fiber.currentOpCount >= fiber.cache.maxOpsBeforeYield,
      makeDispatcher: () => this
    };
  }
  schedule(task) {
    const flushes = this.flushes;
    if (flushes === "queued") return this.scheduleTask(task, 0);
    // Outside the priorities: every task goes behind `-Infinity` and ahead of `Infinity`, whenever it's queued.
    if (typeof flushes === "string") {
      return this.scheduleTask(task, flushes === "first" ? -Infinity : Infinity);
    }
    this.tasks.splice(this.next(this.tasks.length + 1), 0, {
      task,
      priority: -Infinity
    });
  }
  /** mulberry32: the same seed gives the same places. */
  next(below) {
    let t = this.random = this.random + 0x6D2B79F5 >>> 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * below);
  }
  scheduleTask(task, priority) {
    let index = this.tasks.length;
    while (index > 0 && this.tasks[index - 1].priority > priority) index--;
    this.tasks.splice(index, 0, {
      task,
      priority
    });
  }
  flush() {
    this.drain(Infinity);
  }
  /** Runs queued tasks, and the tasks they queue, until none are left or the budget runs out. Returns whether it finished. */
  drain(budget) {
    let steps = 0;
    while (this.tasks.length > 0) {
      if (steps++ >= budget) return false;
      this.tasks.shift().task();
    }
    return true;
  }
  get size() {
    return this.tasks.length;
  }
}
//# sourceMappingURL=executor.js.map