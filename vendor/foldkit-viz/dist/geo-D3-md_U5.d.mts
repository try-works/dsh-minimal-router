//#region src/shape/geo.d.ts
type GeoCoord = readonly [number, number];
type GeoPropertyValue = string | number | boolean | null | ReadonlyArray<GeoPropertyValue> | GeoProperties;
interface GeoProperties {
  readonly [key: string]: GeoPropertyValue;
}
type GeoGeometry = Readonly<{
  type: 'Point';
  coordinates: GeoCoord;
}> | Readonly<{
  type: 'MultiPoint';
  coordinates: ReadonlyArray<GeoCoord>;
}> | Readonly<{
  type: 'LineString';
  coordinates: ReadonlyArray<GeoCoord>;
}> | Readonly<{
  type: 'MultiLineString';
  coordinates: ReadonlyArray<ReadonlyArray<GeoCoord>>;
}> | Readonly<{
  type: 'Polygon';
  coordinates: ReadonlyArray<ReadonlyArray<GeoCoord>>;
}> | Readonly<{
  type: 'MultiPolygon';
  coordinates: ReadonlyArray<ReadonlyArray<ReadonlyArray<GeoCoord>>>;
}> | Readonly<{
  type: 'GeometryCollection';
  geometries: ReadonlyArray<GeoGeometry>;
}>;
type GeoFeature = Readonly<{
  type: 'Feature';
  geometry: GeoGeometry | null;
  properties?: GeoProperties;
}>;
type GeoFeatureCollection = Readonly<{
  type: 'FeatureCollection';
  features: ReadonlyArray<GeoFeature>;
}>;
/**
 * D3-geo sphere — pass to `fitSize`/`fitExtent` to fit the full world naturally
 * without being distorted by Antarctica's extreme southern extent.
 */
type GeoSphere = Readonly<{
  type: 'Sphere';
}>;
type GeoObject = GeoGeometry | GeoFeature | GeoFeatureCollection | GeoSphere;
/** Simple projection function — lon/lat → [x, y] */
type Projection = (lng: number, lat: number) => readonly [number, number];
/** Bounding box: [[minX, minY], [maxX, maxY]] */
type GeoBBox = readonly [readonly [number, number], readonly [number, number]];
/**
 * Rich projection object — callable AND has `fitSize`/`fitExtent`.
 * Returned by all projection factories.
 * Extends `Projection` structurally so it can be passed wherever a plain
 * projection function is expected.
 */
type ProjectionObject = Projection & {
  /** Current scale */readonly _scale: number; /** Current translate [tx, ty] */
  readonly _translate: readonly [number, number]; /** Internal 2D raw projection (radians → unit coordinates) */
  readonly _raw: (lambda: number, phi: number) => readonly [number, number]; /** Return a new projection with the given scale */
  withScale(scale: number): ProjectionObject; /** Return a new projection with the given translate [tx, ty] */
  withTranslate(translate: readonly [number, number]): ProjectionObject;
  /**
   * Auto-fit the projection so the given GeoObject fills [0,0]→[w,h].
   * D3-geo `fitSize` parity. Pass `{ type: 'Sphere' }` for natural proportions.
   */
  fitSize(size: readonly [number, number], object: GeoObject | GeoSphere): ProjectionObject;
  /**
   * Auto-fit into an arbitrary pixel extent [[x0,y0],[x1,y1]].
   * D3-geo `fitExtent` parity.
   */
  fitExtent(extent: GeoBBox, object: GeoObject | GeoSphere): ProjectionObject;
};
/** Equirectangular (plate carrée) — D3 parity scale */
declare const geoEquirectangular: (config?: {
  scale?: number;
  translate?: readonly [number, number];
}) => ProjectionObject;
/**
 * Mercator — conformal cylindrical, preserves shapes. The poles are infinitely far away,
 * so, as d3-geo does, the map stops at a square extent of ±π around its centre (about
 * ±85.05° latitude): y is held there, and a line to a pole ends at the edge.
 * Source: https://github.com/d3/d3-geo/blob/main/src/projection/mercator.js (reclip)
 */
declare const geoMercator: (config?: {
  scale?: number;
  translate?: readonly [number, number];
}) => ProjectionObject;
/**
 * Natural Earth 1 — pseudocylindrical, pleasing aesthetics.
 * D3-geo parity: x = λ·k(φ²), y = φ·j(φ²) where k and j are polynomial
 * functions of latitude. Meridians converge toward the poles correctly.
 * Source: https://github.com/d3/d3-geo/blob/main/src/projection/naturalEarth1.js
 */
declare const geoNaturalEarth1: (config?: {
  scale?: number;
  translate?: readonly [number, number];
}) => ProjectionObject;
/** Orthographic — globe perspective projection (centre at 0°,0°) */
declare const geoOrthographic: (config?: {
  scale?: number;
  translate?: readonly [number, number];
}) => ProjectionObject;
/** Albers equal-area conic — standard for US maps */
declare const geoAlbers: (config?: {
  scale?: number;
  translate?: readonly [number, number];
}) => ProjectionObject;
/**
 * Albers USA — combines Albers for contiguous US + insets for AK/HI.
 * Returns the appropriate sub-projection based on lon/lat.
 * Note: uses a composite approach; not suitable with fitSize.
 */
declare function geoAlbersUsa(config?: {
  scale?: number;
  translate?: readonly [number, number];
}): Projection;
/**
 * Bounding box of a GeoObject in projected pixel space.
 * Returns `null` for empty objects.
 */
declare function geoBounds(proj: Projection, obj: GeoObject | GeoSphere): GeoBBox | null;
/**
 * Centroid of a GeoObject in projected pixel space.
 * Uses arithmetic mean of all coordinate positions.
 */
declare function geoCentroid(proj: Projection, obj: GeoObject | GeoSphere): readonly [number, number] | null;
/** Path renderer result — callable + `.bounds()` + `.centroid()` */
type GeoPathFn = {
  (obj: GeoObject): string; /** Bounding box in pixel space */
  bounds(obj: GeoObject): GeoBBox | null; /** Centroid in pixel space */
  centroid(obj: GeoObject): readonly [number, number] | null;
};
/**
 * Build a GeoJSON → SVG path renderer using the given projection.
 * Returns a function with `.bounds()` and `.centroid()` methods.
 *
 * ```typescript
 * const proj = geoNaturalEarth1().fitSize([960, 500], featureCollection);
 * const path = geoPath(proj);
 * const d = path(feature);           // SVG path string
 * const [[x0,y0],[x1,y1]] = path.bounds(feature);  // bounding box
 * const [cx, cy] = path.centroid(feature);           // centroid
 * ```
 */
declare function geoPath(projection: Projection): GeoPathFn;
/** Lat/lng grid as a GeoGeometry. step = degree interval (default 10). */
declare function geoGraticule(step?: number): GeoGeometry;
//#endregion
export { geoPath as S, geoEquirectangular as _, GeoGeometry as a, geoNaturalEarth1 as b, GeoProperties as c, Projection as d, ProjectionObject as f, geoCentroid as g, geoBounds as h, GeoFeatureCollection as i, GeoPropertyValue as l, geoAlbersUsa as m, GeoCoord as n, GeoObject as o, geoAlbers as p, GeoFeature as r, GeoPathFn as s, GeoBBox as t, GeoSphere as u, geoGraticule as v, geoOrthographic as x, geoMercator as y };