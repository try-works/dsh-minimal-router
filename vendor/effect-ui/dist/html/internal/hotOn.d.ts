import * as Component from "../../Component.ts";
import type * as runtime from "../../internal/runtime.ts";
import type * as MessageLog from "../../MessageLog.ts";
import type * as BrowserHost from "../BrowserHost.ts";
export interface DevToolsHook {
    readonly messageLog: MessageLog.MessageLog;
    readonly controllables: BrowserHost.Controllables;
}
export declare const devTools: (container: globalThis.Element) => DevToolsHook | undefined;
export declare const open: (component: Component.Any, container: globalThis.Element) => runtime.HotSession | undefined;
//# sourceMappingURL=hotOn.d.ts.map