//#region src/shape/link.ts
const r3 = (n) => Math.round(n * 1e3) / 1e3;
function linkVertical(source, target) {
	const my = r3((source.y + target.y) / 2);
	const sx = r3(source.x);
	const sy = r3(source.y);
	const tx = r3(target.x);
	return `M${sx},${sy}C${sx},${my} ${tx},${my} ${tx},${r3(target.y)}`;
}
function linkHorizontal(source, target) {
	const mx = r3((source.x + target.x) / 2);
	const sx = r3(source.x);
	const sy = r3(source.y);
	const tx = r3(target.x);
	const ty = r3(target.y);
	return `M${sx},${sy}C${mx},${sy} ${mx},${ty} ${tx},${ty}`;
}
function toCartesian(angle, radius) {
	return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}
function linkRadial(source, target) {
	const midR = (source.radius + target.radius) / 2;
	const [sx, sy] = toCartesian(source.angle, source.radius);
	const [c1x, c1y] = toCartesian(source.angle, midR);
	const [c2x, c2y] = toCartesian(target.angle, midR);
	const [tx, ty] = toCartesian(target.angle, target.radius);
	return `M${r3(sx)},${r3(sy)}C${r3(c1x)},${r3(c1y)} ${r3(c2x)},${r3(c2y)} ${r3(tx)},${r3(ty)}`;
}
//#endregion
export { linkHorizontal, linkRadial, linkVertical };
