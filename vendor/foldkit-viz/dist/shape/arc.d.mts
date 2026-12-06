//#region src/shape/arc.d.ts
type ArcConfig = Readonly<{
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
  padAngle?: number;
  padRadius?: number;
  cornerRadius?: number;
}>;
declare function arc(config: ArcConfig): string;
declare function arcCentroid(config: ArcConfig): [number, number];
//#endregion
export { ArcConfig, arc, arcCentroid };