import * as Aggregate from "./Aggregate.js";
/** Is this key an aggregate (and not a Schema)? @internal */
export const isAggregate = (key) => key.kind === "Aggregate";
/** Address the instance `id` of a key. @internal */
export const refOf = (key, id) => isAggregate(key) ? Aggregate.makeRef(key, id) : id;
/** The Schema of a key's ids: an aggregate's id schema, or the Schema key itself. @internal */
export const idSchemaOf = (key) => isAggregate(key) ? key.definition.id : key;
/** How a problem names a key: the aggregate's name, or "a key schema". @internal */
export const describe = (key) => isAggregate(key) ? key.aggregateName : "a key schema";
//# sourceMappingURL=Key.js.map