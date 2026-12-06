import { OrbitGeometry, OrbitNode } from "../chart/orbit.mjs";
import { View } from "effect/ui";
import { Html } from "effect/ui/html";

//#region src/effect-ui/orbit.d.ts
type OrbitNodeStyle = Readonly<{
  /** Fill of the node itself. */fill: string; /** Colour of the outline ring drawn just outside it. */
  stroke: string;
}>;
type OrbitCentreLine = Readonly<{
  text: string;
  colour: string;
  size?: number;
}>;
type OrbitChartOptions<T, M> = Readonly<{
  geometry: OrbitGeometry<T>;
  title: string;
  description: string; /** Fill of the core: a colour, a CSS variable or a `url(#id)` paint from `defs`. */
  coreFill: string;
  coreStroke?: string;
  haloColour: (key: string) => string;
  nodeStyle: (node: OrbitNode<T>) => OrbitNodeStyle; /** Names a node, as its tooltip and accessible label. */
  labelFor: (datum: T) => string; /** Lines of text stacked at the centre, hidden from assistive technology. */
  centre?: ReadonlyArray<OrbitCentreLine>; /** A ring between the core and the halo, classed `chart-orbit-pulse` so CSS can animate it. */
  pulse?: Readonly<{
    radius: number;
    colour: string;
  }>; /** Paint definitions, such as `radialGradient` from `effect-ui/paint`. */
  defs?: View.Children<M, never>; /** The node being inspected, by hover or focus. */
  activeKey?: string | null;
  selectedKey?: string | null; /** Called with a key when a node is hovered or focused, and with null when it is left. */
  onInspect?: (key: string | null) => M; /** Called when a node is clicked, or activated with Enter or Space. Makes nodes focusable buttons. */
  onSelect?: (key: string) => M;
}>;
/** Renders orbit geometry as an image or as a group of focusable node controls. */
declare function orbitChart<T, M>(h: Html.H<M>, options: OrbitChartOptions<T, M>): View.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
//#endregion
export { OrbitCentreLine, OrbitChartOptions, OrbitNodeStyle, orbitChart };