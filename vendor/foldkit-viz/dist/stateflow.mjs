import { t as runForceLayout } from "./simulation-C8-udOf3.mjs";
//#region src/stateflow/index.ts
const assertUniqueIds = (kind, ids) => {
	const seen = /* @__PURE__ */ new Set();
	for (const id of ids) {
		if (seen.has(id)) throw new Error(`Duplicate ${kind} ID: ${id}`);
		seen.add(id);
	}
};
const validateGraph = (graph) => {
	assertUniqueIds("node", graph.nodes.map(({ id }) => id));
	assertUniqueIds("edge", graph.edges.map(({ id }) => id));
	const nodeIds = new Set(graph.nodes.map(({ id }) => id));
	for (const edge of graph.edges) {
		if (!nodeIds.has(edge.source)) throw new Error(`Edge ${edge.id} references unknown node: ${edge.source}`);
		if (!nodeIds.has(edge.target)) throw new Error(`Edge ${edge.id} references unknown node: ${edge.target}`);
	}
};
const positionFor = (positions, id, error) => {
	const position = positions.get(id);
	if (!position) throw new Error(error);
	return position;
};
const layoutEdge = (edge, positions) => {
	const source = positionFor(positions, edge.source, `Layout is missing endpoint position for edge: ${edge.id}`);
	const target = positionFor(positions, edge.target, `Layout is missing endpoint position for edge: ${edge.id}`);
	return {
		...edge,
		x1: source.x,
		y1: source.y,
		x2: target.x,
		y2: target.y
	};
};
function layoutStateFlow(graph, options = {}) {
	validateGraph(graph);
	const layout = runForceLayout({
		nodes: graph.nodes,
		links: graph.edges,
		...options
	});
	const positions = new Map(layout.nodes.map((node) => [node.id, node]));
	return {
		nodes: graph.nodes.map((node) => ({
			...node,
			...positionFor(positions, node.id, `Layout is missing position for node: ${node.id}`)
		})),
		edges: graph.edges.map((edge) => layoutEdge(edge, positions))
	};
}
//#endregion
export { layoutStateFlow };
