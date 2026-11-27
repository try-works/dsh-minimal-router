/**
 * The entry that defines `tag`: the longest entry named like it, as
 * `tabs` for <ui-tabs-tab> or `overlays` for <ui-overlay-host>.
 */
declare function entryOf(tag: string, entries: readonly string[]): string | undefined;
/**
 * The folder a loader at `scriptUrl` loads components from: `web@1.2.0/`
 * beside `web@1.2.0.js`. A query or hash on the script, like `?v=2`, isn't
 * part of the folder's name.
 */
declare function componentsBase(scriptUrl: string): URL;
/**
 * Imports the entry of every undefined `ui-` element in `root` from `base`,
 * like `web/tabs.js`, then of every one added later, inside open shadow roots
 * too.
 */
declare function autoload(base: URL, entries: readonly string[], root?: Document): () => void;
export { autoload, componentsBase, entryOf };
