//#region src/shape/globe.ts
const GLOBE_EPSILON = 1e-9;
const radians = Math.PI / 180;
function validateCoordinate(coordinate) {
	if (coordinate.length !== 2 || !coordinate.every(Number.isFinite) || Math.abs(coordinate[1]) > 90) throw new RangeError("Globe coordinates require finite longitude and latitude within [-90,90]");
}
function validateView(view) {
	validateCoordinate(view.center);
	if (!Number.isFinite(view.radius) || view.radius <= 0 || view.translate.length !== 2 || !view.translate.every(Number.isFinite)) throw new RangeError("Globe view requires a positive finite radius and finite translation");
}
function rotate(coordinate, center) {
	validateCoordinate(coordinate);
	const lambda = (coordinate[0] % 360 - center[0] % 360) * radians;
	const phi = coordinate[1] * radians;
	const tilt = center[1] * radians;
	const x = Math.cos(phi) * Math.cos(lambda);
	const z = Math.sin(phi);
	const facing = x * Math.cos(tilt) + z * Math.sin(tilt);
	return [
		Math.abs(facing) <= 1e-9 ? 0 : facing,
		Math.cos(phi) * Math.sin(lambda),
		z * Math.cos(tilt) - x * Math.sin(tilt)
	];
}
function screen(vector, view) {
	const point = [view.translate[0] + view.radius * vector[1], view.translate[1] - view.radius * vector[2]];
	if (!point.every(Number.isFinite)) throw new RangeError("Globe screen coordinates overflow");
	return point;
}
function projectGlobePoint(coordinate, view) {
	validateView(view);
	const vector = rotate(coordinate, view.center);
	const [x, y] = screen(vector, view);
	return {
		x,
		y,
		facing: vector[0],
		visible: vector[0] >= 0
	};
}
function horizon(a, b) {
	const t = a[0] / (a[0] - b[0]);
	const y = a[1] * (1 - t) + b[1] * t;
	const z = a[2] * (1 - t) + b[2] * t;
	const length = Math.hypot(y, z);
	if (length === 0) throw new RangeError("Ambiguous horizon intersection");
	return [
		0,
		y / length,
		z / length
	];
}
function clipGlobeLine(coordinates, view) {
	validateView(view);
	const vectors = coordinates.map((coordinate) => rotate(coordinate, view.center));
	const segments = [];
	let current = [];
	const append = (vector) => {
		const point = screen(vector, view);
		const last = current.at(-1);
		if (last === void 0 || last[0] !== point[0] || last[1] !== point[1]) current.push(point);
	};
	const finish = () => {
		if (current.length >= 2) segments.push(current);
		current = [];
	};
	let previous;
	for (const vector of vectors) {
		if (previous !== void 0) {
			if (Math.hypot(vector[0] + previous[0], vector[1] + previous[1], vector[2] + previous[2]) <= 1e-9) throw new RangeError("Antipodal edges do not define a unique minor arc");
			const wasVisible = previous[0] >= 0;
			const visible = vector[0] >= 0;
			if (wasVisible !== visible) append(horizon(previous, vector));
			if (!visible) finish();
		}
		if (vector[0] >= 0) append(vector);
		previous = vector;
	}
	finish();
	return segments;
}
//#endregion
export { GLOBE_EPSILON, clipGlobeLine, projectGlobePoint };
