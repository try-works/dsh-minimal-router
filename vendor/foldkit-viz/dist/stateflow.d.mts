//#region src/stateflow/index.d.ts
type StateFlowNodeRole = 'initial' | 'normal' | 'active' | 'error' | 'transient';
type StateFlowGuard = 'unguarded' | 'when' | 'otherwise';
type StateFlowNode = Readonly<{
  id: string;
  label: string;
  role: StateFlowNodeRole;
  visitCount: number;
}>;
type StateFlowEdge = Readonly<{
  id: string;
  source: string;
  target: string;
  event: string;
  guard: StateFlowGuard;
  guardPosition?: number;
  transitionCount: number;
  lastSeenAt?: number;
}>;
type StateFlowGraph = Readonly<{
  nodes: ReadonlyArray<StateFlowNode>;
  edges: ReadonlyArray<StateFlowEdge>;
}>;
type StateFlowLayoutNode = Readonly<StateFlowNode & {
  x: number;
  y: number;
}>;
type StateFlowLayoutEdge = Readonly<StateFlowEdge & {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}>;
type StateFlowLayout = Readonly<{
  nodes: ReadonlyArray<StateFlowLayoutNode>;
  edges: ReadonlyArray<StateFlowLayoutEdge>;
}>;
type StateFlowLayoutOptions = Readonly<{
  width?: number;
  height?: number;
  strength?: number;
  linkDistance?: number;
  collideRadius?: number;
  iterations?: number;
}>;
declare function layoutStateFlow(graph: StateFlowGraph, options?: StateFlowLayoutOptions): StateFlowLayout;
//#endregion
export { StateFlowEdge, StateFlowGraph, StateFlowGuard, StateFlowLayout, StateFlowLayoutEdge, StateFlowLayoutNode, StateFlowLayoutOptions, StateFlowNode, StateFlowNodeRole, layoutStateFlow };