// Detachable dialogs (mission 2026-12-18-attention-float): the float helpers of herdr-app/shared/amw.js,
// driven with a recording host. Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {FLOATS, FLOAT_MIN_H, floatOpenKey, floatSize, floatSpec, isFloating, floatStart, floatDetach, floatReattach,
  floatEnd, chartsLayout, ATTENTION_MOD, STATS_MOD, OPEN_CENTER, OPEN_STATS} from "../herdr-app/shared/amw.js";

/** A host that records every action; `p` = props() of the copy, `s` = shared values. */
function fakeHost(p, s = {}) {
  const calls = [];
  return {
    calls, s,
    props: () => p,
    shared: k => s[k],
    setShared: (k, v) => { s[k] = v; calls.push(["setShared", k, v]); },
    openOverlay: spec => { calls.push(["openOverlay", spec]); return "o-new"; },
    closeOverlay: id => { calls.push(["closeOverlay", id]); return null; },
    run: (name, args) => calls.push(["run", name, args]),
  };
}

test("both detachable mods are the ones the header, toast and palette open", () => {
  assert.deepEqual(Object.keys(FLOATS).sort(), [ATTENTION_MOD, STATS_MOD].sort());
  assert.equal(OPEN_CENTER.args.name, ATTENTION_MOD);
  assert.equal(OPEN_STATS.args.name, STATS_MOD);
  assert.notEqual(FLOATS[ATTENTION_MOD].key, FLOATS[STATS_MOD].key);
});

test("floatSpec: a kept, keyed native window marked floating, compact by default", () => {
  const spec = floatSpec(ATTENTION_MOD, 1920, 1080);
  assert.deepEqual(spec, {mod: ATTENTION_MOD, kind: "window", key: "amw.float.attention", keep: true, width: 440, height: 560,
    props: {floating: true, width: 440, height: 560}});
  assert.equal(floatSpec(STATS_MOD, 1920, 1080).width, 600);
});

test("floatSize: inside a small app window, never below the minimum; unknown viewport keeps the default", () => {
  assert.deepEqual(floatSize(ATTENTION_MOD, 400, 300), {width: 352, height: 252});
  assert.deepEqual(floatSize(ATTENTION_MOD, 200, 100), {width: FLOATS[ATTENTION_MOD].minW, height: FLOAT_MIN_H});
  assert.deepEqual(floatSize(ATTENTION_MOD, 0, 0), {width: 440, height: 560});
  assert.deepEqual(floatSize(STATS_MOD, 600, 500), {width: 552, height: 452});
});

test("stats window: charts keep their readable floor at every window width", () => {
  for (const vw of [0, 300, 600, 1920]) {
    const {width} = floatSize(STATS_MOD, vw, 800);
    assert.ok(width >= 480, "window " + width);
    assert.deepEqual(chartsLayout(width), chartsLayout(Math.max(480, width)));
  }
});

test("isFloating: only an explicit floating prop", () => {
  assert.equal(isFloating({floating: true}), true);
  for (const p of [null, undefined, {}, {floating: "true"}, {floating: 1}]) assert.equal(isFloating(p), false);
});

test("floatStart: the window publishes its id; a dialog with no live window stays a dialog", () => {
  const w = fakeHost({floating: true, overlay: "o1"});
  assert.equal(floatStart(w, ATTENTION_MOD, {width: 1200, height: 800}), "float");
  assert.equal(w.s[floatOpenKey(ATTENTION_MOD)], "o1");
  for (const live of [undefined, "", null, 3]) {
    const d = fakeHost({overlay: "o2"}, {[floatOpenKey(ATTENTION_MOD)]: live});
    assert.equal(floatStart(d, ATTENTION_MOD, {width: 1200, height: 800}), "dialog");
    assert.deepEqual(d.calls, []);
  }
});

test("F4 no duplicate: a dialog opened while a window lives re-opens the window by key and closes itself", () => {
  const d = fakeHost({overlay: "o2"}, {[floatOpenKey(STATS_MOD)]: "o1"});
  assert.equal(floatStart(d, STATS_MOD, {width: 1200, height: 800}), "yield");
  assert.deepEqual(d.calls, [["openOverlay", floatSpec(STATS_MOD, 1200, 800)], ["closeOverlay", "o2"]]);
  // The other mod's window does not affect this one.
  const other = fakeHost({overlay: "o3"}, {[floatOpenKey(STATS_MOD)]: "o1"});
  assert.equal(floatStart(other, ATTENTION_MOD, {width: 1200, height: 800}), "dialog");
});

test("F1 Détacher: open the window, then close the dialog", () => {
  const d = fakeHost({overlay: "o2"});
  floatDetach(d, ATTENTION_MOD, {width: 1000, height: 700});
  assert.deepEqual(d.calls, [["openOverlay", floatSpec(ATTENTION_MOD, 1000, 700)], ["closeOverlay", "o2"]]);
});

test("F4 Rattacher: forget the window, close it, open the dialog", () => {
  const w = fakeHost({floating: true, overlay: "o1"}, {[floatOpenKey(ATTENTION_MOD)]: "o1"});
  floatReattach(w, ATTENTION_MOD);
  assert.deepEqual(w.calls, [["setShared", floatOpenKey(ATTENTION_MOD), ""], ["closeOverlay", "o1"],
    ["run", OPEN_CENTER.name, OPEN_CENTER.args]]);
});

test("floatEnd: a closing window withdraws its own id only", () => {
  const w = fakeHost({floating: true, overlay: "o1"}, {[floatOpenKey(ATTENTION_MOD)]: "o1"});
  floatEnd(w, ATTENTION_MOD);
  assert.equal(w.s[floatOpenKey(ATTENTION_MOD)], "");
  const replaced = fakeHost({floating: true, overlay: "o1"}, {[floatOpenKey(ATTENTION_MOD)]: "o9"});
  floatEnd(replaced, ATTENTION_MOD);
  assert.deepEqual(replaced.calls, []);
  const dialog = fakeHost({overlay: "o2"}, {[floatOpenKey(ATTENTION_MOD)]: "o2"});
  floatEnd(dialog, ATTENTION_MOD);
  assert.deepEqual(dialog.calls, []);
});
