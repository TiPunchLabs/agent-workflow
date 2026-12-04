// S4 — native command palette: palette entries, the one listener, statistics view (node --test).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {paletteAction, statsView, dayAge, reportSources, PALETTE_COMMANDS, OPEN_STATS, OPEN_CENTER,
  selectionValue, SELECTED_KEY} from "../herdr-app/shared/amw.js";

const MODS = new URL("../herdr-app/mods/", import.meta.url);
const NAV = new Set(["agent.focus", "layout.toggle", "layout.show", "layout.hide", "layout.select", "layout.resize", "mod.open"]);
const pilot = {address: "t1"};
const r1 = {pilot, problem: null, mission: "app/m1", pilots: ["t1"], stale: [], members: []};
const data = {missions: {"app/m1": {id: "app/m1"}, "app/m2": {id: "app/m2"}}};

const code = m => readFileSync(new URL(m + "/main.js", MODS), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const tpMods = () => readdirSync(MODS).filter(n => n.startsWith("tp-"));

test("AC-02/AC-04/AC-22: every palette entry of every tp-* mod.json is in the S4 whitelist", () => {
  const allowed = new Set([
    JSON.stringify(["tp-brand", "tp-brand.pilot", {}]), JSON.stringify(["tp-brand", "tp-brand.missions", {}]),
    JSON.stringify(["tp-brand", "tp-brand.validation", {}]), JSON.stringify(["tp-brand", "tp-brand.report", {}]),
    JSON.stringify(["tp-brand", "mod.open", {name: "tp-attention"}]), JSON.stringify(["tp-brand", "mod.open", {name: "tp-stats"}]),
    JSON.stringify(["tp-brand", "app.settings", {section: "look"}]),
  ]);
  const seen = [];
  for (const m of tpMods()) {
    const manifest = JSON.parse(readFileSync(new URL(m + "/mod.json", MODS), "utf8"));
    for (const e of manifest.palette || []) {
      const key = JSON.stringify([m, e.command, e.args || {}]);
      assert.ok(allowed.has(key), `${m}: palette entry not allowed ${key}`);
      assert.match(e.title, /^AMW: /, "AMW prefix (F09)");
      assert.equal(e.group, "AMW");
      assert.ok(typeof e.words === "string" && e.words.length > 0, e.title + " has search words");
      seen.push(key);
    }
  }
  assert.equal(seen.length, 7);
  assert.equal(new Set(seen).size, 7, "no duplicate command+args (Herdr would skip it)");
  for (const c of PALETTE_COMMANDS) assert.ok(seen.includes(JSON.stringify(["tp-brand", "tp-brand." + c, {}])), c);
});

test("AC-P1: one nextCommand listener in the tp-* mods, in tp-brand", () => {
  const listeners = tpMods().filter(m => /\bnextCommand\s*\(/.test(code(m)));
  assert.deepEqual(listeners, ["tp-brand"]);
});

test("AC-22/SC-25: tp-stats is read-only: no run, setShared, notify, exec, file write or overlay API", () => {
  const c = code("tp-stats");
  assert.doesNotMatch(c, /(^|[^.\w])run\s*\(|setShared|(^|[^.\w])notify\s*\(|host\.notify|\bexec\b|writeTextFile|openOverlay|\bhc\b|nextCommand|fetch\s*\(/);
});

test("SC-03/AC-07: Focus Pilot focuses the live pilot only; no pilot or two pilots → message, no focus", () => {
  assert.deepEqual(paletteAction("pilot", {native: true, r: r1}), {commands: [{name: "agent.focus", args: {terminal: "t1"}}], toast: null});
  for (const r of [null, {pilot: null, problem: "none", pilots: [], stale: []}, {pilot: null, problem: "multiple", pilots: ["t1", "t4"], stale: []}]) {
    const a = paletteAction("pilot", {native: true, r});
    assert.deepEqual(a.commands, []);
    assert.match(a.toast.title, /pilote introuvable/);
  }
  assert.match(paletteAction("pilot", {native: true, r: {pilot: null, problem: "multiple", pilots: ["t1", "t4"], stale: []}}).toast.body, /t1, t4/);
});

test("SC-04/09/10/11/21: navigation descriptors, and the report-only « aucune mission » message", () => {
  assert.deepEqual(paletteAction("missions", {native: true, r: r1}).commands, [{name: "layout.show", args: {id: "sidebar"}}]);
  assert.deepEqual(paletteAction("validation", {native: true, r: null, data}).commands.map(c => c.args.child || c.args.id), ["validation", "ctx-validation"]);
  assert.equal(paletteAction("validation", {native: true, r: null, data}).toast, null, "validation is an overview");
  const rep = paletteAction("report", {native: true, r: r1, data});
  assert.deepEqual(rep.commands.map(c => c.args.child || c.args.id), ["validation", "ctx-report"]);
  assert.equal(rep.toast, null);
  const none = paletteAction("report", {native: true, r: {pilot: null, problem: "none", mission: "", pilots: [], stale: []}, data});
  assert.match(none.toast.title, /aucune mission sélectionnée/);
  assert.equal(none.commands.length, 2, "the tab still opens and says the same");
});

test("SC-14/15/22: context follows the explicit selection; two pilots and no click → no pick", () => {
  const sel = selectionValue("app/m2", "app/m1");
  assert.equal(paletteAction("report", {native: true, r: r1, selected: sel, data}).toast, null);
  const two = {pilot: null, problem: "multiple", mission: "", pilots: ["t1", "t4"], stale: []};
  assert.match(paletteAction("report", {native: true, r: two, selected: null, data}).toast.title, /aucune mission/);
  assert.equal(SELECTED_KEY, "amw.selected");
});

test("SC-23/D2: unknown commands do nothing; outside tipunch-native only a message", () => {
  for (const c of ["", "approve", "filter", "pilot ", "focus"]) assert.deepEqual(paletteAction(c, {native: true, r: r1}), {commands: [], toast: null});
  for (const c of PALETTE_COMMANDS) {
    const a = paletteAction(c, {native: false, r: r1, data});
    assert.deepEqual(a.commands, []);
    assert.match(a.toast.body, /tipunch-native/);
  }
});

test("AC-22: every descriptor paletteAction can return is navigation", () => {
  const rs = [r1, null, {pilot: null, problem: "stale", mission: "x", pilots: [], stale: ["t9"]}];
  for (const c of [...PALETTE_COMMANDS, "x"]) for (const native of [true, false]) for (const r of rs) {
    for (const d of paletteAction(c, {native, r, data}).commands) assert.ok(NAV.has(d.name), d.name);
  }
  assert.deepEqual(OPEN_STATS, {name: "mod.open", args: {name: "tp-stats"}});
  assert.notDeepEqual(OPEN_STATS, OPEN_CENTER);
});

const STATS = {
  version: 1,
  missions: {total: 81, by_status: {done: 78, in_progress: 1, planned: 2}, active: 3, done: 78, abandoned: null},
  projects: [{id: "a", total: 20, active: 2, done: 18, attention_entries: 10, attention_minutes: 60.5}, {id: "b", total: 5, active: 0, done: 5, attention_entries: 0, attention_minutes: 0}],
  active: [{id: "a/2026-12-01-x", project: "a", status: "in_progress", opened_on: "2026-12-01", last_activity: "2026-12-04T18:58:43Z"},
    {id: "a/y", project: "a", status: "planned", opened_on: null, last_activity: null}],
  opened_by_week: [], durations: {done_mean: null},
  attention: {entries: 12, observed: {entries: 0, minutes: 0}, estimated: {entries: 12, minutes: 62.5}, by_kind: {decision: {entries: 9, minutes: 50}, review: {entries: 3, minutes: 12.5}},
    by_week: [{week: "2026-W49", entries: 12, minutes: 62.5}], unattributed: {entries: 2, minutes: 2, missions: ["install"]}, ratio: []},
  decisions: {open: 0, open_with_opened_at: 0, closed_wait: null},
  reviews: {attempts: 4, by_kind: {codex: 3, claude: 1}, by_status: {completed: 4}}, ai_usage: null,
  unavailable: {abandoned: "aucun statut abandoned dans le registre", done_duration: "aucun horodatage", decision_wait: "statut en prose", ai_usage: "aucun ledger", attention_ratio: "1 baseline(s), aucune rattachée à une mission"},
  skipped: {attention_at: 0, reviews_at: 0, transitions_at: 0, steps_at: 0},
};
const NOW = Date.parse("2026-12-04T20:00:00Z");

test("SC-16/17/18: statsView shows published numbers, ages not durations, estimated vs observed", () => {
  const v = statsView({stats: STATS}, NOW);
  assert.equal(v.state, "ok");
  assert.deepEqual(v.counters.map(c => c.value), [3, 78, null]);
  assert.equal(v.counters[0].note, "1 en cours · 2 prévues");
  assert.match(v.active[0].opened, /^ouverte le 2026-12-01 \(3 j\)$/);
  assert.equal(v.active[0].activity, "dernière activité 2026-12-04 18:58");
  assert.equal(v.active[1].opened, "date d'ouverture inconnue");
  assert.equal(v.active[1].activity, "aucune activité enregistrée");
  assert.doesNotMatch(JSON.stringify(v), /durée/);
  assert.equal(v.attention.observedText, "aucune mesure observée");
  assert.equal(v.attention.observed, null, "0 observed entries is no measure, not 0 min");
  assert.equal(v.attention.estimated, 62.5);
  assert.match(v.attention.ratioText, /indisponible : 1 baseline/);
  assert.equal(v.projects[0].share, 1);
  assert.equal(v.projects[1].share, 0.25);
});

test("SC-19/AC-18: missing sources read « indisponible » with the reason, never 0", () => {
  const v = statsView({stats: STATS}, NOW);
  assert.match(v.counters[2].note, /^indisponible : aucun statut abandoned/);
  assert.match(v.decisions.closedWait, /indisponible : statut en prose/);
  assert.deepEqual(v.gaps, ["Durée moyenne des missions terminées — aucun horodatage", "Consommation IA — aucun ledger"]);
  assert.deepEqual(statsView(null, NOW), {state: "absent"});
  assert.deepEqual(statsView({missions: {}}, NOW), {state: "old"});
  assert.deepEqual(statsView({stats: null, stats_error: "TypeError: x"}, NOW), {state: "error", reason: "TypeError: x"});
  const observed = statsView({stats: {...STATS, attention: {...STATS.attention, observed: {entries: 2, minutes: 7}}}}, NOW);
  assert.equal(observed.attention.observedText, "7 min observées");
});

test("dayAge: whole days, empty in the future or for bad input", () => {
  assert.equal(dayAge("2026-12-04", NOW), "0 j");
  assert.equal(dayAge("2026-12-05", NOW), "");
  assert.equal(dayAge("04/12/2026", NOW), "");
  assert.equal(dayAge(null, NOW), "");
});

test("SC-24/AC-23: reportSources refuses relative dirs and any '..' segment", async () => {
  const reads = [];
  const read = async p => { reads.push(p); return p.endsWith("/report.md") ? "# r" : null; };
  for (const dir of ["missions/m1", "/fx/app/../../etc", "/fx/app/missions/..", "..", ""]) {
    assert.deepEqual(await reportSources(read, dir), [], dir);
  }
  assert.deepEqual(reads, [], "nothing read for a refused dir");
  const ok = await reportSources(read, "/fx/app/missions/m1..old/");
  assert.equal(ok[0].path, "/fx/app/missions/m1..old/report.md", "'..' inside a name is not a segment");
});
