import type { ListData } from "@ui-sdk/core/select";
declare const templateOf: (el: Element | null | undefined) => HTMLTemplateElement | null;
declare function copy(template: HTMLTemplateElement | null | undefined, tagName: string, deep?: boolean): HTMLElement;
declare function element(tagName: string, attributes?: Record<string, string | boolean | undefined>, text?: string, template?: HTMLTemplateElement | null): HTMLElement;
declare function listAttribute(value: string): string[];
declare const itemText: {
    context: (el: HTMLElement) => {
        text: string;
        write: boolean;
    };
    kinds: {
        text: null;
        write: null;
    };
};
declare const stashedEmpty: {
    display: "block";
    context: () => {
        stash: boolean;
    };
    kinds: {
        stash: null;
    };
};
declare function renderListItems(prefix: "ui-select" | "ui-combobox" | "ui-trigger-menu" | "ui-autocomplete" | "ui-command" | "ui-listbox", items: ListData<any>, toKey?: (value: unknown) => string, template?: HTMLTemplateElement | null): HTMLElement[];
declare function valuesOf(keys: string[], items: ListData<unknown> | undefined, itemToValue?: (value: unknown) => string): {}[];
declare function adoptDefaultValue(el: HTMLElement, items: ListData<unknown> | undefined, api: {
    getValue: () => unknown;
    internal: {
        adoptValue: (value: unknown) => void;
        options: () => {
            itemToValue?: (value: any) => string;
        };
    };
} | undefined): void;
/** Whether a part was rendered from data, rather than written in the markup. */
declare const isGenerated: (el: Element) => boolean;
declare function renderData(list: Element, prefix: "ui-select" | "ui-autocomplete" | "ui-command", visible: ListData<any>, template: HTMLTemplateElement | null, toKey?: (value: unknown) => string): void;
declare function placeItems(list: Element, fresh: Element[], owned: (el: Element) => boolean, selectAll: string): void;
export { adoptDefaultValue, copy, element, isGenerated, itemText, listAttribute, placeItems, renderData, renderListItems, stashedEmpty, templateOf, valuesOf, };
