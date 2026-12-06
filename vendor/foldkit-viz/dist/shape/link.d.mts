//#region src/shape/link.d.ts
type Point = Readonly<{
  x: number;
  y: number;
}>;
declare function linkVertical(source: Point, target: Point): string;
declare function linkHorizontal(source: Point, target: Point): string;
type RadialPoint = Readonly<{
  angle: number;
  radius: number;
}>;
declare function linkRadial(source: RadialPoint, target: RadialPoint): string;
//#endregion
export { Point, RadialPoint, linkHorizontal, linkRadial, linkVertical };