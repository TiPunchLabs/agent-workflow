// Collapsible sections of the left column (mission 2026-12-19-amw-sidebar-collapse): state,
// sizes, resize guard, R2 summaries against the s3 fixture, collapsed renders, layout mins.
import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {readFileSync} from "node:fs";

register("./stubs/host-loader.mjs", import.meta.url);
const stubs = await import("./stubs/host-stubs.mjs");
const amw = await import("../herdr-app/shared/amw.js");
const {COLLAPSED_KEY, collapsedOf, toggleCollapsed, collapsedPx, missionsSize, teamSize, sizeMatches, resizeStep,
  missionsSummary, teamSummary, sectionHead, missionList, attentionView, TYPE, PANEL_TITLE, contextSize, CONTEXT_PX} = amw;
const {default: Missions} = await import("../herdr-app/mods/tp-missions/main.js");
const {default: Team} = await import("../herdr-app/mods/tp-team/main.js");
const {default: Context} = await import("../herdr-app/mods/tp-context/main.js");

const json = rel => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const FIT = {min: 120, max: 420};

test("state: one flag per section, malformed values read as expanded, a toggle keeps the other section", () => {
  assert.equal(COLLAPSED_KEY, "amw.collapsed");
  for (const v of [undefined, null, "x", 1, [], {missions: "yes"}]) assert.equal(collapsedOf(v, "missions"), false);
  assert.equal(collapsedOf({missions: true}, "missions"), true);
  assert.equal(collapsedOf({missions: true}, "agents"), false);
  const a = toggleCollapsed(undefined, "missions");
  assert.deepEqual(a, {missions: true});
  const b = toggleCollapsed(a, "agents");
  assert.deepEqual(b, {missions: true, agents: true}, "R3: independent, several at once");
  assert.deepEqual(toggleCollapsed(b, "missions"), {missions: false, agents: true});
  assert.deepEqual(toggleCollapsed([], "agents"), {agents: true});
});

test("collapsed height: the heading line plus 10 px above and below, within the layout min", () => {
  assert.equal(collapsedPx(null), 38);
  assert.equal(collapsedPx(TYPE.papier), 20 + PANEL_TITLE.line);
  const layout = json("../herdr-app/layouts/tipunch-native.json");
  const sidebar = layout.children[1].children[0].children;
  for (const id of ["missions", "agents"]) {
    const node = sidebar.find(n => n.id === id);
    assert.ok(node.min <= collapsedPx(null) && node.min <= collapsedPx(TYPE.papier), `${id} min ${node.min}`);
  }
});

test("sizes (H3): 04 fits its list while both are expanded, takes the rest while 01 is collapsed", () => {
  const fit = px => ({px, ...FIT});
  assert.deepEqual(missionsSize({}, null, fit(300)), {px: 300});
  assert.deepEqual(missionsSize({}, null, fit(40)), {px: 120});
  assert.deepEqual(missionsSize({}, null, fit(900)), {px: 420});
  assert.equal(missionsSize({}, null, null), null, "no fit bounds: nothing to do");
  assert.deepEqual(missionsSize({}, TYPE.papier, fit(null)), {px: 120}, "review 1 F2: unmeasured list gets FIT_MIN");
  assert.deepEqual(missionsSize({missions: true}, null, fit(300)), {px: 38});
  assert.deepEqual(missionsSize({missions: true}, TYPE.papier, null), {px: collapsedPx(TYPE.papier)});
  assert.deepEqual(missionsSize({agents: true}, null, fit(300)), {weight: 1}, "no cap leaving a gap");
  assert.deepEqual(missionsSize({missions: true, agents: true}, null, fit(300)), {px: 38});
  assert.deepEqual(teamSize({}, null), {weight: 1});
  assert.deepEqual(teamSize({agents: true}, TYPE.papier), {px: collapsedPx(TYPE.papier)});
});

const sidebar = (missions, agents) => ({id: "root", children: [{id: "sidebar", children: [
  {id: "missions", ...(missions && {size: missions})}, {id: "agents", ...(agents && {size: agents})}]}]});

