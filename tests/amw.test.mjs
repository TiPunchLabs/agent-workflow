// Role binding of the TiPunch mods (herdr-app/shared/amw.js). Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {roster, cardTitle, dataRoot, activeMission, loadMission, loadGuard, staleState, attentionView, attentionLine, liveWaiting, guardedRefresh, STALLED_ERROR, criteriaOverview, criteriaRatio} from "../herdr-app/shared/amw.js";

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

test("data root and mission lookup", () => {
  assert.equal(dataRoot({root: ""}, {folder: "/home/x/", machine: null}), "/home/x");
  const data = {missions: {"aw/m": {title: "T"}}};
  assert.equal(activeMission(data, "aw/m").title, "T");
  assert.equal(activeMission(data, ""), null);
  assert.equal(activeMission({title: "legacy"}, "").title, "legacy");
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
  assert.deepEqual(attentionView(null, "", []), {items: [], outdated: false, summary: "Rien en attente"});
  assert.equal(attentionView({missions: {}, attention: []}, "", [{address: "t1", status: "blocked", name: "x"}]).summary,
    "1 élément en attente · 0 projet — 1 dialogue");
});

test("load guard: a never-resolving load does not freeze the panel", async () => {
  let clock = 0;
  const guard = loadGuard(() => clock, 10000);
  let resolved = 0;
  const never = new Promise(() => {});
  const first = guard.start();
  assert.ok(first && !first.stale);
  loadMission(() => never, "/aw", "m").then(() => resolved++);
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
  const s = await loadMission(async () => JSON.stringify(published), "/aw", "app/m1");
  assert.equal(s.mission.project, "app");
  assert.equal(s.data.attention.length, 5);
  assert.equal(s.error, "");
});

test("liveWaiting: the one rule for live agents — blocked only", () => {
  const missions = {"app/m1": {project: "app"}};
  const item = liveWaiting({address: "t7", status: "blocked", name: "review", mission: "app/m1"}, missions, {dialog: "Dialogue bloqué"});
  assert.deepEqual(item, {kind: "dialog", label: "Dialogue bloqué", mission: "app/m1", project: "app",
    text: "Réponse attendue · review", address: "t7", since: null});
  // S3: the agent's own state time travels with the item (shown labelled, never as a human wait)
  assert.equal(liveWaiting({address: "t7", status: "blocked", agent: {since: 1700000000000}}, missions, {}).since, 1700000000000);
  for (const status of ["idle", "working", "done", "offline"])
    assert.equal(liveWaiting({address: "t1", status, mission: "app/m1"}, missions, {}), null, status);
  assert.equal(liveWaiting({address: "t1", status: "mystery"}, missions, {}), null, "unknown state is explicitly not waiting");
  assert.equal(liveWaiting(null, missions, {}), null);
  assert.equal(liveWaiting({address: "t1", status: "blocked"}, {}, {}).label, "Dialogue bloqué");
});

test("schema-2 payload without attention asks for a republish", () => {
  const v = attentionView({schema: 2, missions: {"app/m1": {project: "app"}}}, "app/m1", []);
  assert.equal(v.outdated, true);
  assert.equal(v.summary, "Données à republier : bin/aw herdr publish");
});

test("load guard: repeated refreshes with a never-resolving reader keep <= 2 reads outstanding", () => {
  let clock = 0, reads = 0, maxOut = 0;
  const guard = loadGuard(() => clock, 10000);
  const refresh = () => {
    const ticket = guard.start();
    if (!ticket) return;
    reads++;
    loadMission(() => new Promise(() => {}), "/aw", "m").then(() => guard.finish(ticket));
  };
  for (clock = 0; clock <= 120000; clock += 3000) {
    refresh();
    maxOut = Math.max(maxOut, guard.outstanding());
  }
  assert.equal(reads, 2);
  assert.equal(maxOut, 2);
});

test("load guard: a settled hung read frees room for one more retry", () => {
  let clock = 0;
  const guard = loadGuard(() => clock, 10000);
  const first = guard.start();
  clock = 11000;
  const second = guard.start();
  clock = 22000;
  assert.equal(guard.start(), null, "no third read while two are outstanding");
  assert.equal(guard.finish(first), false);
  assert.equal(guard.outstanding(), 1);
  const third = guard.start();
  assert.ok(third && third.stale);
  assert.equal(guard.finish(second), false);
  assert.equal(guard.finish(third), true);
  assert.equal(guard.outstanding(), 0);
});

