// Attention charts of the Statistics dialog (mission 2026-12-18-attention-charts) (node --test).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {attentionCharts, statsView, chartMode, niceMax, frNum, CHART_PALETTE, KIND_SLOTS, KIND_WORDS, markTop, contrast,
  chartNoteInk, chartColors, DIALOG_MARGIN, dialogSize, chartsLayout, clampDialogSize, dragDialogSize, dialogBox, DIALOG_MIN_W, DIALOG_MIN_H,
  DIALOG_SIZES}
  from "../herdr-app/shared/amw.js";

const pair = (e, o = 0) => ({estimated_minutes: e, observed_minutes: o});
const SERIES = {
  target: 0.2,
  project_keys: ["alpha", "beta", "autres", "hors registre"],
  folded_projects: ["gamma"],
  kind_keys: ["framing", "decision", "review", "other"],
  weekly: [
    {week: "2026-W49", ...pair(30), projects: {alpha: pair(20), beta: pair(10), autres: pair(0), "hors registre": pair(0)},
      kinds: {framing: pair(10), decision: pair(20), review: pair(0), other: pair(0)},
      objective: {missions: 2, ...pair(30), budget: 50}, project_shares: {alpha: 66.7, beta: 33.3, autres: 0, "hors registre": 0},
      leader: {project: "alpha", share: 66.7}},
    {week: "2026-W50", ...pair(0), projects: {alpha: pair(0), beta: pair(0), autres: pair(0), "hors registre": pair(0)},
      kinds: {framing: pair(0), decision: pair(0), review: pair(0), other: pair(0)}, objective: null, project_shares: {}, leader: null},
    {week: "2026-W51", ...pair(16, 4), projects: {alpha: pair(11, 4), beta: pair(0), autres: pair(3), "hors registre": pair(2)},
      kinds: {framing: pair(0), decision: pair(9), review: pair(6, 4), other: pair(1)},
      objective: {missions: 1, ...pair(6, 4), budget: 10}, project_shares: {alpha: 75, beta: 0, autres: 15, "hors registre": 10},
      leader: {project: "alpha", share: 75}},
  ],
  projects: [
    {project: "alpha", active_missions: 2,
      with_baseline: {missions: 1, baseline: 100, ...pair(26, 4), budget: 20, ratio: 0.3, drift: true},
      without_baseline: {missions: 1, ...pair(5)}},
    {project: "beta", active_missions: 2,
      with_baseline: {missions: 1, baseline: 200, ...pair(14), budget: 40, ratio: 0.07, drift: false},
      without_baseline: {missions: 1, ...pair(0)}},
    {project: "zeta", active_missions: 3,
      with_baseline: {missions: 0, baseline: 0, ...pair(0)}, without_baseline: {missions: 3, ...pair(28)}},
  ],
};

test("AC1: the curve covers every published week, the objective only where computable", () => {
  const c = attentionCharts({series: SERIES}).curve;
  assert.deepEqual(c.weeks, ["S49", "S50", "S51"], "French week labels, ISO numbers kept");
  assert.deepEqual(c.estimated, [30, 0, 16]);
  assert.deepEqual(c.objective, [50, null, 10]);
  assert.deepEqual(c.baselined, {estimated: [30, null, 6], observed: [0, null, 4]}, "the baselined missions' minutes, by type");
  assert.deepEqual(c.versus, ["30 / 50 min", null, "6 est. + 4 obs. / 10 min"], "the comparison in words beside the marks");
  assert.equal(c.max, 50);
  assert.deepEqual(c.observed, [0, 0, 4], "observed minutes are their own series");
  assert.match(c.objectiveText, /20 % de la baseline/);
  assert.match(c.objectiveText, /carrés/);
  const none = attentionCharts({series: {...SERIES, weekly: SERIES.weekly.map(w => ({...w, objective: null}))}}).curve;
  assert.deepEqual(none.objective, [null, null, null]);
  assert.match(none.objectiveText, /objectif non tracé/);
});

