//#region src/chart/orbit.d.ts
/**
 * Orbit geometry: items on one ring around a core, with a halo of category
 * arcs between them. Suited to "big ball of mud" views of a system, where each
 * module orbits the core, its size shows its risk, and the halo shows how the
 * modules integrate.
 *
 * Angles follow d3-shape's arc convention (radians, clockwise from twelve
 * o'clock), so the halo arcs feed `shape/arc` directly. Coordinates are
 * relative to the centre; translate by `centre` to draw them. No rendering or
 * colour policy.
 */
type OrbitAccessors<T> = Readonly<{
  /** Unique, non-empty identity of the item. */key: (datum: T, index: number) => string; /** Finite, non-negative magnitude, shown as the item's area. */
  value: (datum: T, index: number) => number; /** Non-empty category counted into the halo. */
  halo: (datum: T, index: number) => string;
}>;
type OrbitConfig = Readonly<{
  /** Side of the square the orbit fills. */size: number; /** Space kept clear at the edge. Default 8. */
  padding?: number; /** Bounds on node radius before the ring's spacing caps them. Default 4 to 12. */
  nodeRadius?: Readonly<{
    min: number;
    max: number;
  }>; /** Values mapped to the radius bounds; others are clamped. Default `[0, largest value]`. */
  valueDomain?: readonly [number, number]; /** Gap between the nodes and the halo. Default 6. */
  ringGap?: number; /** Width of the halo band; 0 draws none. Default 10. */
  haloWidth?: number; /** Padding between halo arcs, in radians. Default 0.04. */
  haloPadAngle?: number; /** Gap between the halo and the core. Default 6. */
  coreGap?: number; /** The core's share of the room inside the halo, in (0, 1]. Default 1. */
  coreScale?: number;
}>;
type OrbitNode<T> = Readonly<{
  datum: T;
  key: string;
  index: number;
  value: number;
  angle: number;
  x: number;
  y: number;
  radius: number;
}>;
type OrbitHaloArc = Readonly<{
  key: string;
  count: number;
  startAngle: number;
  endAngle: number;
  padAngle: number;
  innerRadius: number;
  outerRadius: number;
}>;
type OrbitGeometry<T> = Readonly<{
  size: number; /** Centre of the square, on both axes. */
  centre: number; /** The ring the node centres sit on. */
  ring: Readonly<{
    radius: number;
  }>; /** Node radius bounds after the ring's spacing has capped them. */
  nodeRadius: Readonly<{
    min: number;
    max: number;
  }>;
  halo: Readonly<{
    innerRadius: number;
    outerRadius: number;
    arcs: ReadonlyArray<OrbitHaloArc>;
  }>;
  core: Readonly<{
    radius: number;
    maxRadius: number;
  }>;
  nodes: ReadonlyArray<OrbitNode<T>>;
}>;
/**
 * Lays out items on one ring, in data order, clockwise from twelve o'clock.
 *
 * Node area grows linearly with value between the radius bounds. Neighbours
 * never overlap: on a crowded ring both bounds shrink to what the spacing
 * allows, and an orbit too small to fit the nodes at all is rejected rather
 * than drawn overlapping. Duplicate keys are rejected.
 */
declare function orbitGeometry<T>(data: ReadonlyArray<T>, accessors: OrbitAccessors<T>, config: OrbitConfig): OrbitGeometry<T>;
//#endregion
export { OrbitAccessors, OrbitConfig, OrbitGeometry, OrbitHaloArc, OrbitNode, orbitGeometry };