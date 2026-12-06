import { n as GeoCoord } from "../geo-D3-md_U5.mjs";

//#region src/shape/globe.d.ts
type GlobeView = Readonly<{
  center: GeoCoord;
  radius: number;
  translate: readonly [number, number];
}>;
type GlobePoint = Readonly<{
  x: number;
  y: number;
  facing: number;
  visible: boolean;
}>;
declare const GLOBE_EPSILON = 1e-9;
type ScreenPoint = readonly [number, number];
declare function projectGlobePoint(coordinate: GeoCoord, view: GlobeView): GlobePoint;
declare function clipGlobeLine(coordinates: ReadonlyArray<GeoCoord>, view: GlobeView): ReadonlyArray<ReadonlyArray<ScreenPoint>>;
//#endregion
export { GLOBE_EPSILON, GlobePoint, GlobeView, clipGlobeLine, projectGlobePoint };