test("AC2: drift above 20 % in words, within objective, and no invented ratio without baseline", () => {
  const rows = attentionCharts({series: SERIES}).projects.rows;
  const [a, b, z] = rows;
  assert.equal(a.drift, true);
  assert.equal(a.status, "dérive : 30 % de la baseline (objectif ≤ 20 %)");
  assert.equal(a.value, "26 est. + 4 obs. / budget 20 min");
  assert.equal(a.without, "1 mission sans baseline · 5 min");
  assert.equal(b.drift, false);
  assert.equal(b.status, "dans l'objectif : 7 % de la baseline (objectif ≤ 20 %)");
  assert.equal(b.without, "1 mission sans baseline · 0 min");
  assert.equal(z.baselined, false);
  assert.equal(z.ratio, null);
  assert.equal(z.status, "");
  assert.equal(z.value, "sans baseline");
  assert.equal(z.without, "3 missions sans baseline · 28 min");
  assert.equal(z.budgetShare, null);
  assert.equal(a.budgetShare, 20 / 40, "one scale for every row: the largest of minutes and budgets");
  assert.ok(Math.abs(a.estShare + a.obsShare - 30 / 40) < 1e-9);
});

test("AC3: weekly project shares add up to 100 % and estimated/observed are separate segments", () => {
  const w = attentionCharts({series: SERIES}).weight;
  assert.deepEqual(w.keys.map(k => [k.key, k.slot]), [["alpha", 0], ["beta", 1], ["autres", -1], ["hors registre", -2]]);
  for (const row of w.rows) {
    if (!row.segments.length) continue;
    const sum = row.segments.reduce((s, x) => s + x.share, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, row.week + " sums to " + sum);
  }
  const w51 = w.rows[2];
  assert.deepEqual(w51.segments.filter(s => s.key === "alpha").map(s => [s.split, s.share]), [["estimated", 0.75 * 11 / 15], ["observed", 0.75 * 4 / 15]]);
  assert.equal(w51.leader, "1er : alpha 75 %");
  assert.equal(w.rows[1].segments.length, 0, "an empty week draws nothing");
  assert.equal(w.folded, "autres : gamma");
});

test("AC4: minutes by kind per week, fixed colour per kind, French labels", () => {
  const k = attentionCharts({series: SERIES}).kinds;
  assert.deepEqual(k.keys.map(x => [x.key, x.slot, x.label]),
    [["framing", 0, "cadrage"], ["decision", 2, "décision"], ["review", 3, "relecture"], ["other", -1, "autre type"]]);
  const w51 = k.rows[2];
  assert.deepEqual(w51.segments.map(s => [s.key, s.split, s.minutes]),
    [["decision", "estimated", 9], ["review", "estimated", 6], ["review", "observed", 4], ["other", "estimated", 1]]);
  assert.equal(w51.total, "20 min");
  assert.equal(KIND_SLOTS.length, 7);
  for (const kind of [...KIND_SLOTS, "install", "other"]) assert.ok(KIND_WORDS[kind], kind + " has a French label");
  const all = attentionCharts({series: {...SERIES, kind_keys: ["manual_fix", "install", "other"]}}).kinds.keys;
  assert.deepEqual(all.map(x => [x.key, x.slot]), [["manual_fix", 4], ["install", -2], ["other", -1]],
    "installation is the outlined neutral, never a red beside the pink of correction manuelle");
});

