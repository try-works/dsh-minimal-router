//#region src/math/regression.d.ts
/**
 * Least-squares and locally weighted regression for chart overlays.
 *
 * Non-finite pairs are skipped. Fits are computed on centred and scaled x, so
 * large x values such as epoch milliseconds stay accurate; `coefficients` are
 * still reported for the original x, lowest power first.
 */
type RegressionAccessors<T> = Readonly<{
  x: (datum: T, index: number) => number;
  y: (datum: T, index: number) => number;
}>;
type ConfidenceInterval = Readonly<{
  fit: number;
  lower: number;
  upper: number;
}>;
type RegressionFit = Readonly<{
  degree: number; /** Polynomial coefficients in x, lowest power first. */
  coefficients: ReadonlyArray<number>;
  n: number;
  rSquared: number;
  residualStandardError: number;
  predict: (x: number) => number; /** Confidence interval for the fitted mean at x. Default level 0.95. */
  interval: (x: number, level?: number) => ConfidenceInterval;
}>;
/** Least-squares polynomial fit of the given degree, with confidence intervals for the mean. */
declare function polynomialRegression<T>(data: ReadonlyArray<T>, accessors: RegressionAccessors<T>, options: Readonly<{
  degree: number;
}>): RegressionFit;
/** Ordinary least-squares straight line: `coefficients` are [intercept, slope]. */
declare function linearRegression<T>(data: ReadonlyArray<T>, accessors: RegressionAccessors<T>): RegressionFit;
type LoessOptions = Readonly<{
  /** Share of points in each local fit, in (0, 1]. Default 0.3. */bandwidth?: number; /** Robustness iterations that down-weight outliers. Default 2. */
  iterations?: number;
}>;
type SmoothedPoint = Readonly<{
  x: number;
  y: number;
}>;
/**
 * Cleveland's LOESS: a weighted local linear fit at each point, with optional
 * robustness iterations. Returns the smoothed curve sorted by x.
 */
declare function loess<T>(data: ReadonlyArray<T>, accessors: RegressionAccessors<T>, options?: LoessOptions): ReadonlyArray<SmoothedPoint>;
//#endregion
export { ConfidenceInterval, LoessOptions, RegressionAccessors, RegressionFit, SmoothedPoint, linearRegression, loess, polynomialRegression };