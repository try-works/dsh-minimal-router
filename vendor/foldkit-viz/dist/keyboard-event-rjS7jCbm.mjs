//#region src/effect-ui/keyboard-event.ts
const chartKey = ({ key, ctrl, alt, meta, composing, editable }) => ctrl || alt || meta || composing || editable ? void 0 : key;
//#endregion
export { chartKey as t };
