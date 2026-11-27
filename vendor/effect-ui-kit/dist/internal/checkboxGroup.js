import * as UiSchema from "@effect/ui/UiSchema";
import * as Schema from "effect/Schema";
export const CheckboxGroupItem = /*#__PURE__*/Schema.Struct({
  value: Schema.String,
  disabled: Schema.Boolean,
  id: Schema.String
});
export const CheckboxGroupMessage = /*#__PURE__*/UiSchema.TaggedEnum({
  ToggledItem: {
    value: Schema.String
  },
  ToggledParent: {},
  ChangedItems: {
    items: /*#__PURE__*/Schema.Array(CheckboxGroupItem)
  }
});
//# sourceMappingURL=checkboxGroup.js.map