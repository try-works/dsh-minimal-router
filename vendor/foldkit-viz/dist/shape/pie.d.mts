//#region src/shape/pie.d.ts
type PieArcDatum<T> = Readonly<{
  data: T;
  value: number;
  index: number;
  startAngle: number;
  endAngle: number;
  padAngle: number;
}>;
type PieConfig<T> = Readonly<{
  value?: (d: T, i: number) => number;
  sort?: ((a: T, b: T) => number) | null;
  sortValues?: ((a: number, b: number) => number) | null;
  startAngle?: number;
  endAngle?: number;
  padAngle?: number;
}>;
declare function pie<T>(data: ReadonlyArray<T>, config?: PieConfig<T>): ReadonlyArray<PieArcDatum<T>>;
//#endregion
export { PieArcDatum, PieConfig, pie };