export declare const isElement: (node: unknown) => node is Element;
export declare const isHTMLElement: (node: unknown) => node is HTMLElement;
export declare const elementOf: (target: EventTarget | null) => Element | null;
export declare const perDocument: <A>(make: () => A) => (document: Document) => A;
export declare const focusVisible: (element: Element) => boolean;
export declare const activeOf: (root: Document | ShadowRoot) => Element | null;
export declare const radioGroup: (element: HTMLElement) => Array<HTMLInputElement>;
export declare const onRange: (event: Event) => boolean;
export declare const focusable: (element: HTMLElement) => boolean;
export declare const tabbablesIn: (root: Element) => Array<HTMLElement>;
export declare const trapTab: (event: KeyboardEvent, root: HTMLElement) => void;
export declare const byAttribute: (document: Document, name: string, value: string) => HTMLElement | null;
export declare const focusFinal: (document: Document, popupId: string, fallback: HTMLElement | null, lost: boolean, keyboard: boolean) => void;
type StyleName = Exclude<{
    [K in keyof CSSStyleDeclaration]: CSSStyleDeclaration[K] extends string ? K : never;
}[keyof CSSStyleDeclaration], number>;
export declare const saved: (element: HTMLElement, names: ReadonlyArray<StyleName>) => () => void;
export declare const override: (element: HTMLElement, styles: Readonly<Record<string, string>>, priority?: string) => () => void;
export {};
//# sourceMappingURL=dom.d.ts.map