//#region src/math/format.ts
const SI = [
	"y",
	"z",
	"a",
	"f",
	"p",
	"n",
	"µ",
	"m",
	"",
	"k",
	"M",
	"G",
	"T",
	"P",
	"E",
	"Z",
	"Y"
];
function siGroupIndex(exp) {
	return Math.max(0, Math.min(16, Math.floor(exp / 3) + 8));
}
function trimZeros(s) {
	const dot = s.indexOf(".");
	if (dot < 0) return s;
	let end = s.length - 1;
	while (end > dot && s[end] === "0") end--;
	if (s[end] === ".") end--;
	return s.slice(0, end + 1);
}
function addCommas(s) {
	const dotIdx = s.indexOf(".");
	const int = dotIdx < 0 ? s : s.slice(0, dotIdx);
	const dec = dotIdx < 0 ? "" : s.slice(dotIdx);
	const neg = int.startsWith("-");
	const digits = neg ? int.slice(1) : int;
	return (neg ? "-" : "") + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + dec;
}
function parseSpec(spec) {
	const m = /^(,)?(?:\.(\d+))?(~)?([fesgd%]?)$/.exec(spec.trim());
	if (!m) return {
		comma: false,
		precision: void 0,
		trim: false,
		type: ""
	};
	return {
		comma: m[1] === ",",
		precision: m[2] != null ? parseInt(m[2], 10) : void 0,
		trim: m[3] === "~",
		type: m[4] ?? ""
	};
}
/**
* Returns a formatter function for the given D3-style specifier string.
*
* Supported: [,][.precision][~][type]
*   f  — fixed decimal (default precision 6)
*   %  — percentage ×100 (default precision 6)
*   s  — SI prefix (k M G T …); precision = significant figures (default 3)
*   e  — exponential notation
*   d  — integer (rounds to nearest)
*   g  — significant digits via toPrecision
*   ,  — thousands separator
*   ~  — trim trailing zeros
*/
function format(specifier) {
	const { comma, precision, trim, type } = parseSpec(specifier);
	return (value) => {
		if (!Number.isFinite(value)) return String(value);
		switch (type) {
			case "f": {
				let r = value.toFixed(precision ?? 6);
				if (trim) r = trimZeros(r);
				if (comma) r = addCommas(r);
				return r;
			}
			case "%": {
				const raw = (value * 100).toFixed(precision ?? 6);
				const num = trim ? trimZeros(raw) : raw;
				return `${comma ? addCommas(num) : num}%`;
			}
			case "s": {
				if (value === 0) return "0";
				const gi = siGroupIndex(Math.floor(Math.log10(Math.abs(value))));
				const siSuffix = SI[gi] ?? "";
				const scaled = value / 10 ** ((gi - 8) * 3);
				const p = precision ?? 3;
				const scaledAbs = Math.abs(scaled);
				const dec = scaledAbs > 0 ? Math.max(0, p - Math.floor(Math.log10(scaledAbs)) - 1) : 0;
				let num = scaled.toFixed(dec);
				if (trim) num = trimZeros(num);
				return num + siSuffix;
			}
			case "e": {
				let r = value.toExponential(precision ?? 6);
				if (trim) r = trimZeros(r);
				return r;
			}
			case "d": {
				const r = Math.round(value).toString();
				return comma ? addCommas(r) : r;
			}
			case "g": {
				let r = parseFloat(value.toPrecision(precision ?? 6)).toString();
				if (comma) r = addCommas(r);
				return r;
			}
			default: return String(value);
		}
	};
}
/** Format with SI prefix and trimmed trailing zeros (convenience wrapper). */
function siFormat(value, precision = 2) {
	return format(`.${precision}~s`)(value);
}
//#endregion
export { format, siFormat };
