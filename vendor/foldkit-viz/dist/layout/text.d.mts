//#region src/layout/text.d.ts
type TextLayout = Readonly<{
  lines: ReadonlyArray<string>;
  widths: ReadonlyArray<number>;
  overflow: boolean;
}>;
type TextLayoutConfig = Readonly<{
  width: number;
  maxLines?: number;
}>;
/** Greedy wrapping with caller-supplied font measurement. Preserves explicit
 * newlines, collapses intra-line whitespace and breaks long words on graphemes.
 * Overflow means omitted lines or a single grapheme wider than the budget.
 */
declare function wrapText(text: string, measure: (text: string) => number, config: TextLayoutConfig): TextLayout;
//#endregion
export { TextLayout, TextLayoutConfig, wrapText };