// Role binding of the TiPunch mods (herdr-app/shared/amw.js). Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {roster, cardTitle, dataRoot, activeMission, journalTail, loadMission, loadGuard, staleState, attentionView, attentionLine} from "../herdr-app/shared/amw.js";

const t = (address, labels, state = "live") => ({address, state, labels: {"herdr.space": "sp", ...labels}});
const a = (address, status = "idle") => ({address, space: "sp", status, tab: "tb" + address, tab_name: "1", pane_name: null, title: "SCOUT-MAIL-01 old title", app: "claude-code", program: {name: "Claude Code"}});

test("labelled pilot is the pilot, idle included; title never used", () => {
  const r = roster([t("t2", {"amw.role": "pilot", "amw.root": "/aw", "amw.mission": "aw/m"}), t("t3", {"amw.role": "worker", "amw.name": "exec-x"})],
    [a("t2", "idle"), a("t3", "working")], "sp");
  assert.equal(r.pilot.address, "t2");
  assert.equal(r.problem, null);
  assert.deepEqual(r.members.map(m => [m.address, m.role]), [["t2", "pilot"], ["t3", "worker"]]);
  assert.equal(cardTitle(r.members[0]), "Poste de pilotage");
  assert.equal(cardTitle(r.members[1]), "exec-x");
  assert.equal(r.root, "/aw");
  assert.equal(r.mission, "aw/m");
});

test("a lone unlabelled Claude is not promoted to pilot", () => {
  const r = roster([t("t2", {})], [a("t2")], "sp");
  assert.equal(r.pilot, null);
  assert.equal(r.problem, "none");
  assert.equal(r.members[0].role, "unassigned");
  assert.equal(cardTitle(r.members[0]), "1");
});

test("stale pilot label: no pilot, hint, but data root kept", () => {
  const r = roster([t("t5", {"amw.role": "pilot", "amw.root": "/aw"}, "finished"), t("t3", {"amw.role": "worker"})], [a("t3")], "sp");
  assert.equal(r.pilot, null);
  assert.equal(r.problem, "stale");
  assert.deepEqual(r.stale, ["t5"]);
  assert.ok(!r.members.some(m => m.role === "pilot"));
  assert.equal(r.root, "/aw");
});

test("two live pilot labels: nobody shown as pilot", () => {
  const r = roster([t("t2", {"amw.role": "pilot"}), t("t5", {"amw.role": "pilot"})], [a("t2"), a("t5")], "sp");
  assert.equal(r.pilot, null);
  assert.equal(r.problem, "multiple");
  assert.ok(r.members.every(m => m.role === "unassigned"));
});

test("other spaces and pilot whose agent stopped", () => {
  const r = roster([t("t2", {"amw.role": "pilot"}), {address: "t9", state: "live", labels: {"herdr.space": "other", "amw.role": "worker"}}], [], "sp");
  assert.equal(r.pilot.address, "t2");
  assert.deepEqual(r.members.map(m => [m.address, m.status]), [["t2", "offline"]]);
});

test("data root, mission lookup and journal tail", () => {
  assert.equal(dataRoot({root: ""}, {folder: "/home/x/", machine: null}), "/home/x");
  const data = {missions: {"aw/m": {title: "T"}}};
  assert.equal(activeMission(data, "aw/m").title, "T");
  assert.equal(activeMission(data, ""), null);
  assert.equal(activeMission({title: "legacy"}, "").title, "legacy");
  assert.equal(journalTail("a\nb\nc\n", 2), "…\nb\nc");
});

const published = {
  missions: {"app/m1": {project: "app"}, "site/m2": {project: "site"}, "site/m3": {project: "site"}},
  attention_labels: {dialog: "Dialogue bloqué"},
  attention: [
    {kind: "message", label: "Message du pilote", mission: "", project: "", text: "Pause", at: "2026-11-28T15:04+01:00"},
    {kind: "decision", label: "Décision", mission: "app/m1", project: "app", id: "D1", text: "Merge?", recommendation: "Yes"},
    {kind: "decision", label: "Décision", mission: "site/m2", project: "site", id: "P1", text: "Publish?"},
    {kind: "blocked", label: "Mission bloquée", mission: "site/m2", project: "site", text: "trust dialog"},
    {kind: "owner", label: "À toi", mission: "site/m3", project: "site", text: "check preview"},
  ],
};

test("attention: every item across missions, focused mission first, summary counts projects", () => {
  const v = attentionView(published, "site/m2", []);
  assert.deepEqual(v.items.map(i => [i.kind, i.mission]), [
    ["decision", "site/m2"], ["blocked", "site/m2"], ["message", ""], ["decision", "app/m1"], ["owner", "site/m3"],
  ]);
  assert.equal(v.summary, "5 éléments en attente · 2 projets — 2 décisions, 1 message, 2 missions");
  assert.equal(attentionLine(v.items[3]), "app · m1 · D1 — Merge? (reco : Yes)");
  assert.equal(attentionLine(v.items[2]), "Pause");
});

test("attention: live blocked agents become dialog items attached to their mission", () => {
  const members = [
    {address: "t7", status: "blocked", role: "reviewer", name: "review", mission: "app/m1"},
    {address: "t3", status: "working", role: "worker", name: "exec", mission: "app/m1"},
  ];
  const v = attentionView(published, "app/m1", members);
  assert.deepEqual(v.items.slice(0, 2).map(i => [i.kind, i.address || ""]), [["dialog", "t7"], ["decision", ""]]);
  assert.equal(v.items[0].label, "Dialogue bloqué");
  assert.equal(v.items[0].project, "app");
  assert.match(v.summary, /^6 éléments en attente · 2 projets — 2 décisions, 1 dialogue, 1 message, 2 missions$/);
  assert.equal(v.items.length, published.attention.length + 1);
});

test("attention: empty and missing data", () => {
  assert.deepEqual(attentionView(null, "", []), {items: [], summary: "Rien en attente"});
  assert.equal(attentionView({missions: {}}, "", [{address: "t1", status: "blocked", name: "x"}]).summary,
    "1 élément en attente · 0 projet — 1 dialogue");
});

test("load guard: a never-resolving load does not freeze the panel", async () => {
  let clock = 0;
  const guard = loadGuard(() => clock, 10000);
  let resolved = 0;
  const never = new Promise(() => {});
  const first = guard.start();
  assert.ok(first && !first.stale);
  loadMission(() => never, "/aw", "m", false).then(() => resolved++);
  clock = 3000;
  assert.equal(guard.start(), null, "a load in flight within the limit blocks a second one");
  clock = 10001;
  const second = guard.start();
  assert.ok(second && second.stale, "past the limit a new load starts and is flagged stale");
  assert.match(staleState("k").error, /sans réponse/);
  assert.equal(guard.finish(first), false, "the late answer of the frozen load is dropped");
  assert.equal(guard.finish(second), true);
  assert.ok(guard.start(), "after a finished load the next one starts");
  await new Promise(r => setImmediate(r));
  assert.equal(resolved, 0);
});

test("loadMission exposes the whole data for the cross-mission view", async () => {
  const s = await loadMission(async () => JSON.stringify(published), "/aw", "app/m1", false);
  assert.equal(s.mission.project, "app");
  assert.equal(s.data.attention.length, 5);
  assert.equal(s.error, "");
});
