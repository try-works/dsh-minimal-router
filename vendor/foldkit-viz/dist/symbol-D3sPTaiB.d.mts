//#region src/shape/symbol.d.ts
type SymbolType = 'circle' | 'cross' | 'diamond' | 'square' | 'star' | 'triangle' | 'wye';
/** Ordered set of fill-optimised symbols matching D3's symbolsFill. */
declare const SYMBOLS_FILL: ReadonlyArray<SymbolType>;
/**
 * Returns an SVG path `d` string for the given symbol type and size.
 * The path is centered at the origin — use `transform="translate(x,y)"`.
 *
 * @param type - One of the SYMBOLS_FILL types.
 * @param size - Approximate area in square pixels (default 64, matching D3).
 */
declare function symbolPath(type: SymbolType, size?: number): string;
//#endregion
export { SymbolType as n, symbolPath as r, SYMBOLS_FILL as t };