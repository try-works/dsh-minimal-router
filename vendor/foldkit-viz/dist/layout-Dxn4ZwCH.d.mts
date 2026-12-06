//#region src/chart/layout.d.ts
type Domain = readonly [number, number];
type ChartMargins = Readonly<{
  top: number;
  right: number;
  bottom: number;
  left: number;
}>;
type ChartFrame = Readonly<{
  width: number;
  height: number;
  margins: ChartMargins;
}>;
/**
 * How an axis maps data to position. Time values are epoch milliseconds. Time
 * axes default to UTC so a server and a browser in another zone agree on ticks
 * and labels; `zone: 'local'` opts into the viewer's zone.
 */
type AxisScale = Readonly<{
  type: 'linear';
}> | Readonly<{
  type: 'log';
  base?: number;
}> | Readonly<{
  type: 'symlog';
  constant?: number;
}> | Readonly<{
  type: 'pow';
  exponent: number;
}> | Readonly<{
  type: 'time';
  zone?: 'utc' | 'local';
}>;
type CartesianConfig = Readonly<{
  frame: ChartFrame;
  xDomain?: Domain;
  yDomain?: Domain;
  xScale?: AxisScale;
  yScale?: AxisScale;
  xTickCount?: number;
  yTickCount?: number;
  includeZero?: Readonly<{
    x: boolean;
    y: boolean;
  }>;
}>;
type PlotBounds = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}>;
type CartesianLayout = Readonly<{
  frame: ChartFrame;
  plot: PlotBounds;
  xDomain: Domain;
  yDomain: Domain;
  xScale: AxisScale;
  yScale: AxisScale;
  x: (value: number) => number;
  y: (value: number) => number;
}>;
/** `label` is the scale's default text for the tick; ticks built by hand may omit it. */
type AxisTick = Readonly<{
  value: number;
  position: number;
  label?: string;
}>;
//#endregion
export { ChartFrame as a, PlotBounds as c, CartesianLayout as i, AxisTick as n, ChartMargins as o, CartesianConfig as r, Domain as s, AxisScale as t };