test("resize step: only when the block is shown and differs; an outstanding request is not repeated", () => {
  const tree = sidebar({px: 300});
  assert.deepEqual(resizeStep(tree, "missions", {px: 302}, null), {args: null, guard: null}, "within 4 px");
  const s1 = resizeStep(tree, "missions", {px: 38}, null, "tipunch-native");
  assert.deepEqual(s1.args, {id: "missions", px: 38});
  assert.deepEqual(resizeStep(tree, "missions", {px: 38}, s1.guard, "tipunch-native"), {args: null, guard: s1.guard},
    "not taken yet (or rejected): no repeat, no loop");
  assert.equal(resizeStep(tree, "agents", {weight: 1}, null).args, null, "no size = weight 1");
  assert.deepEqual(resizeStep(tree, "missions", {weight: 1}, null).args, {id: "missions", weight: 1});
  assert.deepEqual(resizeStep(tree, "missing", {px: 38}, "g"), {args: null, guard: "g"}, "tipunch-mission has no 04");
  assert.equal(resizeStep(tree, "missions", null, null).args, null);
  assert.equal(sizeMatches({size: {weight: 2}}, {weight: 1}), false);
});

test("review 1 F1: success observed, then reset / drag / layout switch is reconciled again", () => {
  const want = {px: 46};
  let s = resizeStep(sidebar(null, null), "agents", want, null, "tipunch-native");
  assert.deepEqual(s.args, {id: "agents", px: 46}, "collapse asks");
  s = resizeStep(sidebar(null, {px: 46}), "agents", want, s.guard, "tipunch-native");
  assert.deepEqual(s, {args: null, guard: null}, "success observed clears the guard");
  for (const [after, scope] of [[null, "tipunch-native"], [{px: 180}, "tipunch-native"], [null, "tipunch-mission"]]) {
    const r = resizeStep(sidebar(null, after), "agents", want, s.guard, scope);
    assert.deepEqual(r.args, {id: "agents", px: 46}, `reset/drag/switch ${JSON.stringify(after)} ${scope}`);
  }
  // A switch while a request is outstanding also asks again (the key holds the layout).
  const pending = resizeStep(sidebar(null, null), "agents", want, null, "tipunch-native").guard;
  assert.deepEqual(resizeStep(sidebar(null, null), "agents", want, pending, "tipunch-mission").args, {id: "agents", px: 46});
});

test("R2 summaries match the s3 fixture: missions with a waiting item, not waiting items", () => {
  const data = json("./fixtures/amw-herdr-s3.json");
  const items = attentionView(data, "", []).items;
  const s = missionsSummary(missionList(data, "", items));
  // 4 open missions; 3 of them have waiting items (5 items with a mission in all).
  assert.equal(Object.keys(data.missions).length, 4);
  assert.equal(items.filter(i => i.mission).length, 5);
  assert.deepEqual(s, {text: "4 · 3 en attente", waiting: 3});
  assert.deepEqual(missionsSummary({groups: [{missions: [{waiting: false}]}]}), {text: "1", waiting: 0});
  assert.deepEqual(missionsSummary(null), {text: "0", waiting: 0});
  const members = [{status: "idle"}, {status: "blocked"}, {status: "offline"}, {status: "offline"}, {status: "working"}];
  assert.deepEqual(teamSummary(members), {text: "5 · 1 en attente · 2 hors ligne", waiting: 1});
  assert.deepEqual(teamSummary([{status: "idle"}]), {text: "1", waiting: 0});
});

/** A recording element: text children and the calls made on it. */
function rec() {
  const node = {kids: [], calls: []};
  const p = new Proxy(node, {get: (o, k) => k === "kids" ? o.kids : k === "calls" ? o.calls
    : k === "child" ? c => (o.kids.push(c), p) : (...a) => (o.calls.push([k, ...a]), p)});
  return p;
}
const ui = {div: rec, h_flex: rec};
const t = new Proxy({}, {get: (_o, k) => String(k)});
const textsOf = n => typeof n === "string" ? [n] : (n?.kids ?? []).flatMap(textsOf);
const target = row => row.kids[0];

