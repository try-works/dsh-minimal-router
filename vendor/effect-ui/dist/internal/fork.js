import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Scheduler from "effect/Scheduler";
import { CurrentExecutor } from "./executor.js";
/** @internal */
export const now = f => f();
/** @internal */
export const follow = (tree, late) => tree.follow === undefined ? now : tree.follow(late);
/** @internal */
export const fork = (tree, context, effect, now) => owned(tree, Effect.runForkWith(withScheduler(context))(now ? effect : Effect.andThen(Effect.yieldNow, effect)));
/** @internal */
export const withScheduler = context => {
  const scheduler = Context.get(context, CurrentExecutor).scheduler;
  return scheduler === undefined ? context : Context.add(context, Scheduler.Scheduler, scheduler);
};
/** @internal */
export const owned = (tree, fiber) => {
  const owned = tree.owned ??= new Set();
  owned.add(fiber);
  fiber.addObserver(() => owned.delete(fiber));
  return fiber;
};
/** @internal */
export const servicesOf = env => {
  while (env.ctx === undefined) env = env.parent;
  return env.ctx;
};
//# sourceMappingURL=fork.js.map