//#region src/shape/chord.d.ts
type ChordSubgroup = Readonly<{
  index: number;
  subindex: number;
  startAngle: number;
  endAngle: number;
  value: number;
}>;
type Chord = Readonly<{
  source: ChordSubgroup;
  target: ChordSubgroup;
}>;
type ChordGroup = Readonly<{
  index: number;
  startAngle: number;
  endAngle: number;
  value: number;
}>;
type ChordLayout = Readonly<{
  groups: ReadonlyArray<ChordGroup>;
  chords: ReadonlyArray<Chord>;
}>;
type ChordConfig = Readonly<{
  padAngle?: number;
  sortGroups?: ((a: number, b: number) => number) | null;
  sortSubgroups?: ((a: number, b: number) => number) | null;
}>;
declare function chord(matrix: ReadonlyArray<ReadonlyArray<number>>, config?: ChordConfig): ChordLayout;
type RibbonConfig = Readonly<{
  radius: number;
  sourceRadius?: number;
  targetRadius?: number;
}>;
declare function ribbon(source: ChordSubgroup, target: ChordSubgroup, config: RibbonConfig): string;
//#endregion
export { Chord, ChordConfig, ChordGroup, ChordLayout, ChordSubgroup, RibbonConfig, chord, ribbon };