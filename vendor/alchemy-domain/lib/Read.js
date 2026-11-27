import * as Schema from "effect/Schema";
/**
 * The frame `events` sends once it has sent the key's history: every event up
 * to `cursor` was delivered (or filtered out), and what follows is live. A
 * read that reconnects sends it again after the events it missed.
 */
export const CaughtUp = Schema.TaggedStruct("CaughtUp", {
    /** The `seq` of the last event of the history (`0` for none); resume `events` after it. */
    cursor: Schema.Number,
});
/** Is a frame of `events` the {@link CaughtUp} marker? */
export const isCaughtUp = (frame) => "_tag" in frame && frame._tag === "CaughtUp";
/**
 * Is a frame of `events` an event, not the {@link CaughtUp} marker? Drops the
 * marker from a feed: `Stream.filter(Domain.Read.isEvent)`.
 */
export const isEvent = (frame) => !isCaughtUp(frame);
/** Whether a declared read contract needs its Layer, at run time. @internal */
export const isGuarded = (contract) => (contract.middleware?.length ?? 0) > 0 || (contract.rejects?.length ?? 0) > 0;
//# sourceMappingURL=Read.js.map