// Resolve hook for node --test: maps the Herdr App host modules to recording stubs and a mod's
// "./amw.js" to herdr-app/shared/amw.js, so a mod's render logic can run outside the app.
const STUB = new URL("./host-stubs.mjs", import.meta.url).href;
const AMW = new URL("../../herdr-app/shared/amw.js", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (["gpui-kit", "gpui-base", "herdr"].includes(specifier)) return {url: STUB, shortCircuit: true};
  if (specifier === "./amw.js" && context.parentURL?.includes("/herdr-app/mods/")) return {url: AMW, shortCircuit: true};
  return next(specifier, context);
}
