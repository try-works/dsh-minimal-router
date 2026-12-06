import { path } from "./path.mjs";
//#region src/shape/areaRadial.ts
/**
* Render a radial area (polar area / wind-rose segment).
*
* Points are traced outer-radius first (clockwise), then inner-radius in
* reverse (to close the shape correctly).
*/
function areaRadial(points, config = {}) {
	if (points.length === 0) return null;
	const { digits } = config;
	const buf = path(digits);
	for (let i = 0; i < points.length; i++) {
		const pt = points[i];
		if (!pt) continue;
		const x = pt.outerRadius * Math.sin(pt.angle);
		const y = -pt.outerRadius * Math.cos(pt.angle);
		if (i === 0) buf.moveTo(x, y);
		else buf.lineTo(x, y);
	}
	for (let i = points.length - 1; i >= 0; i--) {
		const pt = points[i];
		if (!pt) continue;
		const r = pt.innerRadius ?? 0;
		const x = r * Math.sin(pt.angle);
		const y = -r * Math.cos(pt.angle);
		buf.lineTo(x, y);
	}
	buf.closePath();
	const result = buf.toString();
	return result === "" ? null : result;
}
/**
* Render a single pie/donut wedge segment from `startAngle` to `endAngle`.
* More efficient than `areaRadial` when building segmented polar charts.
*/
function wedge(startAngle, endAngle, outerRadius, innerRadius = 0, steps = 32, digits) {
	if (steps < 1) return null;
	const buf = path(digits);
	const angleSpan = endAngle - startAngle;
	for (let i = 0; i <= steps; i++) {
		const angle = startAngle + i / steps * angleSpan;
		const x = outerRadius * Math.sin(angle);
		const y = -outerRadius * Math.cos(angle);
		if (i === 0) buf.moveTo(x, y);
		else buf.lineTo(x, y);
	}
	if (innerRadius > 0) for (let i = steps; i >= 0; i--) {
		const angle = startAngle + i / steps * angleSpan;
		buf.lineTo(innerRadius * Math.sin(angle), -innerRadius * Math.cos(angle));
	}
	else buf.lineTo(0, 0);
	buf.closePath();
	const result = buf.toString();
	return result === "" ? null : result;
}
//#endregion
export { areaRadial, wedge };
