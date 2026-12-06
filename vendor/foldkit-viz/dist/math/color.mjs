//#region src/math/color.ts
function parseHex(hex) {
	const h = hex.startsWith("#") ? hex.slice(1) : hex;
	return [
		Number.parseInt(h.slice(0, 2), 16),
		Number.parseInt(h.slice(2, 4), 16),
		Number.parseInt(h.slice(4, 6), 16)
	];
}
function interpolateRgb(c0, c1) {
	const [r0, g0, b0] = parseHex(c0);
	const [r1, g1, b1] = parseHex(c1);
	return (t) => {
		return `rgb(${Math.round(r0 + (r1 - r0) * t)},${Math.round(g0 + (g1 - g0) * t)},${Math.round(b0 + (b1 - b0) * t)})`;
	};
}
function interpolateRgbBasis(colors) {
	if (colors.length === 0) return () => "rgb(0,0,0)";
	if (colors.length === 1) return () => colors[0] ?? "rgb(0,0,0)";
	const n = colors.length - 1;
	const interps = Array.from({ length: n }, (_, i) => interpolateRgb(colors[i] ?? "#000000", colors[i + 1] ?? "#ffffff"));
	return (t) => {
		const clamped = Math.max(0, Math.min(1, t));
		const segment = Math.min(Math.floor(clamped * n), n - 1);
		const localT = clamped * n - segment;
		return (interps[segment] ?? interps[0] ?? (() => "rgb(0,0,0)"))(localT);
	};
}
function colorScale(config) {
	const [d0, d1] = config.domain;
	const span = d1 - d0;
	const clamp = config.clamp ?? true;
	return (value) => {
		let t = span === 0 ? 0 : (value - d0) / span;
		if (clamp) t = Math.max(0, Math.min(1, t));
		return config.interpolator(t);
	};
}
function divergingScale(config) {
	const [d0, d1, d2] = config.domain;
	const clamp = config.clamp ?? true;
	const interpolator = config.interpolator;
	return (value) => {
		let t;
		if (value <= d1) {
			const span = d1 - d0;
			t = span === 0 ? 0 : (value - d0) / span * .5;
		} else {
			const span = d2 - d1;
			t = span === 0 ? 1 : .5 + (value - d1) / span * .5;
		}
		if (clamp) t = Math.max(0, Math.min(1, t));
		return interpolator(t);
	};
}
function hexToHsl(hex) {
	const [r, g, b] = parseHex(hex);
	const rn = r / 255, gn = g / 255, bn = b / 255;
	const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	if (max === min) return [
		0,
		0,
		l
	];
	const d = max - min;
	const s = d / (l > .5 ? 2 - max - min : max + min);
	let h;
	if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
	else if (max === gn) h = (bn - rn) / d + 2;
	else h = (rn - gn) / d + 4;
	return [
		h * 60,
		s,
		l
	];
}
function hue2rgb(p, q, t) {
	if (t < 0) t += 1;
	if (t > 1) t -= 1;
	if (t < 1 / 6) return p + (q - p) * 6 * t;
	if (t < 1 / 2) return q;
	if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
	return p;
}
function hslToRgb(h, s, l) {
	const hNorm = h / 360;
	const q = l < .5 ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;
	return [
		Math.round(hue2rgb(p, q, hNorm + 1 / 3) * 255),
		Math.round(hue2rgb(p, q, hNorm) * 255),
		Math.round(hue2rgb(p, q, hNorm - 1 / 3) * 255)
	];
}
function interpolateHsl(c0, c1) {
	const [h0, s0, l0] = hexToHsl(c0);
	const [h1, s1, l1] = hexToHsl(c1);
	let dh = h1 - h0;
	if (dh > 180) dh -= 360;
	if (dh < -180) dh += 360;
	return (t) => {
		const [r, g, b] = hslToRgb(h0 + dh * t, s0 + (s1 - s0) * t, l0 + (l1 - l0) * t);
		return `rgb(${r},${g},${b})`;
	};
}
const Xn = .96422, Yn = 1, Zn = .82521;
const t0Lab = 4 / 29, t1Lab = 6 / 29, t2Lab = 3 * t1Lab * t1Lab, t3Lab = t1Lab ** 3;
function labF(t) {
	return t > t3Lab ? Math.cbrt(t) : t / t2Lab + t0Lab;
}
function labFInv(t) {
	return t > t1Lab ? t ** 3 : t2Lab * (t - t0Lab);
}
function srgbExpand(c) {
	return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
}
function srgbCompress(c) {
	return c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055;
}
function hexToLab(hex) {
	const [r, g, b] = parseHex(hex);
	const rL = srgbExpand(r / 255), gL = srgbExpand(g / 255), bL = srgbExpand(b / 255);
	const x = labF((.4360747 * rL + .3850649 * gL + .1430804 * bL) / Xn);
	const y = labF((.2225045 * rL + .7168786 * gL + .0606169 * bL) / Yn);
	const z = labF((.0139322 * rL + .0971045 * gL + .7141733 * bL) / Zn);
	return [
		116 * y - 16,
		500 * (x - y),
		200 * (y - z)
	];
}
function labToRgbTriplet(L, a, b) {
	const y = (L + 16) / 116;
	const x = y + a / 500;
	const z = y - b / 200;
	const X = labFInv(x) * Xn, Y = labFInv(y) * Yn, Z = labFInv(z) * Zn;
	const r = srgbCompress(3.1338561 * X - 1.6168667 * Y - .4906146 * Z);
	const g = srgbCompress(-.9787684 * X + 1.9161415 * Y + .033454 * Z);
	const bv = srgbCompress(.0719453 * X - .2289914 * Y + 1.4052427 * Z);
	return [
		Math.max(0, Math.min(255, Math.round(r * 255))),
		Math.max(0, Math.min(255, Math.round(g * 255))),
		Math.max(0, Math.min(255, Math.round(bv * 255)))
	];
}
function interpolateLab(c0, c1) {
	const [L0, a0, b0] = hexToLab(c0);
	const [L1, a1, b1] = hexToLab(c1);
	return (t) => {
		const [r, g, b] = labToRgbTriplet(L0 + (L1 - L0) * t, a0 + (a1 - a0) * t, b0 + (b1 - b0) * t);
		return `rgb(${r},${g},${b})`;
	};
}
const HEX_COLOUR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** WCAG 2 relative luminance of a `#rgb` or `#rrggbb` colour. */
function luminance(colour) {
	const match = HEX_COLOUR.exec(colour);
	if (match?.[1] === void 0) throw new RangeError(`contrastRatio takes #rgb or #rrggbb colours, not "${colour}"`);
	const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
	const linear = (at) => {
		const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
	};
	return .2126 * linear(0) + .7152 * linear(2) + .0722 * linear(4);
}
/**
* The WCAG 2 contrast ratio of two opaque hex colours, from 1 (none) to 21
* (black on white): at least 4.5 for body text, 7 for AAA text, and 3 for
* graphics a reader needs, such as axes. Order does not matter.
*/
function contrastRatio(a, b) {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((lighter ?? 0) + .05) / ((darker ?? 0) + .05);
}
//#endregion
export { colorScale, contrastRatio, divergingScale, interpolateHsl, interpolateLab, interpolateRgb, interpolateRgbBasis };