test("AC5: no mark mixes estimated and observed minutes", () => {
  const ch = attentionCharts({series: SERIES});
  for (const row of [...ch.weight.rows, ...ch.kinds.rows])
    for (const s of row.segments) assert.ok(s.split === "estimated" || s.split === "observed");
  assert.equal(ch.hasObserved, true);
  const main = readFileSync(new URL("../herdr-app/mods/tp-stats/main.js", import.meta.url), "utf8");
  assert.match(main, /split === "observed" \? hatch\(m\.relative\(\), color\)/);
  assert.match(main, /paint\(RECT\(\), Background\.pattern_slash/, "hatching is painted, not passed to bg()");
  assert.doesNotMatch(main, /\.bg\(Background\./, "bg() takes a colour only: a Background there breaks the dialog");
});

// Review 1 F1/F2: one baselined mission with 60 estimated + 60 observed minutes in one week, budget 20.
const MIXED = {target: 0.2, project_keys: ["alpha"], folded_projects: [], kind_keys: ["decision", "review"],
  weekly: [{week: "2026-W51", ...pair(60, 60), projects: {alpha: pair(60, 60)},
    kinds: {decision: pair(60), review: pair(0, 60)},
    objective: {missions: 1, ...pair(60, 60), budget: 20}, project_shares: {alpha: 100}, leader: {project: "alpha", share: 100}}],
  projects: [{project: "alpha", active_missions: 1,
    with_baseline: {missions: 1, baseline: 100, ...pair(60, 60), budget: 20, ratio: 1.2, drift: true},
    without_baseline: {missions: 0, ...pair(0)}}]};

test("AC5 F1: a mixed baselined week gets one mark per type, never 120 in one mark", () => {
  const ch = attentionCharts({series: MIXED});
  assert.deepEqual(ch.curve.baselined, {estimated: [60], observed: [60]});
  assert.ok(![...ch.curve.baselined.estimated, ...ch.curve.baselined.observed].includes(120));
  assert.deepEqual(ch.curve.versus, ["60 est. + 60 obs. / 20 min"]);
  assert.deepEqual(ch.weight.rows[0].segments.map(s => [s.split, s.share]), [["estimated", 0.5], ["observed", 0.5]]);
  assert.deepEqual(ch.kinds.rows[0].segments.map(s => [s.key, s.split, s.minutes]),
    [["decision", "estimated", 60], ["review", "observed", 60]]);
  const main = readFileSync(new URL("../herdr-app/mods/tp-stats/main.js", import.meta.url), "utf8");
  assert.match(main, /c\.baselined\.observed/, "the global chart draws the observed baselined minutes as their own mark");
});

test("AC1 F2: every plotted value of the global chart is inside the vertical domain", () => {
  for (const series of [SERIES, MIXED]) {
    const c = attentionCharts({series}).curve;
    const plotted = [c.estimated, c.observed || [], c.objective, c.baselined.estimated, c.baselined.observed || []]
      .flat().filter(v => v != null);
    for (const v of plotted) assert.ok(v >= 0 && v <= c.max, v + " outside 0.." + c.max);
  }
});

test("H5: a block without series keeps the dialog and says why the charts are missing", () => {
  const ch = attentionCharts({by_kind: {}});
  assert.equal(ch.available, false);
  assert.match(ch.reason, /bin\/aw herdr publish/);
  const v = statsView({stats: {missions: {}, attention: {entries: 1}}}, 0);
  assert.equal(v.state, "ok");
  assert.equal(v.charts.available, false);
  assert.ok(v.attention && v.decisions, "text sections stay");
});

test("AC6: palette per theme lightness; helpers", () => {
  assert.equal(chartMode("#000000"), "dark");
  assert.equal(chartMode("#1e1e1e"), "dark");
  assert.equal(chartMode("#ffffff"), "light");
  assert.equal(chartMode("#f4f1ea"), "light");
  assert.equal(chartMode("#fffc"), "dark", "unreadable → dark");
  assert.equal(chartMode("#f4f1eaff"), "light");
  assert.equal(CHART_PALETTE.light.length, 8);
  assert.equal(CHART_PALETTE.dark.length, 8);
  assert.deepEqual(chartColors({}, "light"), CHART_PALETTE.light, "no chart keys: the reference palette");
  const own = Object.fromEntries(Array.from({length: 8}, (_, i) => ["chart" + (i + 1), "#00000" + i]));
  assert.deepEqual(chartColors(own, "dark"), Object.values(own));
  assert.deepEqual(chartColors({...own, chart8: ""}, "dark"), CHART_PALETTE.dark, "all eight or none");
  assert.deepEqual([niceMax(0), niceMax(286), niceMax(50), niceMax(51)], [1, 300, 50, 60]);
  assert.deepEqual([frNum(118.5), frNum(3), frNum(0.04)], ["118,5", "3", "0"]);
});

test("cycle 2 Codex F3: every 8 px point box stays inside the plot, at zero and at the domain maximum", () => {
  for (const [v, max] of [[0, 150], [150, 150], [60, 60], [0.1, 300]]) {
    const top = markTop(v, max, 140);
    assert.ok(top >= 0 && top + 8 <= 140, v + " → " + top);
  }
  assert.equal(markTop(0, 150, 140), 132);
  assert.equal(markTop(150, 150, 140), 0);
  const main = readFileSync(new URL("../herdr-app/mods/tp-stats/main.js", import.meta.url), "utf8");
  assert.doesNotMatch(main, /top\(y\(v\) - 4\)/, "curve points use the clamp too");
  assert.match(main, /\.top\(markTop\(v\)\)\.w\(8\)\.h\(8\)\.rounded\(4\)/);
});

test("cycle 2 visual F1: light annotation ink >= 4.5:1 on the paper dialog surface (theme ink since L3)", () => {
  // Herdr's paper theme: its dim is 3.5:1 on its dialog chrome, so the note ink is its muted.
  const paper = {chrome: "#f1f1ee", raised: "#f6f6f6", dim: "#7f7f81", muted: "#69696b"};
  const ink = chartNoteInk(paper);
  assert.equal(ink, paper.muted);
  for (const bg of [paper.chrome, paper.raised, "#ffffff"]) assert.ok(contrast(ink, bg) >= 4.5, bg + " " + contrast(ink, bg));
  // A theme whose dim already reads (Papier Light) keeps it.
  const papier = {chrome: "#F6F3EB", raised: "#FFFFFF", dim: "#5F6270", muted: "#4A4D58"};
  assert.equal(chartNoteInk(papier), papier.dim);
  assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 1e-9);
});

test("cycle 2 visual F2: chart 2 writes estimated and observed apart when observed minutes exist", () => {
  const [a, b] = attentionCharts({series: SERIES}).projects.rows;
  assert.equal(a.value, "26 est. + 4 obs. / budget 20 min");
  assert.equal(b.value, "14 min / budget 40 min");
  const main = readFileSync(new URL("../herdr-app/mods/tp-stats/main.js", import.meta.url), "utf8");
  assert.match(main, /hachuré : minutes observées\) · trait vertical/);
});

