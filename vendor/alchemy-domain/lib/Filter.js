import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
const OPERATORS = new Set([
    "equals",
    "not",
    "in",
    "notIn",
    "lt",
    "lte",
    "gt",
    "gte",
    "contains",
    "startsWith",
    "endsWith",
    "some",
    "every",
    "none",
    "has",
    "isEmpty",
    "length",
]);
const normalize = (value) => DateTime.isDateTime(value) ? DateTime.toEpochMillis(value) : value;
const normalizeAgainst = (field, operand) => {
    if (DateTime.isDateTime(field) && typeof operand === "string") {
        return Date.parse(operand);
    }
    return normalize(operand);
};
const deepEqual = (a, b) => {
    const x = normalize(a);
    const y = normalize(b);
    if (x === y)
        return true;
    if (typeof x !== "object" || typeof y !== "object" || x === null || y === null)
        return false;
    if (Array.isArray(x) !== Array.isArray(y))
        return false;
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    if (kx.length !== ky.length)
        return false;
    return kx.every((k) => deepEqual(x[k], y[k]));
};
const isOperatorObject = (value) => typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !DateTime.isDateTime(value) &&
    Object.keys(value).length > 0 &&
    Object.keys(value).every((k) => OPERATORS.has(k));
const isObject = (value) => typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !DateTime.isDateTime(value);
/** An operand on the wire: a `DateTime` travels as its ISO string, which {@link matches} compares with a date field. */
const Operand = Schema.Union([Schema.String, Schema.DateTimeUtc, Schema.Unknown]);
/** One field's filter on the wire: a value to equal, operators, or a nested filter. */
const FieldJson = Schema.Union([
    Operand.check(Schema.makeFilter((value) => !isObject(value))),
    Schema.suspend(() => OperatorsJson),
    Schema.suspend(() => FilterJson.check(Schema.makeFilter((value) => !isOperatorObject(value)))),
]);
const OperatorsJson = Schema.Struct({
    equals: Schema.optionalKey(Operand),
    not: Schema.optionalKey(Operand),
    in: Operand.pipe(Schema.Array, Schema.optionalKey),
    notIn: Operand.pipe(Schema.Array, Schema.optionalKey),
    lt: Schema.optionalKey(Operand),
    lte: Schema.optionalKey(Operand),
    gt: Schema.optionalKey(Operand),
    gte: Schema.optionalKey(Operand),
    contains: Schema.optionalKey(Schema.String),
    startsWith: Schema.optionalKey(Schema.String),
    endsWith: Schema.optionalKey(Schema.String),
    some: Schema.optionalKey(FieldJson),
    every: Schema.optionalKey(FieldJson),
    none: Schema.optionalKey(FieldJson),
    has: Schema.optionalKey(Operand),
    isEmpty: Schema.optionalKey(Schema.Boolean),
    length: Schema.optionalKey(FieldJson),
}).check(Schema.makeFilter(isOperatorObject));
/**
 * A {@link Filter} as it crosses the wire. A read decodes `where` with it, so
 * a malformed filter is refused before {@link matches} evaluates it.
 */
export const FilterJson = Schema.StructWithRest(Schema.Struct({
    AND: Schema.suspend(() => FilterJson).pipe(Schema.Array, Schema.optionalKey),
    OR: Schema.suspend(() => FilterJson).pipe(Schema.Array, Schema.optionalKey),
    NOT: Schema.optionalKey(Schema.suspend(() => FilterJson)),
}), [Schema.Record(Schema.String, FieldJson)]);
const compare = (field, operand) => {
    const a = normalize(field);
    const b = normalizeAgainst(field, operand);
    return a < b ? -1 : a > b ? 1 : 0;
};
const matchesField = (value, filter) => {
    if (filter === null)
        return value === null || value === undefined;
    if (!isOperatorObject(filter)) {
        if (typeof filter === "object" &&
            !Array.isArray(filter) &&
            !DateTime.isDateTime(filter) &&
            typeof value === "object" &&
            value !== null &&
            !Array.isArray(value) &&
            !DateTime.isDateTime(value)) {
            return matches(filter, value);
        }
        return deepEqual(value, normalizeAgainst(value, filter));
    }
    const ops = filter;
    const present = value !== null && value !== undefined;
    for (const [op, operand] of Object.entries(ops)) {
        switch (op) {
            case "equals":
                if (!deepEqual(value, normalizeAgainst(value, operand)))
                    return false;
                break;
            case "not":
                if (operand === null ? !present : deepEqual(value, normalizeAgainst(value, operand))) {
                    return false;
                }
                break;
            case "in":
                if (!operand.some((o) => deepEqual(value, normalizeAgainst(value, o)))) {
                    return false;
                }
                break;
            case "notIn":
                if (operand.some((o) => deepEqual(value, normalizeAgainst(value, o)))) {
                    return false;
                }
                break;
            case "lt":
                if (!present || compare(value, operand) >= 0)
                    return false;
                break;
            case "lte":
                if (!present || compare(value, operand) > 0)
                    return false;
                break;
            case "gt":
                if (!present || compare(value, operand) <= 0)
                    return false;
                break;
            case "gte":
                if (!present || compare(value, operand) < 0)
                    return false;
                break;
            case "contains":
                if (typeof value !== "string" || !value.includes(operand))
                    return false;
                break;
            case "startsWith":
                if (typeof value !== "string" || !value.startsWith(operand))
                    return false;
                break;
            case "endsWith":
                if (typeof value !== "string" || !value.endsWith(operand))
                    return false;
                break;
            case "some":
                if (!Array.isArray(value) || !value.some((e) => matchesField(e, operand)))
                    return false;
                break;
            case "every":
                if (!Array.isArray(value) || !value.every((e) => matchesField(e, operand)))
                    return false;
                break;
            case "none":
                if (!Array.isArray(value) || value.some((e) => matchesField(e, operand)))
                    return false;
                break;
            case "has":
                if (!Array.isArray(value) || !value.some((e) => deepEqual(e, operand)))
                    return false;
                break;
            case "isEmpty":
                if (!Array.isArray(value) || (value.length === 0) !== operand)
                    return false;
                break;
            case "length":
                if (!Array.isArray(value) || !matchesField(value.length, operand))
                    return false;
                break;
        }
    }
    return true;
};
/**
 * Evaluate a {@link Filter} against a value.
 */
export const matches = (filter, value) => {
    if (filter === undefined)
        return true;
    for (const [key, operand] of Object.entries(filter)) {
        if (operand === undefined)
            continue;
        if (key === "AND") {
            if (!operand.every((f) => matches(f, value)))
                return false;
        }
        else if (key === "OR") {
            if (!operand.some((f) => matches(f, value)))
                return false;
        }
        else if (key === "NOT") {
            if (matches(operand, value))
                return false;
        }
        else if (!matchesField(value?.[key], operand)) {
            return false;
        }
    }
    return true;
};
/**
 * Sort values by an {@link OrderBy} specification.
 */
export const sort = (values, orderBy) => {
    if (!orderBy)
        return [...values];
    const keys = Object.entries(orderBy);
    return [...values].sort((a, b) => {
        for (const [key, direction] of keys) {
            const c = compare(a[key], b[key]);
            if (c !== 0)
                return direction === "desc" ? -c : c;
        }
        return 0;
    });
};
//# sourceMappingURL=Filter.js.map