test("sectionHead: chevron, title, summary only when collapsed, one click target with the full summary", () => {
  let clicked = 0;
  const open = sectionHead(ui, t, null, {id: "missions", collapsed: false, summary: {text: "4 · 3 en attente", attention: true}, onToggle: () => clicked++});
  assert.deepEqual(textsOf(open), ["▾", "04 — MISSIONS"]);
  const shut = sectionHead(ui, t, TYPE.papier, {id: "agents", collapsed: true, summary: {text: "3 · 2 hors ligne", attention: false}, onToggle: () => clicked++});
  assert.deepEqual(textsOf(shut), ["▸", "01 — ÉQUIPE", "3 · 2 hors ligne"]);
  const calls = target(shut).calls;
  assert.ok(calls.some(c => c[0] === "role" && c[1] === "button"));
  assert.ok(calls.some(c => c[0] === "accessibility_label" && c[1] === "Déplier 01 — ÉQUIPE : 3 · 2 hors ligne"));
  assert.ok(calls.some(c => c[0] === "tooltip" && c[1] === "Déplier 01 — ÉQUIPE : 3 · 2 hors ligne"));
  calls.find(c => c[0] === "on_click")[1]();
  assert.equal(clicked, 1);
  const none = sectionHead(ui, t, null, {id: "missions", collapsed: true, summary: null, onToggle() {}});
  assert.deepEqual(textsOf(none), ["▸", "04 — MISSIONS"], "no data yet: no « 0 »");
});

test("review 1 F2: restart collapsed, then expand with no space, no data or a read error: 04 gets FIT_MIN, then fits", () => {
  stubs.state.settings = {theme: "papier-dark", dark: true};
  stubs.state.runs = [];
  // Runs the render's deferred fit (a no-argument task) at once; data loads and polls stay idle.
  const cx = {spawn: fn => fn.length === 0 ? fn() : null, notify() {}};
  // Restarted collapsed: the saved size is the heading, no list was ever measured.
  stubs.state.layout = sidebar({px: 46});
  stubs.state.shared[COLLAPSED_KEY] = {missions: true};
  const m = new Missions(); m.init({}, cx);
  m.render(cx);
  assert.deepEqual(stubs.state.runs, [], "already at the heading size");
  stubs.state.shared[COLLAPSED_KEY] = {missions: false};
  // No space (stubs: spaces() = []): the expanded branch shows a message, no list.
  assert.deepEqual(stubs.texts(m.render(cx)), ["▾", "04 — MISSIONS", "Sélectionner un espace."]);
  assert.deepEqual(stubs.state.runs, [["layout.resize", {id: "missions", px: 120}]]);
  // Taken: nothing more; the list later reports its height and fitting resumes.
  stubs.state.layout = sidebar({px: 120});
  m.render(cx);
  assert.equal(stubs.state.runs.length, 1);
  m.fit(250);
  assert.deepEqual(stubs.state.runs[1], ["layout.resize", {id: "missions", px: 250 + 44 + 10}]);
  // The list goes (no data / read error branch): back to FIT_MIN, not the stale list height.
  stubs.state.layout = sidebar({px: 304});
  m.render(cx);
  assert.deepEqual(stubs.state.runs[2], ["layout.resize", {id: "missions", px: 120}]);
  m.close();
  delete stubs.state.runs; delete stubs.state.layout; delete stubs.state.shared[COLLAPSED_KEY];
});

test("collapsed renders: 04 and 01 show their heading only, expanded ones keep their content", () => {
  stubs.state.settings = {theme: "tipunch-ink", dark: true};
  const cx = {spawn() {}, notify() {}};
  stubs.state.shared[COLLAPSED_KEY] = {missions: true, agents: true};
  const m = new Missions(); m.init({}, cx);
  assert.deepEqual(stubs.texts(m.render(cx)), ["▸", "04 — MISSIONS"]);
  assert.deepEqual(stubs.texts(new Team().render(cx)), ["▸", "01 — ÉQUIPE"]);
  stubs.state.shared[COLLAPSED_KEY] = {};
  assert.deepEqual(stubs.texts(m.render(cx)), ["▾", "04 — MISSIONS", "Sélectionner un espace."]);
  assert.deepEqual(stubs.texts(new Team().render(cx)), ["▾", "01 — ÉQUIPE", "Sélectionner un espace."]);
  m.close();
  delete stubs.state.shared[COLLAPSED_KEY];
  stubs.state.settings = {theme: "papier-dark", dark: true};
});

/*
 * S2 (revision 2026-12-20): 05 — Contexte (block `context-head`) collapses the same way; the
 * `context` stack below has no size and takes the freed height.
 */
