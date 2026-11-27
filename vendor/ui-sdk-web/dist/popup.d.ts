declare const popupPortal: {
    slots: string[];
    container: (el: HTMLElement, part?: {
        slot: string;
        el?: HTMLElement;
    }) => Element | DocumentFragment | null;
};
declare function sheetPortal(viewportTag: string, slots?: string[]): {
    slots: string[];
    container(el: HTMLElement, part: {
        slot: string;
        el?: HTMLElement;
        props: Record<string, unknown>;
    }): Element | DocumentFragment | null;
};
declare function sheetInputPortal(viewportTag: string): {
    slots: string[];
    container(el: HTMLElement, part: {
        slot: string;
        el?: HTMLElement;
        props: Record<string, unknown>;
    }): Element | DocumentFragment | null;
};
declare const popupKinds: {
    readonly container: "string";
};
declare const popupApi: ("isOpen" | "setOpen" | "open" | "close" | "toggle" | "getPayload" | "focus")[];
declare const popupState: {
    open: {
        get: (api: {
            isOpen: () => boolean;
        }) => boolean;
        set: (api: {
            setOpen: (open: boolean) => void;
        }, open: boolean) => void;
    };
};
declare const closesOnOutsidePress: (el: HTMLElement) => boolean;
declare function renderPopupTitle(el: HTMLElement): void;
export { closesOnOutsidePress, popupApi, popupKinds, popupPortal, popupState, renderPopupTitle, sheetInputPortal, sheetPortal, };
