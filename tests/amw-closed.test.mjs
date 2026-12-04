// Global review 1 F1: the report of a recently closed mission stays reachable (payload `closed`).
import test from "node:test";
import assert from "node:assert/strict";
import {selectedMission, selectionValue, activeMission, paletteAction, metricsView, criteriaOverview} from "../herdr-app/shared/amw.js";

const OPEN = "aw/2026-12-04-open", DONE = "aw/2026-12-03-done";
const data = {
  projects: {aw: {path: "/p/aw"}},
  counts: {done: 1},
  missions: {[OPEN]: {id: OPEN, project: "aw", dir: "/p/aw/m/open", title: "Open", status: "in_progress", decisions: [], criteria: []}},
  closed: {[DONE]: {id: DONE, project: "aw", dir: "/p/aw/m/done", title: "Done", status: "done"}},
  attention: [],
};

test("a closed mission followed by the pilot or clicked before closure stays selected", () => {
  assert.deepEqual(selectedMission(null, DONE, data), {id: DONE, source: "pilot"});
  assert.deepEqual(selectedMission(selectionValue(DONE, OPEN), OPEN, data), {id: DONE, source: "click"});
  assert.equal(activeMission(data, DONE).dir, "/p/aw/m/done");
  assert.equal(activeMission(data, OPEN).title, "Open");
});

test("the report palette entry no longer warns for a closed mission", () => {
  const r = {mission: DONE, members: []};
  assert.equal(paletteAction("report", {native: true, r, selected: null, data}).toast, null);
});

test("an old payload without `closed` and an unknown id degrade as before", () => {
  const old = {...data};
  delete old.closed;
  assert.deepEqual(selectedMission(null, DONE, old), {id: "", source: "none"});
  assert.equal(activeMission(old, DONE), null);
  assert.deepEqual(selectedMission(null, "aw/unknown", data), {id: "", source: "none"});
  assert.deepEqual(selectedMission(selectionValue("aw/unknown", OPEN), OPEN, data), {id: OPEN, source: "pilot"});
  assert.equal(activeMission({...data, closed: "garbage"}, DONE), null);
});

test("lists and counters ignore closed missions", () => {
  const without = {...data};
  delete without.closed;
  assert.deepEqual(criteriaOverview(data, DONE, true), criteriaOverview(without, DONE, true));
  assert.deepEqual(metricsView(data, {items: []}, []), metricsView(without, {items: []}, []));
});
