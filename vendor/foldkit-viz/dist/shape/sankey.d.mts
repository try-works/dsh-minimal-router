//#region src/shape/sankey.d.ts
type SankeyInputNode = Readonly<{
  id: string;
}>;
type SankeyInputLink = Readonly<{
  source: string;
  target: string;
  value: number;
}>;
type SankeyConfig = Readonly<{
  width: number;
  height: number;
  nodeWidth?: number;
  nodePadding?: number;
  iterations?: number;
  /**
   * d3-sankey's `nodeSort`. Left out, nodes are ordered within each column as they settle.
   * `null` keeps each column in the input order, top to bottom, through relaxation: for
   * nodes with an order of their own, such as ranks or stages.
   */
  nodeSort?: null;
}>;
type SankeyNode = Readonly<{
  id: string;
  column: number;
  maxColumn: number;
  value: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}>;
type SankeyLink = Readonly<{
  sourceId: string;
  targetId: string;
  value: number;
  width: number;
  y0: number;
  y1: number;
  pathD: string;
}>;
type SankeyLayout = Readonly<{
  nodes: ReadonlyArray<SankeyNode>;
  links: ReadonlyArray<SankeyLink>;
}>;
declare function sankey(inputNodes: ReadonlyArray<SankeyInputNode>, inputLinks: ReadonlyArray<SankeyInputLink>, config: SankeyConfig): SankeyLayout;
//#endregion
export { SankeyConfig, SankeyInputLink, SankeyInputNode, SankeyLayout, SankeyLink, SankeyNode, sankey };