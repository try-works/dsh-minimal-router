import { path } from "./path.mjs";
//#region src/shape/lineRadial.ts
function lineRadial(points, config = {}) {
	const { closed = false, digits } = config;
	if (points.length === 0) return null;
	const buf = path(digits);
	for (let i = 0; i < points.length; i++) {
		const pt = points[i];
		if (pt === void 0) continue;
		const [angle, radius] = pt;
		const x = radius * Math.sin(angle);
		const y = -radius * Math.cos(angle);
		if (i === 0) buf.moveTo(x, y);
		else buf.lineTo(x, y);
	}
	if (closed) buf.closePath();
	const result = buf.toString();
	return result === "" ? null : result;
}
//#endregion
export { lineRadial };
