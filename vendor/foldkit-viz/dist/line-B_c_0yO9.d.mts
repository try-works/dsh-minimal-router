//#region src/shape/line.d.ts
type CurveType = 'linear' | 'catmullRom' | 'catmullRomOpen' | 'catmullRomClosed' | 'monotoneX' | 'basis' | 'basisOpen' | 'basisClosed' | 'cardinal' | 'cardinalOpen' | 'cardinalClosed' | 'step' | 'stepBefore' | 'stepAfter' | 'natural';
interface LineConfig {
  readonly curve?: CurveType;
  /** CatmullRom parameterisation: 0=uniform, 0.5=centripetal (default), 1=chordal */
  readonly alpha?: number;
  /** Cardinal tension: 0=default, 1=linear. Default 0. */
  readonly tension?: number;
  readonly defined?: (point: readonly [number, number], index: number) => boolean;
  readonly digits?: number;
}
declare function line(points: ReadonlyArray<readonly [number, number]>, config?: LineConfig): string | null;
//#endregion
export { LineConfig as n, line as r, CurveType as t };