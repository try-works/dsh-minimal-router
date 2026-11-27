// Finds a module's components so the Vite plugin can accept just those exports.
// A guess either way is safe: a listed non-component and an unlisted component
// both end in a reload.
const named = (node, name) => node?.type === "Identifier" && node.name === name;
const calls = (node, names) => node?.type === "CallExpression" && node.callee.type === "MemberExpression" && names.some(name => named(node.callee.property, name));
const isDefinition = node => calls(node, ["component", "define"]);
const isComponent = (node, consts) => {
  if (calls(node, ["provide"])) return true;
  if (!calls(node, ["make", "pipe"])) return false;
  const target = node.callee.object;
  if (named(node.callee.property, "pipe")) {
    return node.arguments.some(arg => calls(arg, ["provide"]));
  }
  return isDefinition(target) || target.type === "Identifier" && isDefinition(consts.get(target.name));
};
/** @internal The export and local name of each exported component. */
export const find = program => {
  const consts = new Map();
  const exportedLocals = new Map();
  for (const statement of program.body) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
    if (declaration?.type === "VariableDeclaration") {
      for (const declarator of declaration.declarations) {
        if (declarator.id.type !== "Identifier" || !declarator.init) continue;
        consts.set(declarator.id.name, declarator.init);
        if (declaration !== statement) {
          exportedLocals.set(declarator.id.name, declarator.id.name);
        }
      }
    }
    if (statement.type === "ExportNamedDeclaration" && !statement.source) {
      for (const specifier of statement.specifiers) {
        const exported = specifier.exported;
        exportedLocals.set(exported.type === "Identifier" ? exported.name : exported.value, specifier.local.name);
      }
    }
  }
  const exported = [];
  for (const [name, local] of exportedLocals) {
    if (isComponent(consts.get(local), consts)) exported.push([name, local]);
  }
  return exported;
};
/** @internal */
export const footer = exported => {
  const names = JSON.stringify(exported.map(([name]) => name));
  return ["", "if (import.meta.hot) {", "  const __effectUiFirst = import.meta.hot.data[\"@effect/ui\"] ??= {};", ...exported.map(([name, local]) => `  __effectUiFirst[${JSON.stringify(name)}] ??= ${local};`), `  import.meta.hot.acceptExports(${names}, (next) => {`, "    if (next === undefined) return;", "    const swap = globalThis[Symbol.for(\"@effect/ui/hot/swap\")];", `    if (swap?.(__effectUiFirst, next, ${names}) === true) return;`, "    globalThis[Symbol.for(\"@effect/ui/hot\")]?.();", "    location.reload();", "  });", "}", ""].join("\n");
};
//# sourceMappingURL=hotExports.js.map