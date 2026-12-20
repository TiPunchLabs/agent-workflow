// Recording stand-ins for gpui-kit, gpui-base and herdr: every element keeps its text children,
// and any styling call is accepted and ignored. Only what the tested renderers touch is real.
export const state = {props: {native: true}, shared: {}};

function el() {
  const node = {kids: []};
  const proxy = new Proxy(node, {
    get: (o, k) => k === "kids" ? o.kids : k === "then" ? undefined
      : k === "child" ? c => (o.kids.push(c), proxy) : k === "children" ? cs => (o.kids.push(...cs), proxy)
      : k === "text_color" ? c => (o.color = c, proxy) : k === "color" ? o.color : () => proxy,
  });
  return proxy;
}
/** The element whose own text children include `text` (depth first), or null. */
export function findText(n, text) {
  if (!n || typeof n === "string") return null;
  if ((n.kids ?? []).includes(text)) return n;
  for (const k of n.kids ?? []) { const f = findText(k, text); if (f) return f; }
  return null;
}
/** Text lines of an element tree, depth first. */
export function texts(n) {
  if (typeof n === "string") return [n];
  return (n?.kids ?? []).flatMap(texts);
}
export class View {}
export const div = el, v_flex = el, h_flex = el;
export const theme = () => new Proxy({}, {get: (_o, k) => String(k)});
export const props = () => state.props;
export const shared = k => state.shared[k];
export const agents = () => [], spaces = () => [], terminals = () => [];
export const readTextFile = async () => "", nextCommand = () => new Promise(() => {});
export const checking = () => true;
// Papier (tp-brand render): the active theme name and appearance, recordable per test.
state.settings = {theme: "papier-dark", dark: true};
export const settings = () => state.settings;
export const image = el, svg = el;
// state.layout: the shown layout tree (sidebar resize tests); default an empty root.
export const layout = () => state.layout || {id: "root", children: []}, layoutOptions = () => ({});
// state.runs: when an array, every run(name, args) is recorded (sidebar resize tests).
export const run = (name, args) => (state.runs?.push([name, args]), null), notify = () => null, setShared = () => null;
// tp-team and tp-context renders (2026-12-19-amw-sidebar-collapse).
export const setAgentOrder = () => null, panes = () => [], focused = () => null, home = () => "";
// L3: what the dialog mods (tp-attention, tp-stats) import, so their render runs under the stubs.
export const PathBuilder = new Proxy({}, {get: () => () => PathBuilder});
export const Background = new Proxy({}, {get: () => () => Background});
export const closeOverlay = () => null, appHome = () => "", exec = async () => ({code: 0});
