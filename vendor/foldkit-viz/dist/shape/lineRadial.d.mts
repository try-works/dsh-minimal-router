//#region src/shape/lineRadial.d.ts
interface LineRadialConfig {
  readonly closed?: boolean;
  readonly digits?: number;
}
declare function lineRadial(points: ReadonlyArray<readonly [angle: number, radius: number]>, config?: LineRadialConfig): string | null;
//#endregion
export { LineRadialConfig, lineRadial };