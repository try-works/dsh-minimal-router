//#region src/hierarchy/index.d.ts
interface HierarchyNode<Datum> {
  data: Datum;
  depth: number;
  height: number;
  parent: HierarchyNode<Datum> | null;
  children?: Array<HierarchyNode<Datum>>;
  value: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
declare function hierarchy<Datum>(data: Datum, getChildren?: (d: Datum) => Datum[] | null | undefined): HierarchyNode<Datum>;
declare function sum<Datum>(root: HierarchyNode<Datum>, valueFn: (d: Datum) => number): HierarchyNode<Datum>;
declare function sort<Datum>(root: HierarchyNode<Datum>, compare: (a: HierarchyNode<Datum>, b: HierarchyNode<Datum>) => number): HierarchyNode<Datum>;
declare function leaves<Datum>(root: HierarchyNode<Datum>): Array<HierarchyNode<Datum>>;
declare function descendants<Datum>(root: HierarchyNode<Datum>): Array<HierarchyNode<Datum>>;
interface PartitionConfig {
  readonly width: number;
  readonly height: number;
  readonly padding?: number;
  readonly round?: boolean;
}
declare function partition<Datum>(root: HierarchyNode<Datum>, config: PartitionConfig): HierarchyNode<Datum>;
interface TreemapConfig {
  readonly width: number;
  readonly height: number;
  /** Gap between sibling nodes */
  readonly paddingInner?: number;
  /** Uniform outer padding (shorthand; per-side values override) */
  readonly paddingOuter?: number;
  readonly paddingTop?: number;
  readonly paddingRight?: number;
  readonly paddingBottom?: number;
  readonly paddingLeft?: number;
  /** Snap coordinates to integer pixels */
  readonly round?: boolean;
}
declare function treemap<Datum>(root: HierarchyNode<Datum>, config: TreemapConfig): HierarchyNode<Datum>;
interface PackConfig {
  readonly width: number;
  readonly height: number;
  readonly padding?: number;
}
interface PackNode<Datum> {
  data: Datum;
  depth: number;
  height: number;
  parent: PackNode<Datum> | null;
  children?: Array<PackNode<Datum>>;
  value: number;
  x: number;
  y: number;
  r: number;
}
declare function pack<Datum>(root: HierarchyNode<Datum>, config: PackConfig): PackNode<Datum>;
type TreeLayoutNode<Datum> = Readonly<{
  data: Datum;
  depth: number;
  height: number;
  parent: TreeLayoutNode<Datum> | null;
  children?: ReadonlyArray<TreeLayoutNode<Datum>>;
  value: number;
  x: number;
  y: number;
}>;
type TreeConfig = Readonly<{
  width?: number;
  height?: number;
  nodeSize?: readonly [number, number] | null;
  separation?: (a: HierarchyNode<unknown>, b: HierarchyNode<unknown>) => number;
}>;
declare function treeLayout<Datum>(root: HierarchyNode<Datum>, config?: TreeConfig): ReadonlyArray<TreeLayoutNode<Datum>>;
type ClusterLayoutNode<Datum> = Readonly<{
  data: Datum;
  depth: number;
  height: number;
  parent: ClusterLayoutNode<Datum> | null;
  children?: ReadonlyArray<ClusterLayoutNode<Datum>>;
  value: number;
  x: number;
  y: number;
}>;
type ClusterConfig = Readonly<{
  width?: number;
  height?: number;
  separation?: (a: HierarchyNode<unknown>, b: HierarchyNode<unknown>) => number;
}>;
declare function clusterLayout<Datum>(root: HierarchyNode<Datum>, config?: ClusterConfig): ReadonlyArray<ClusterLayoutNode<Datum>>;
//#endregion
export { ClusterConfig, ClusterLayoutNode, HierarchyNode, PackConfig, PackNode, PartitionConfig, TreeConfig, TreeLayoutNode, TreemapConfig, clusterLayout, descendants, hierarchy, leaves, pack, partition, sort, sum, treeLayout, treemap };