/** What one event did: the record after it, whether its default was cancelled, and whether a layer sent a message. */
export interface Fired<Props, Model, Msg, Events> {
    readonly story: State<Props, Model, Msg, Events>;
    readonly prevented: boolean;
    readonly handled: boolean;
}
//# sourceMappingURL=story.d.ts.map