test("F4: two hung reads, focus change → explicit stalled state for the new focus, bound kept", async () => {
  let clock = 0, reads = 0;
  const guard = loadGuard(() => clock, 10000);
  const pending = [];
  const panel = {state: null};
  const loader = mission => () => { reads++; return new Promise(res => pending.push({mission, res})); };
  const refresh = mission => guardedRefresh(guard, panel.state, JSON.stringify(["/aw", mission]), loader(mission),
    state => { panel.state = state; }, fn => fn(null));
  const tick = () => new Promise(r => setImmediate(r));
  for (clock = 0; clock <= 30000; clock += 3000) refresh("app/m1");
  assert.equal(reads, 2, "hung read for A + one hung retry");
  for (clock = 33000; clock <= 240000; clock += 3000) {
    refresh("site/m2");
    assert.ok(guard.outstanding() <= 2);
  }
  assert.equal(reads, 2, "no further read while both are outstanding");
  assert.equal(panel.state.key, JSON.stringify(["/aw", "site/m2"]));
  assert.equal(panel.state.error, STALLED_ERROR);
  const answer = m => ({key: JSON.stringify(["/aw", m]), data: {}, mission: {id: m}, error: ""});
  pending[0].res(answer("app/m1"));
  await tick();
  assert.equal(panel.state.error, STALLED_ERROR, "late answer for A rejected");
  refresh("site/m2");
  assert.equal(reads, 3, "a settled read lets B start");
  pending[1].res(answer("app/m1"));
  await tick();
  assert.equal(panel.state.key, JSON.stringify(["/aw", "site/m2"]), "second late answer for A rejected");
  assert.match(panel.state.error, /nouvel essai…$/, "B shows its explicit retry state");
  pending[2].res(answer("site/m2"));
  await tick();
  assert.equal(panel.state.mission.id, "site/m2", "B loads");
  assert.equal(guard.outstanding(), 0);
});

const crit = (id, status) => ({id, label: "label " + id, status, evidence: ""});
const overviewData = {missions: {
  "web/2026-01-05-hold": {project: "web", title: "Held", status: "on_hold", criteria: [crit("AC1", "passed"), crit("AC2", "pending")]},
  "web/2026-01-03-site": {project: "web", title: "Site", status: "in_progress", criteria: [crit("AC1", "passed"), crit("AC2", "failed"), crit("AC3", "pending"), crit("AC4", "unknown-status")]},
  "app/2026-01-04-api": {project: "app", title: "API", status: "in_progress", criteria: []},
  "lab/2026-01-02-focus": {project: "lab", title: "Focus", status: "correcting", criteria: [crit("AC1", "passed"), crit("AC2", "passed"), {id: "AC3", status: "passed"}]},
  "app/2026-01-01-cli": {project: "app", title: "", status: "in_progress"},
}};

test("criteria overview: every mission, counts, totals and order", () => {
  const v = criteriaOverview(overviewData, "lab/2026-01-02-focus", false);
  assert.deepEqual(v.groups.map(g => g.id), ["lab/2026-01-02-focus", "app/2026-01-01-cli", "app/2026-01-04-api", "web/2026-01-03-site", "web/2026-01-05-hold"]);
  assert.deepEqual(v.groups.map(g => [g.focused, g.onHold]), [[true, false], [false, false], [false, false], [false, false], [false, true]]);
  assert.deepEqual(v.totals, {missions: 5, criteria: 8, passed: 4, pending: 3, failed: 1, without: 2});
  assert.equal(v.summary, "8 critères · 4 OK · 3 à faire · 1 en échec · 2 missions sans critères");
  const site = v.groups[3];
  assert.deepEqual(site.counts, {total: 4, passed: 1, pending: 2, failed: 1});
  assert.deepEqual(site.shown.map(c => [c.id, c.status]), [["AC1", "passed"], ["AC2", "failed"], ["AC3", "pending"], ["AC4", "pending"]]);
  assert.equal(criteriaRatio(site.counts), "1/4 OK · 1 en échec");
  assert.deepEqual(v.groups[0].counts, {total: 2, passed: 2, pending: 0, failed: 0}, "a criterion without label is ignored");
  assert.equal(criteriaRatio(v.groups[0].counts), "2/2 OK");
  assert.equal(v.groups[1].title, "app/2026-01-01-cli", "no title: the id");
  assert.deepEqual([v.groups[1].counts.total, v.groups[2].counts.total], [0, 0]);
});

test("criteria overview: « À faire » hides passed criteria, counts unchanged", () => {
  const todo = criteriaOverview(overviewData, "lab/2026-01-02-focus", true);
  const all = criteriaOverview(overviewData, "lab/2026-01-02-focus", false);
  assert.deepEqual(todo.totals, all.totals);
  assert.equal(todo.summary, all.summary);
  assert.deepEqual(todo.groups.map(g => g.counts), all.groups.map(g => g.counts));
  assert.ok(todo.groups.every(g => g.shown.every(c => c.status !== "passed")));
  assert.deepEqual(todo.groups.map(g => g.shown.map(c => c.id)), [[], [], [], ["AC2", "AC3", "AC4"], ["AC2"]]);
  assert.equal(all.groups.reduce((n, g) => n + g.shown.length, 0), 8);
});

test("criteria overview: no focus, on_hold focus, empty and malformed data", () => {
  assert.equal(criteriaOverview(overviewData, "", false).groups[0].id, "app/2026-01-01-cli");
  assert.equal(criteriaOverview(overviewData, "web/2026-01-05-hold", false).groups[0].id, "web/2026-01-05-hold", "the focused mission stays first even on hold");
  for (const data of [null, {}, {missions: {}}, {missions: []}, {title: "legacy"}]) {
    const v = criteriaOverview(data, "x", true);
    assert.deepEqual(v.groups, []);
    assert.equal(v.summary, "Aucune mission publiée");
  }
  const one = criteriaOverview({missions: {"p/m": {project: "p", criteria: [crit("A", "passed")]}, bad: null}}, "", false);
  assert.equal(one.summary, "1 critère · 1 OK · 0 à faire");
});
