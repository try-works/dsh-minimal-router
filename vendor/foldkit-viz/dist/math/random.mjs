//#region src/math/random.ts
function randomLcg(seed = Date.now()) {
	const mul = 1664525;
	const inc = 1013904223;
	const eps = 1 / 4294967296;
	let state = seed | 0;
	return () => {
		state = mul * state + inc | 0;
		return eps * (state >>> 0);
	};
}
function randomUniform(min = 0, max = 1, rng = Math.random) {
	return () => min + (max - min) * rng();
}
function randomNormal(mu = 0, sigma = 1, rng = Math.random) {
	return () => {
		let x;
		let y;
		let r;
		do {
			x = rng() * 2 - 1;
			y = rng() * 2 - 1;
			r = x * x + y * y;
		} while (!r || r > 1);
		return mu + sigma * y * Math.sqrt(-2 * Math.log(r) / r);
	};
}
function randomLogNormal(mu = 0, sigma = 1, rng = Math.random) {
	const normal = randomNormal(mu, sigma, rng);
	return () => Math.exp(normal());
}
//#endregion
export { randomLcg, randomLogNormal, randomNormal, randomUniform };
