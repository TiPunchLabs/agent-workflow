// Collapsible sections of the left column (mission 2026-12-19-amw-sidebar-collapse): state,
// sizes, resize guard, R2 summaries against the s3 fixture, collapsed renders, layout mins.
import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {readFileSync} from "node:fs";

register("./stubs/host-loader.mjs", import.meta.url);
const stubs = await import("./stubs/host-stubs.mjs");
const amw = await import("../herdr-app/shared/amw.js");
const {COLLAPSED_KEY, collapsedOf, toggleCollapsed, collapsedPx, missionsSize, teamSize, sizeMatches, resizeFor,
  missionsSummary, teamSummary, sectionHead, missionList, attentionView, TYPE, PANEL_TITLE} = amw;
const {default: Missions} = await import("../herdr-app/mods/tp-missions/main.js");
const {default: Team} = await import("../herdr-app/mods/tp-team/main.js");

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
  assert.equal(missionsSize({}, null, null), null, "no list height yet: nothing to do");
  assert.deepEqual(missionsSize({missions: true}, null, fit(300)), {px: 38});
  assert.deepEqual(missionsSize({missions: true}, TYPE.papier, null), {px: collapsedPx(TYPE.papier)});
  assert.deepEqual(missionsSize({agents: true}, null, fit(300)), {weight: 1}, "no cap leaving a gap");
  assert.deepEqual(missionsSize({missions: true, agents: true}, null, fit(300)), {px: 38});
  assert.deepEqual(teamSize({}, null), {weight: 1});
  assert.deepEqual(teamSize({agents: true}, TYPE.papier), {px: collapsedPx(TYPE.papier)});
});

test("resize guard: only when the block is shown and differs, never the same resize twice", () => {
  const tree = {id: "root", children: [{id: "sidebar", children: [{id: "missions", size: {px: 300}}, {id: "agents"}]}]};
  assert.equal(resizeFor(tree, "missions", {px: 302}, null), null, "within 4 px");
  assert.deepEqual(resizeFor(tree, "missions", {px: 38}, null), {id: "missions", px: 38});
  assert.equal(resizeFor(tree, "missions", {px: 38}, JSON.stringify({id: "missions", px: 38})), null, "no loop");
  assert.equal(resizeFor(tree, "agents", {weight: 1}, null), null, "no size = weight 1");
  assert.deepEqual(resizeFor(tree, "agents", {px: 38}, null), {id: "agents", px: 38});
  assert.deepEqual(resizeFor(tree, "missions", {weight: 1}, null), {id: "missions", weight: 1});
  assert.equal(resizeFor(tree, "missing", {px: 38}, null), null, "tipunch-mission has no 04");
  assert.equal(resizeFor(tree, "missions", null, null), null);
  assert.equal(sizeMatches({size: {weight: 2}}, {weight: 1}), false);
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
