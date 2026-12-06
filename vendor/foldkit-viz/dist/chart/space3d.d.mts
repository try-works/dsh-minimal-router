//#region src/chart/space3d.d.ts
/**
 * Three-dimensional chart geometry: a cube of space with boxed, ticked axes,
 * and the points of a scatter or the wireframe of a surface placed in it.
 * Framework-free and renderer-free: positions are plain triples in scene
 * units, colours 0xRRGGBB numbers, ready for a 3D renderer such as
 * effect-three (see effect-three/space3d).
 *
 * Data x runs across (scene X), data z up (scene Y), and data y into the scene
 * (scene -Z), so a surface z = f(x, y) stands on the floor.
 */
type Vec3 = readonly [number, number, number];
type Segment3 = readonly [Vec3, Vec3];
type Domain3 = readonly [number, number];
type AxisName3 = 'x' | 'y' | 'z';
type Space3dOptions = Readonly<{
  /** Half the cube's side, in scene units. Default 1. */half?: number; /** About how many ticks an axis gets. Default 5. */
  ticks?: number; /** Axis titles. Default the axis names. */
  labels?: Partial<Record<AxisName3, string>>;
}>;
type Space3dTick = Readonly<{
  value: number;
  label: string;
  position: Vec3;
}>;
type Space3dAxis = Readonly<{
  name: AxisName3;
  label: string; /** Where the title goes: beyond the middle of the ticked edge, or above the vertical one. */
  labelPosition: Vec3;
  ticks: ReadonlyArray<Space3dTick>;
}>;
type Space3d = Readonly<{
  half: number; /** The nice domains the cube spans. */
  domains: Readonly<Record<AxisName3, Domain3>>; /** A data point's position in the scene. */
  place: (x: number, y: number, z: number) => Vec3;
  box: ReadonlyArray<Segment3>; /** Lines at the ticks across the floor and the two back walls. */
  grid: ReadonlyArray<Segment3>;
  axes: readonly [Space3dAxis, Space3dAxis, Space3dAxis];
}>;
declare function space3d(domains: Readonly<Record<AxisName3, Domain3>>, options?: Space3dOptions): Space3d;
/** A hex or rgb() colour as a 0xRRGGBB number, as 3D renderers take colours. */
declare function rgbOf(colour: string): number;
type Scatter3dAccessors<D> = Readonly<{
  x: (d: D) => number;
  y: (d: D) => number;
  z: (d: D) => number; /** A category to colour by. Default one colour. */
  color?: (d: D) => string;
}>;
type Scatter3d = Readonly<{
  space: Space3d;
  positions: ReadonlyArray<Vec3>;
  colors: ReadonlyArray<number>; /** Each point's index in the data; rows with a non-finite value are left out. */
  rows: ReadonlyArray<number>;
  legend: ReadonlyArray<Readonly<{
    label: string;
    color: number;
  }>>;
}>;
declare function scatter3d<D>(data: ReadonlyArray<D>, accessors: Scatter3dAccessors<D>, options?: Space3dOptions & Readonly<{
  domains?: Partial<Record<AxisName3, Domain3>>;
  palette?: ReadonlyArray<string>;
}>): Scatter3d;
type Surface3dGrid = Readonly<{
  /** The x of each column. */xs: ReadonlyArray<number>; /** The y of each row. */
  ys: ReadonlyArray<number>; /** Heights by row, then column: z[j][i] is at (xs[i], ys[j]). */
  z: ReadonlyArray<ReadonlyArray<number>>;
}>;
type Surface3d = Readonly<{
  space: Space3d; /** Segment endpoints in pairs: the wireframe along rows, then along columns. */
  points: ReadonlyArray<Vec3>; /** A colour for each point, by height. */
  colors: ReadonlyArray<number>; /** The heights' extent, which the colours span. */
  range: Domain3;
}>;
/**
 * A surface z = f(x, y) over a grid, as a wireframe coloured by height: lines
 * along each row and each column. A filled mesh needs triangle geometry a 3D
 * renderer takes as such; this stays plain segments any renderer draws.
 */
declare function surface3d(grid: Surface3dGrid, options?: Space3dOptions & Readonly<{
  scheme?: ReadonlyArray<string>;
}>): Surface3d;
//#endregion
export { AxisName3, Domain3, Scatter3d, Scatter3dAccessors, Segment3, Space3d, Space3dAxis, Space3dOptions, Space3dTick, Surface3d, Surface3dGrid, Vec3, rgbOf, scatter3d, space3d, surface3d };