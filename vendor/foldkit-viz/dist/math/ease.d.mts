//#region src/math/ease.d.ts
declare const easeLinear: (t: number) => number;
declare const easeCubicIn: (t: number) => number;
declare const easeCubicOut: (t: number) => number;
declare const easeCubicInOut: (t: number) => number;
declare const easeSinIn: (t: number) => number;
declare const easeSinOut: (t: number) => number;
declare const easeSinInOut: (t: number) => number;
declare const easeBackIn: (t: number) => number;
declare const easeBackOut: (t: number) => number;
declare const easeBackInOut: (t: number) => number;
declare function bounceOut(t: number): number;
declare const easeBounceOut: typeof bounceOut;
declare const easeBounceIn: (t: number) => number;
declare const easeBounceInOut: (t: number) => number;
declare const easeElasticOut: (t: number) => number;
declare const easeElasticIn: (t: number) => number;
declare const easeElasticInOut: (t: number) => number;
//#endregion
export { easeBackIn, easeBackInOut, easeBackOut, easeBounceIn, easeBounceInOut, easeBounceOut, easeCubicIn, easeCubicInOut, easeCubicOut, easeElasticIn, easeElasticInOut, easeElasticOut, easeLinear, easeSinIn, easeSinInOut, easeSinOut };