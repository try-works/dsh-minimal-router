//#region src/math/random.d.ts
type Rng = () => number;
declare function randomLcg(seed?: number): Rng;
declare function randomUniform(min?: number, max?: number, rng?: Rng): () => number;
declare function randomNormal(mu?: number, sigma?: number, rng?: Rng): () => number;
declare function randomLogNormal(mu?: number, sigma?: number, rng?: Rng): () => number;
//#endregion
export { Rng, randomLcg, randomLogNormal, randomNormal, randomUniform };