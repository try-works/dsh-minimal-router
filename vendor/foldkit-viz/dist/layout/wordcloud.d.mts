//#region src/layout/wordcloud.d.ts
/** Size-first spiral placement references Jason Davies' d3-cloud:
 * https://github.com/jasondavies/d3-cloud/blob/master/index.js
 * Its Archimedean/rectangular spirals are retained; conservative rotated
 * measured rectangles replace canvas sprites. This is not pixel-mask parity.
 */
type CloudSpiral = 'archimedean' | 'rectangular';
type CloudAccessors<T> = Readonly<{
  key: (datum: T, index: number) => string;
  text: (datum: T, index: number) => string;
  width: (datum: T, index: number) => number;
  height: (datum: T, index: number) => number;
  rotation?: (datum: T, index: number) => number;
}>;
type CloudConfig = Readonly<{
  width: number;
  height: number;
  padding?: number;
  spiral?: CloudSpiral;
  maxSteps?: number;
}>;
type CloudBounds = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;
type CloudWord<T> = Readonly<{
  datum: T;
  key: string;
  text: string;
  x: number;
  y: number;
  rotation: number;
  width: number;
  height: number;
  bounds: CloudBounds;
}>;
type WordCloud<T> = Readonly<{
  words: ReadonlyArray<CloudWord<T>>;
  omitted: ReadonlyArray<T>;
  width: number;
  height: number;
}>;
/** Text bounds must be measured using the same font/size as the SVG renderer.
 * Coordinates are centre anchors. Padding is included in returned bounds.
 * Omitted data is returned for callers to report or relayout at another size.
 */
declare function wordCloud<T>(data: ReadonlyArray<T>, accessors: CloudAccessors<T>, config: CloudConfig): WordCloud<T>;
//#endregion
export { CloudAccessors, CloudBounds, CloudConfig, CloudSpiral, CloudWord, WordCloud, wordCloud };