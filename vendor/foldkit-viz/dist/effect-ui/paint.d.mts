import { Html } from "effect/ui/html";
import * as _$effect_ui_View0 from "effect/ui/View";

//#region src/svg/paint-validation.d.ts
type GradientStop = Readonly<{
  offset: number;
  colour: string;
  opacity?: number;
}>;
type GradientOptions = Readonly<{
  id: string;
  stops: ReadonlyArray<GradientStop>;
}>;
type PatternOptions = Readonly<{
  id: string;
  colour: string;
  spacing: number;
}>;
//#endregion
//#region src/effect-ui/paint.d.ts
/** Paint identifiers are caller-owned and unique across the containing page. */
declare function dotPattern<M>(h: Html.H<M>, {
  id,
  colour,
  spacing,
  radius
}: PatternOptions & Readonly<{
  radius?: number;
}>): _$effect_ui_View0.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
declare function hatchPattern<M>(h: Html.H<M>, {
  id,
  colour,
  spacing,
  strokeWidth,
  angle
}: PatternOptions & Readonly<{
  strokeWidth?: number;
  angle?: number;
}>): _$effect_ui_View0.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
declare function linearGradient<M>(h: Html.H<M>, options: GradientOptions & Readonly<{
  x1?: string;
  y1?: string;
  x2?: string;
  y2?: string;
}>): _$effect_ui_View0.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
declare function radialGradient<M>(h: Html.H<M>, options: GradientOptions & Readonly<{
  cx?: string;
  cy?: string;
  radius?: string;
}>): _$effect_ui_View0.ContainerBuilder<M, never, Record<string, unknown>, unknown, string>;
//#endregion
export { type GradientOptions, type GradientStop, type PatternOptions, dotPattern, hatchPattern, linearGradient, radialGradient };