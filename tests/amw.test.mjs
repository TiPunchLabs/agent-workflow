// Role binding of the TiPunch mods (herdr-app/shared/amw.js). Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {roster, cardTitle, dataRoot, activeMission, journalTail} from "../herdr-app/shared/amw.js";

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
