import * as Command from "@effect/ui/Command";
import * as Html from "@effect/ui/html/Html";
import * as HtmlCommand from "@effect/ui/html/HtmlCommand";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import { cached } from "./number.js";
export const CalendarDate = /*#__PURE__*/Schema.Union([Schema.DateTimeUtc, Schema.DateTimeZoned]);
export const CalendarLocale = /*#__PURE__*/Schema.Union([Schema.String, /*#__PURE__*/Schema.Array(Schema.String)]);
const CalendarWeekdayNumber = /*#__PURE__*/Schema.Literals([0, 1, 2, 3, 4, 5, 6]);
export const CalendarGridKey = /*#__PURE__*/Schema.Literals(["previousDay", "nextDay", "previousWeek", "nextWeek", "startOfWeek", "endOfWeek", "previousMonth", "nextMonth", "previousYear", "nextYear"]);
export const CalendarGridPropsFields = {
  month: CalendarDate,
  today: CalendarDate,
  min: /*#__PURE__*/Schema.optional(CalendarDate),
  max: /*#__PURE__*/Schema.optional(CalendarDate),
  firstDayOfWeek: /*#__PURE__*/Schema.optional(CalendarWeekdayNumber),
  locale: /*#__PURE__*/Schema.optional(CalendarLocale),
  disabled: /*#__PURE__*/Schema.optional(Schema.Boolean),
  readOnly: /*#__PURE__*/Schema.optional(Schema.Boolean)
};
export const CalendarGridModel = /*#__PURE__*/Schema.Struct({
  focusedDay: /*#__PURE__*/Schema.NullOr(Schema.DateTimeUtc),
  focused: Schema.Boolean,
  shownMonth: Schema.DateTimeUtc,
  pendingFocus: /*#__PURE__*/Schema.NullOr(Schema.DateTimeUtc),
  // The root's CSS `direction` is right-to-left.
  rtl: Schema.Boolean
});
export const CalendarDayRef = /*#__PURE__*/Html.ref("CalendarDay", "button");
const dayMillis = 86_400_000;
export const toDay = date => DateTime.isUtc(date) && date.epochMilliseconds % dayMillis === 0 ? date : DateTime.removeTime(date);
export const normalizeOptional = date => date == null ? null : toDay(date);
export const startOfMonth = date => DateTime.startOf(toDay(date), "month");
const endOfMonth = date => DateTime.removeTime(DateTime.endOf(date, "month"));
export const dateKey = date => DateTime.formatIsoDateUtc(date);
export const sameDay = (a, b) => DateTime.Equivalence(a, b);
export const sameMonth = (a, b) => DateTime.getPartUtc(a, "year") === DateTime.getPartUtc(b, "year") && DateTime.getPartUtc(a, "month") === DateTime.getPartUtc(b, "month");
export const isOutOfRange = (date, min, max) => min !== null && DateTime.isLessThan(date, min) || max !== null && DateTime.isGreaterThan(date, max);
const clampDate = (date, min, max) => {
  const lower = min === null ? date : DateTime.max(date, min);
  return max === null ? lower : DateTime.min(lower, max);
};
export const canStepMonth = (monthStart, months, min, max) => months < 0 ? min === null || DateTime.isGreaterThan(monthStart, min) : max === null || DateTime.isLessThan(endOfMonth(monthStart), max);
export const focusDay = date => HtmlCommand.Focus.make({
  ref: CalendarDayRef.at(dateKey(date))
}).pipe(Command.asNoop);
const formatters = /*#__PURE__*/new Map();
export const formatterOf = (locale, options) => cached(formatters, {
  locale,
  options
}, () => new Intl.DateTimeFormat(locale,
// The grid is Gregorian, so labels must be too, whatever the locale's
// default calendar.
{
  ...options,
  calendar: "gregory",
  timeZone: "UTC"
}));
const weekStarts = /*#__PURE__*/new Map();
export const firstDayOfWeek = locale => cached(weekStarts, {
  locale
}, () => {
  try {
    // `supportedLocalesOf` keeps a `-u-fw-` override that a resolved locale
    // drops.
    const loc = new Intl.Locale(Intl.DateTimeFormat.supportedLocalesOf(locale)[0] ?? formatterOf(locale, {}).resolvedOptions().locale);
    const info = typeof loc.getWeekInfo === "function" ? loc.getWeekInfo() : loc.weekInfo;
    const firstDay = info?.firstDay;
    if (typeof firstDay === "number" && firstDay >= 1 && firstDay <= 7) {
      return firstDay % 7;
    }
  } catch {
    // Fall back to Monday when Intl.Locale week info is unavailable.
  }
  return 1;
});
export const weeksOfMonth = (monthStart, weekStartsOn) => {
  const first = DateTime.startOf(monthStart, "week", {
    weekStartsOn
  });
  const last = DateTime.removeTime(DateTime.endOf(endOfMonth(monthStart), "week", {
    weekStartsOn
  }));
  const weeks = [];
  let day = first;
  while (DateTime.isLessThanOrEqualTo(day, last)) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(day);
      day = DateTime.add(day, {
        days: 1
      });
    }
    weeks.push(week);
  }
  return weeks;
};
// 2023-01-01 is a Sunday in UTC (weekDay === 0).
const referenceSunday = /*#__PURE__*/DateTime.makeUnsafe("2023-01-01T00:00:00Z");
const weekdays = /*#__PURE__*/new Map();
export const weekdayNames = (locale, weekStartsOn) => cached(weekdays, {
  locale,
  weekStartsOn
}, () => {
  const shortFmt = formatterOf(locale, {
    weekday: "short"
  });
  const longFmt = formatterOf(locale, {
    weekday: "long"
  });
  return Array.from({
    length: 7
  }, (_, i) => {
    const day = DateTime.add(referenceSunday, {
      days: (weekStartsOn + i) % 7
    });
    return {
      short: DateTime.formatIntl(day, shortFmt),
      long: DateTime.formatIntl(day, longFmt)
    };
  });
});
export const formatMonthTitle = (monthStart, locale) => DateTime.formatIntl(monthStart, formatterOf(locale, {
  month: "long",
  year: "numeric"
}));
export const fullDateFormatter = locale => formatterOf(locale, {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric"
});
export const gridKeyOf = (key, shift, rtl) => {
  if (key === "PageUp") return shift ? "previousYear" : "previousMonth";
  if (key === "PageDown") return shift ? "nextYear" : "nextMonth";
  if (shift) return undefined;
  if (key === "ArrowLeft") return rtl ? "nextDay" : "previousDay";
  if (key === "ArrowRight") return rtl ? "previousDay" : "nextDay";
  if (key === "ArrowUp") return "previousWeek";
  if (key === "ArrowDown") return "nextWeek";
  if (key === "Home") return "startOfWeek";
  if (key === "End") return "endOfWeek";
  return undefined;
};
const steps = {
  previousDay: {
    days: -1
  },
  nextDay: {
    days: 1
  },
  previousWeek: {
    weeks: -1
  },
  nextWeek: {
    weeks: 1
  },
  previousMonth: {
    months: -1
  },
  nextMonth: {
    months: 1
  },
  previousYear: {
    years: -1
  },
  nextYear: {
    years: 1
  }
};
export const moveDate = (date, move, weekStartsOn, min, max) => {
  const raw = move === "startOfWeek" ? DateTime.startOf(date, "week", {
    weekStartsOn
  }) : move === "endOfWeek" ? DateTime.removeTime(DateTime.endOf(date, "week", {
    weekStartsOn
  })) : DateTime.add(date, steps[move]);
  const clamped = clampDate(raw, min, max);
  // An empty range (`min` after `max`) has no day to move to.
  return isOutOfRange(clamped, min, max) ? date : clamped;
};
const withDayInMonth = (monthStart, dayNumber) => {
  const maxDay = DateTime.getPartUtc(endOfMonth(monthStart), "day");
  return DateTime.setPartsUtc(monthStart, {
    day: Math.min(dayNumber, maxDay)
  });
};
const shown = (context, date) => date !== null && sameMonth(date, context.monthStart) && !isOutOfRange(date, context.min, context.max) ? date : null;
const clampedShown = (context, date) => shown(context, clampDate(date, context.min, context.max));
const focusInMonth = (context, previousFocusedDay) => shown(context, context.preferred) ?? (previousFocusedDay === null ? null : clampedShown(context, withDayInMonth(context.monthStart, DateTime.getPartUtc(previousFocusedDay, "day")))) ?? shown(context, context.today) ?? clampedShown(context, context.monthStart);
const rendered = (context, weeks, date) => {
  const first = weeks[0]?.[0];
  const last = weeks.at(-1)?.at(-1);
  return date !== null && first !== undefined && last !== undefined && !isOutOfRange(date, first, last) && !isOutOfRange(date, context.min, context.max) ? date : null;
};
// `focusInMonth`, or when no day of the shown month is in range, the rendered
// day nearest to it.
const focusInGrid = (context, weeks, previousFocusedDay) => focusInMonth(context, previousFocusedDay) ?? rendered(context, weeks, clampDate(context.monthStart, context.min, context.max));
export const syncMonthPhase = (model, context, weeks) => {
  if (sameMonth(model.shownMonth, context.monthStart)) {
    return {
      focusedDay: model.focusedDay,
      focused: model.focused,
      pendingFocus: model.pendingFocus,
      shouldFocus: false
    };
  }
  if (model.pendingFocus !== null && sameMonth(model.pendingFocus, context.monthStart)) {
    const target = clampedShown(context, model.pendingFocus) ?? focusInGrid(context, weeks, model.focusedDay);
    return {
      focusedDay: target,
      focused: model.focused && target !== null,
      pendingFocus: null,
      shouldFocus: target !== null
    };
  }
  const focusedDay = model.focusedDay === null ? null : focusInGrid(context, weeks, model.focusedDay);
  // The focused day left the DOM with its month, so focus follows the tab stop.
  const refocus = model.focused && focusedDay !== null;
  return {
    focusedDay,
    focused: refocus,
    pendingFocus: null,
    shouldFocus: refocus
  };
};
export const tabStopOf = (focusedDay, context, weeks) => rendered(context, weeks, focusedDay) ?? focusInGrid(context, weeks, focusedDay);
//# sourceMappingURL=calendar.js.map