test("S2 sizes: 05 keeps its layout height expanded, its heading height collapsed", () => {
  const layout = json("../herdr-app/layouts/tipunch-native.json");
  const find = n => n.id === "context-head" ? n : (n.children || []).map(find).find(Boolean);
  const head = find(layout), stack = layout.children[1].children[2].children.find(n => n.id === "context");
  assert.equal(head.size.px, CONTEXT_PX, "CONTEXT_PX is the layout's own size");
  assert.equal(stack.size, undefined, "the stack takes the rest");
  assert.deepEqual(contextSize({}, TYPE.papier), {px: 146});
  assert.deepEqual(contextSize({"context-head": true}, TYPE.papier), {px: collapsedPx(TYPE.papier)});
  assert.deepEqual(contextSize({"context-head": true}, null), {px: 38});
  assert.deepEqual(contextSize({missions: true, agents: true}, null), {px: 146}, "R3: independent of 04/01");
  assert.deepEqual(toggleCollapsed({missions: true}, "context-head"), {missions: true, "context-head": true});
});

test("S2 sectionHead: 05 keeps its heading line expanded and collapsed, regular-weight title, dim colour", () => {
  const sum = {text: "homelab · en cours · suivie", color: "dim"};
  for (const collapsed of [false, true]) {
    const row = sectionHead(ui, t, null, {id: "context-head", collapsed, summary: sum, always: true, bold: false, onToggle() {}});
    assert.deepEqual(textsOf(row), [collapsed ? "▸" : "▾", "05 — CONTEXTE", sum.text]);
    const calls = target(row).calls;
    assert.ok(calls.some(c => c[0] === "accessibility_label" && c[1] === (collapsed ? "Déplier" : "Replier") + " 05 — CONTEXTE : " + sum.text));
    const [label, summary] = target(row).kids.slice(1);
    assert.ok(!label.calls.some(c => c[0] === "font_semibold"), "historical regular weight");
    assert.ok(summary.calls.some(c => c[0] === "text_color" && c[1] === "dim"));
  }
  const bold = sectionHead(ui, t, null, {id: "missions", collapsed: false, summary: null, onToggle() {}});
  assert.ok(target(bold).kids[1].calls.some(c => c[0] === "font_semibold"), "04/01 unchanged");
});

test("S2 transitions: collapse 05, external resize reconciled, restart collapsed then expand to 146", () => {
  stubs.state.settings = {theme: "papier-dark", dark: true};
  stubs.state.runs = [];
  const cx = {spawn: fn => fn.length === 0 ? fn() : null, notify() {}};
  const tree = px => ({id: "root", children: [{id: "validation", children: [{id: "context-head", size: {px}}, {id: "context"}]}]});
  stubs.state.layout = tree(146);
  stubs.state.shared[COLLAPSED_KEY] = {"context-head": true};
  const c = new Context(); c.init({}, cx);
  assert.deepEqual(stubs.texts(c.render(cx)), ["▸", "05 — CONTEXTE"], "collapsed: heading only");
  assert.deepEqual(stubs.state.runs, [["layout.resize", {id: "context-head", px: 46}]]);
  stubs.state.layout = tree(46);
  c.render(cx);
  assert.equal(stubs.state.runs.length, 1, "taken: nothing more");
  stubs.state.layout = tree(146);
  c.render(cx);
  assert.deepEqual(stubs.state.runs[1], ["layout.resize", {id: "context-head", px: 46}], "external reset reconciled");
  // Restart: a fresh copy starts collapsed at 46 px, then the heading is clicked open.
  stubs.state.layout = tree(46);
  const fresh = new Context(); fresh.init({}, cx);
  fresh.render(cx);
  assert.equal(stubs.state.runs.length, 2);
  stubs.state.shared[COLLAPSED_KEY] = {"context-head": false};
  assert.deepEqual(stubs.texts(fresh.render(cx)).slice(0, 2), ["▾", "05 — CONTEXTE"]);
  assert.deepEqual(stubs.state.runs[2], ["layout.resize", {id: "context-head", px: 146}]);
  c.close(); fresh.close();
  delete stubs.state.runs; delete stubs.state.layout; delete stubs.state.shared[COLLAPSED_KEY];
});
