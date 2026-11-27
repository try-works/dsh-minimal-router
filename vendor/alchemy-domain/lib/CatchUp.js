/**
 * A consumer's id in {@link Routed}: `view:Name` or `projection:Name`, with
 * `#<generation>` once it has been rebuilt, or `@<generation>` once it has
 * been rebuilt in place (in the storage it had). A rebuilt consumer is a new
 * one to its sources, so they replay their history to it.
 */
export const targetId = (target) => `${target.kind}:${target.name}${target.generation ? `${target.inPlace ? "@" : "#"}${target.generation}` : ""}`;
/**
 * Route a commit's deliveries: drop those to lagging consumers (they receive
 * the events by replay), and advance the cursors of the live ones from
 * `before` to `after`. An instance with no cursors yet predates catch-up; its
 * consumers are taken as caught up.
 */
export const routeLive = (targets, routed, before, after, deliveries) => {
    const base = routed ?? Object.fromEntries(targets.map((target) => [target, before]));
    const live = (target) => (base[target] ?? 0) === before;
    const next = { ...base };
    for (const target of targets)
        if (live(target))
            next[target] = after;
    return {
        deliveries: deliveries.filter((delivery) => delivery.target.kind === "policy" || live(targetId(delivery.target))),
        routed: next,
    };
};
//# sourceMappingURL=CatchUp.js.map