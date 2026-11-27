import * as Cause from "effect/Cause";
import * as Channel from "effect/Channel";
import * as Effect from "effect/Effect";
import * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
/** @internal */
export const make = args => ({
  latest: args,
  closed: false,
  published: 0,
  readers: new Set(),
  order: new Set()
});
/** @internal */
export const publish = (self, args) => {
  self.latest = args;
  const published = ++self.published;
  for (const reader of self.readers) {
    if (reader.resume !== undefined) continue;
    self.order.delete(reader);
    if (reader.behind) reader.unread[reader.unread.length - 1] = args;else {
      reader.behind = true;
      reader.unread.push(args);
    }
  }
  // A resumed reader runs at once, and can start a reader, wait again or publish. A reader that began to
  // wait during this publish has these args already, or newer ones.
  for (const reader of self.order) {
    const resume = reader.resume;
    if (resume === undefined || reader.since >= published) continue;
    reader.resume = undefined;
    resume(Effect.succeed(args));
  }
};
const done = /*#__PURE__*/Cause.done();
/**
 * Ends every reader, the newest first: what they haven't read is dropped.
 *
 * @internal
 */
export const close = self => {
  self.closed = true;
  for (const reader of Array.from(self.readers).reverse()) reader.resume?.(done);
  self.readers.clear();
  self.order.clear();
};
/** Takes what `reader` hasn't read, after `first`: one of the two isn't empty. */
const read = (reader, first) => {
  const out = first.concat(reader.unread);
  reader.unread = [];
  reader.behind = false;
  return out;
};
/** @internal */
export const changes = self => Stream.fromChannel(Channel.fromTransform((_, scope) => {
  const reader = {
    unread: [self.latest],
    behind: false,
    resume: undefined,
    since: 0
  };
  if (!self.closed) self.readers.add(reader);
  const pull = Effect.suspend(() => {
    if (self.closed) return done;
    if (reader.unread.length > 0) return Effect.succeed(read(reader, []));
    return Effect.flatMap(Effect.callback(resume => {
      reader.resume = resume;
      reader.since = self.published;
      self.order.add(reader);
      return Effect.sync(() => {
        reader.resume = undefined;
      });
    }),
    // The close can come between the publish and this reader's turn.
    args => self.closed ? done : Effect.succeed(read(reader, [args])));
  });
  return Effect.as(Scope.addFinalizer(scope, Effect.sync(() => {
    self.readers.delete(reader);
    self.order.delete(reader);
  })), pull);
}));
//# sourceMappingURL=mountArgs.js.map