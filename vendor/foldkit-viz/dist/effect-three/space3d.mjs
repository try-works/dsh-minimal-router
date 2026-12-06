import { darkTheme } from "../chart/theme.mjs";
import { rgbOf } from "../chart/space3d.mjs";
import { billboard, group, label, line, points } from "@opsydyn/effect-three/kernel";
//#region src/effect-three/space3d.ts
/** The cube's box, grid and labels. */
function space3dNodes(space, options) {
	const theme = options.theme ?? darkTheme;
	const fontSize = options.fontSize ?? space.half * .1;
	const { key } = options;
	return [
		line({
			key: `${key}-box`,
			points: space.box.flat(),
			segments: true,
			color: rgbOf(theme.axis)
		}),
		line({
			key: `${key}-grid`,
			points: space.grid.flat(),
			segments: true,
			color: rgbOf(theme.grid),
			opacity: .6,
			transparent: true
		}),
		...space.axes.flatMap((axis) => [...axis.ticks.map((tick, i) => label({
			key: `${key}-${axis.name}-tick-${i}`,
			text: tick.label,
			position: tick.position,
			rotation: billboard(),
			fontSize,
			color: rgbOf(theme.mutedText),
			anchorX: "center",
			anchorY: "middle"
		})), label({
			key: `${key}-${axis.name}-title`,
			text: axis.label,
			position: axis.labelPosition,
			rotation: billboard(),
			fontSize: fontSize * 1.25,
			color: rgbOf(theme.text),
			anchorX: "center",
			anchorY: "middle"
		})])
	];
}
/** A 3D scatter: its axes and its points, round dots of `pointSize` pixels (default 6). */
function scatter3dScene(scatter, options) {
	return group({
		key: options.key,
		children: [...space3dNodes(scatter.space, options), points({
			key: `${options.key}-points`,
			positions: scatter.positions,
			colors: scatter.colors,
			size: options.pointSize ?? 6,
			sizeAttenuation: false,
			round: true
		})]
	});
}
/** A surface: its axes and its wireframe, coloured by height. */
function surface3dScene(surface, options) {
	return group({
		key: options.key,
		children: [...space3dNodes(surface.space, options), line({
			key: `${options.key}-surface`,
			points: surface.points,
			segments: true,
			vertexColors: surface.colors,
			width: 1.5
		})]
	});
}
//#endregion
export { scatter3dScene, space3dNodes, surface3dScene };