test("A2 owner request: both dialogs resize in place: presets, corner drag, minimum", () => {
  assert.deepEqual(DIALOG_SIZES.map(([id]) => id), ["normal", "large", "full"]);
  assert.deepEqual(dialogSize("normal", 1920, 1080), {width: 760, height: 918}, "normale = the former 760 px dialogs");
  assert.deepEqual(dialogSize("large", 1920, 1080), {width: 1280, height: 918});
  assert.deepEqual(dialogSize("full", 1920, 1080), {width: 1896, height: 1056}, "the window less a 12 px margin");
  assert.deepEqual(dialogSize("full", 1366, 768), {width: 1342, height: 744});
  for (const id of ["normal", "large", "full"]) {
    const z = dialogSize(id, 0, 0);
    assert.ok(z.width >= DIALOG_MIN_W && z.height >= DIALOG_MIN_H, id + ": no viewport → the minimum, never 0");
  }
  const start = {x: 100, y: 100, width: 760, height: 600};
  assert.deepEqual(dragDialogSize(start, 150, 80, 1920, 1080), {width: 860, height: 560}, "centred panel: twice the pointer move");
  assert.deepEqual(dragDialogSize(start, -900, -900, 1920, 1080), {width: DIALOG_MIN_W, height: DIALOG_MIN_H}, "minimum size");
  assert.deepEqual(dragDialogSize(start, 5000, 5000, 1920, 1080), {width: 1896, height: 1056}, "never beyond the window");
  assert.deepEqual(clampDialogSize(NaN, NaN, 1920, 1080), {width: DIALOG_MIN_W, height: DIALOG_MIN_H});
  const view = {};
  assert.deepEqual(dialogBox(view, {width: 1920, height: 1080}), {width: 760, height: 918}, "opens at normale");
  view.box = {width: 1700, height: 1000};
  assert.deepEqual(dialogBox(view, {width: 1920, height: 1080}), {width: 1700, height: 1000}, "kept while open");
  assert.deepEqual(dialogBox(view, {width: 1366, height: 768}), {width: 1342, height: 744}, "re-clamped when the window shrinks");
});

test("A2: the charts follow the Statistics panel width", () => {
  assert.deepEqual(chartsLayout(760), {plotW: 600, stackW: 400, barW: 220}, "760 px = the cycle-2 geometry");
  const big = chartsLayout(1896);
  assert.ok(big.plotW > 600 && big.stackW > 400 && big.barW > 220);
  assert.deepEqual(chartsLayout(300), chartsLayout(480), "never below a 480 px panel");
  const main = readFileSync(new URL("../herdr-app/mods/tp-stats/main.js", import.meta.url), "utf8");
  assert.match(main, /chartsLayout\(box\.width\)/);
});

