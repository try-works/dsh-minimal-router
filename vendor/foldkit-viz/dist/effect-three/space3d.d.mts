import { t as ChartTheme } from "../theme-B_5IRN3Z.mjs";
import { Scatter3d, Space3d, Surface3d } from "../chart/space3d.mjs";
import { GroupNode, SceneNode } from "@opsydyn/effect-three/kernel";

//#region src/effect-three/space3d.d.ts
/**
 * 3D chart geometry (chart/space3d) as effect-three scene descriptions: plain
 * data the parent places in its scene, so the camera, gestures and selection
 * stay in its Model. Tick and axis labels are effect-three Labels, drawn when
 * the environment has a label engine (effect-three-troika) and empty without.
 * Optional: install @opsydyn/effect-three to use it.
 */
type Space3dSceneOptions = Readonly<{
  /** The group's key, prefixing every node inside it. Keys must be unique in the scene. */key: string; /** Colours for the box, grid and labels. Default darkTheme. */
  theme?: Pick<ChartTheme, 'text' | 'mutedText' | 'grid' | 'axis'>; /** Label size in scene units. Default a tenth of the cube's half side. */
  fontSize?: number;
}>;
/** The cube's box, grid and labels. */
declare function space3dNodes(space: Space3d, options: Space3dSceneOptions): ReadonlyArray<SceneNode>;
/** A 3D scatter: its axes and its points, round dots of `pointSize` pixels (default 6). */
declare function scatter3dScene(scatter: Scatter3d, options: Space3dSceneOptions & Readonly<{
  pointSize?: number;
}>): GroupNode;
/** A surface: its axes and its wireframe, coloured by height. */
declare function surface3dScene(surface: Surface3d, options: Space3dSceneOptions): GroupNode;
//#endregion
export { Space3dSceneOptions, scatter3dScene, space3dNodes, surface3dScene };