//#region src/simulation/types.d.ts
interface SimNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  index: number;
  fx?: number;
  fy?: number;
}
interface Force {
  (alpha: number): void;
  initialize(nodes: SimNode[], random: () => number): void;
}
//#endregion
//#region src/simulation/index.d.ts
interface GraphNode {
  id: string;
}
interface GraphLink {
  source: string;
  target: string;
}
interface LayoutNode {
  id: string;
  x: number;
  y: number;
}
interface LayoutLink {
  sourceId: string;
  targetId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
interface ForceLayoutConfig {
  nodes: ReadonlyArray<GraphNode>;
  links: ReadonlyArray<GraphLink>;
  width?: number;
  height?: number;
  strength?: number;
  linkDistance?: number;
  collideRadius?: number;
  iterations?: number;
}
interface ForceLayout {
  nodes: ReadonlyArray<LayoutNode>;
  links: ReadonlyArray<LayoutLink>;
}
declare function runForceLayout(config: ForceLayoutConfig): ForceLayout;
//#endregion
export { type Force, ForceLayout, ForceLayoutConfig, GraphLink, GraphNode, LayoutLink, LayoutNode, type SimNode, runForceLayout };