test("A2: tp-stats and tp-attention use the shared frameless resizable dialog, no new capability", () => {
  const amw = readFileSync(new URL("../herdr-app/shared/amw.js", import.meta.url), "utf8");
  assert.match(amw, /on_window_mouse_move\(/, "the drag follows the pointer off the panel");
  assert.match(amw, /if \(!view\.drag\) kit\.closeOverlay\(overlay\)/, "a press beside the panel still closes it");
  for (const mod of ["tp-stats", "tp-attention"]) {
    const main = readFileSync(new URL(`../herdr-app/mods/${mod}/main.js`, import.meta.url), "utf8");
    assert.doesNotMatch(main, /openOverlay/, mod + ": no new overlay (read-only contracts unchanged)");
    assert.match(main, /dialogBox\(this, viewport\)/, mod);
    // L3 (Papier): the module's KIT plus the active type, so the shared dialog squares its corners.
    assert.match(main, /const kit = \{\.\.\.KIT, type: TY\};/, mod);
    assert.match(main, /dialogSizeButtons\(kit, t, this, viewport\)/, mod);
    assert.match(main, /return resizableDialog\(kit, t, this, viewport, overlay, \[typeset\(header, TY, "body"\),/, mod);
    const json = JSON.parse(readFileSync(new URL(`../herdr-app/mods/${mod}/mod.json`, import.meta.url), "utf8"));
    assert.deepEqual(json.overlay, {kind: "dialog", width: 1, height: 1, frame: "none"}, mod + ": a dialog (Esc closes it), frameless over the window");
  }
});

// Review 4 F4: below a 784 × 384 viewport the window wins over the preferred 760 × 360 minimum.
const fitsIn = (box, vw, vh) => box.width >= 1 && box.height >= 1
  && box.width <= vw - 2 * DIALOG_MARGIN && box.height <= vh - 2 * DIALOG_MARGIN;

test("review 4 F4: undersized window 700 × 300: open gives the window less 12 px a side", () => {
  const view = {};
  assert.deepEqual(dialogBox(view, {width: 700, height: 300}), {width: 676, height: 276});
  assert.ok(fitsIn(view.box, 700, 300), "the whole panel, grip included, is on screen");
});

test("review 4 F4: undersized window 700 × 300: every preset stays inside the window", () => {
  for (const id of ["normal", "large", "full"]) {
    const box = dialogSize(id, 700, 300);
    assert.deepEqual(box, {width: 676, height: 276}, id);
    assert.ok(fitsIn(box, 700, 300), id);
  }
  assert.deepEqual(dialogSize("normal", 784, 384), {width: 760, height: 360}, "784 × 384 is the smallest window holding the minimum");
  assert.deepEqual(dialogSize("normal", 783, 383), {width: 759, height: 359}, "one pixel less: the window wins");
  assert.deepEqual(dialogSize("normal", 1000, 300), {width: 760, height: 276}, "each axis on its own");
});

test("review 4 F4: shrinking the window re-clamps an open panel inside it; drags too", () => {
  const view = {box: {width: 1700, height: 1000}};
  assert.deepEqual(dialogBox(view, {width: 700, height: 300}), {width: 676, height: 276}, "shrink from a large panel");
  assert.ok(fitsIn(view.box, 700, 300));
  assert.deepEqual(dialogBox(view, {width: 1920, height: 1080}), {width: 760, height: 360}, "window grows again: the minimum is back");
  const start = {x: 0, y: 0, width: 676, height: 276};
  for (const [x, y] of [[500, 500], [-500, -500], [0, 0]]) {
    const box = dragDialogSize(start, x, y, 700, 300);
    assert.ok(fitsIn(box, 700, 300), "drag " + x + "," + y + " → " + JSON.stringify(box));
  }
  assert.deepEqual(clampDialogSize(760, 360, 0, 0), {width: 760, height: 360}, "unknown viewport (0): the minimum, never 0");
  assert.deepEqual(clampDialogSize(760, 360, 20, 20), {width: 1, height: 1}, "absurdly small window: 1 px, never negative");
});

test("review 4 F4: the charts follow a panel narrower than 760 px", () => {
  const l = chartsLayout(676);
  assert.deepEqual(l, {plotW: 516, stackW: 316, barW: 186});
  assert.ok(l.plotW + 48 + 72 <= 676 - 40, "plot, axis and last-value label fit the panel");
});
