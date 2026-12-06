//#region src/math/time.d.ts
type TimeScaleConfig = Readonly<{
  domain: readonly [Date, Date];
  range: readonly [number, number];
  clamp?: boolean;
}>;
declare function scaleTime(config: TimeScaleConfig): (date: Date) => number;
declare function timeTicks(domain: readonly [Date, Date], count?: number): ReadonlyArray<Date>;
/** As `timeTicks`, on UTC calendar boundaries, so every machine produces the same ticks. */
declare function utcTicks(domain: readonly [Date, Date], count?: number): ReadonlyArray<Date>;
declare function timeTickFormat(date: Date): string;
/** As `timeTickFormat`, read in UTC, so a server and a browser in other zones agree. */
declare function utcTickFormat(date: Date): string;
declare function timeNice(domain: readonly [Date, Date], count?: number): readonly [Date, Date];
/**
 * Format a Date using a strftime-like specifier string.
 *
 * Supported directives:
 * `%Y` 4-digit year · `%y` 2-digit year · `%m` month 01–12 · `%d` day 01–31
 * `%H` hour 00–23 · `%I` hour 01–12 · `%M` minute · `%S` second · `%L` ms 000–999
 * `%p` AM/PM · `%P` am/pm · `%a` short weekday · `%A` full weekday
 * `%b` short month · `%B` full month · `%j` day of year 001–366
 * `%e` day 1–31 space-padded · `%f` microseconds (ms × 1000)
 * `%%` literal percent
 */
declare function timeFormat(specifier: string): (date: Date) => string;
/**
 * Parse a date string using a strftime-like specifier.
 * Returns a Date or null if parsing fails.
 * Supports the same directives as `timeFormat`.
 */
declare function timeParse(specifier: string): (str: string) => Date | null;
//#endregion
export { TimeScaleConfig, scaleTime, timeFormat, timeNice, timeParse, timeTickFormat, timeTicks, utcTickFormat, utcTicks };