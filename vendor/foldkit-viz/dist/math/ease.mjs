//#region src/math/ease.ts
const easeLinear = (t) => t;
const easeCubicIn = (t) => t * t * t;
const easeCubicOut = (t) => 1 - (1 - t) ** 3;
const easeCubicInOut = (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const easeSinIn = (t) => 1 - Math.cos(t * Math.PI / 2);
const easeSinOut = (t) => Math.sin(t * Math.PI / 2);
const easeSinInOut = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const OVERSHOOT = 1.70158;
const easeBackIn = (t) => t * t * ((OVERSHOOT + 1) * t - OVERSHOOT);
const easeBackOut = (t) => 1 + (t - 1) ** 2 * ((OVERSHOOT + 1) * (t - 1) + OVERSHOOT);
const easeBackInOut = (t) => {
	const s = OVERSHOOT * 1.525;
	return t < .5 ? (2 * t) ** 2 * ((s + 1) * 2 * t - s) / 2 : ((2 * t - 2) ** 2 * ((s + 1) * (2 * t - 2) + s) + 2) / 2;
};
function bounceOut(t) {
	const b1 = 4 / 11, b2 = 6 / 11, b3 = 8 / 11, b4 = 3 / 4, b5 = 9 / 11, b6 = 10 / 11, b7 = 15 / 16, b8 = 21 / 22, b9 = 63 / 64;
	const b0 = 1 / b1 / b1;
	if (t < b1) return b0 * t * t;
	if (t < b3) return b0 * (t -= b2) * t + b4;
	if (t < b6) return b0 * (t -= b5) * t + b7;
	return b0 * (t -= b8) * t + b9;
}
const easeBounceOut = bounceOut;
const easeBounceIn = (t) => 1 - bounceOut(1 - t);
const easeBounceInOut = (t) => t < .5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2;
function tpmt(x) {
	return (2 ** (-10 * x) - .0009765625) * 1.0009775171065494;
}
const ELASTIC_PERIOD = .3;
const easeElasticOut = (t) => {
	if (t === 0 || t === 1) return t;
	const p = ELASTIC_PERIOD;
	return tpmt(t) * Math.sin((t - p / (2 * Math.PI) * Math.asin(1)) * (2 * Math.PI) / p) + 1;
};
const easeElasticIn = (t) => 1 - easeElasticOut(1 - t);
const easeElasticInOut = (t) => t < .5 ? (1 - easeElasticOut(1 - 2 * t)) / 2 : (1 + easeElasticOut(2 * t - 1)) / 2;
//#endregion
export { easeBackIn, easeBackInOut, easeBackOut, easeBounceIn, easeBounceInOut, easeBounceOut, easeCubicIn, easeCubicInOut, easeCubicOut, easeElasticIn, easeElasticInOut, easeElasticOut, easeLinear, easeSinIn, easeSinInOut, easeSinOut };
