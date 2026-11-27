import * as UiSchema from "@effect/ui/UiSchema";
import * as Schema from "effect/Schema";
export declare const CheckboxGroupItem: Schema.Struct<{
    readonly value: Schema.String;
    readonly disabled: Schema.Boolean;
    readonly id: Schema.String;
}>;
export type CheckboxGroupItem = typeof CheckboxGroupItem.Type;
export declare const CheckboxGroupMessage: UiSchema.TaggedEnum<{
    readonly ChangedItems: Schema.TaggedStruct<"ChangedItems", {
        readonly items: Schema.$Array<Schema.Struct<{
            readonly value: Schema.String;
            readonly disabled: Schema.Boolean;
            readonly id: Schema.String;
        }>>;
    }>;
    readonly ToggledItem: Schema.TaggedStruct<"ToggledItem", {
        readonly value: Schema.String;
    }>;
    readonly ToggledParent: Schema.TaggedStruct<"ToggledParent", {}>;
}>;
//# sourceMappingURL=checkboxGroup.d.ts.map