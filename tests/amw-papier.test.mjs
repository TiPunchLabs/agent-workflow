// Papier themes (mission 2026-12-18-amw-papier, lot L1): theme files, role map, identity
// descriptor, contrast of the declared pairs, no colour literal in code, tp-brand render.
import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {readFileSync, readdirSync, existsSync} from "node:fs";

register("./stubs/host-loader.mjs", import.meta.url);
const stubs = await import("./stubs/host-stubs.mjs");
const {role, ROLE_FALLBACK, identityFor, logoFor, contrast, styleOf, typeFor, typeset, TYPE, needsDecision, DECISION_KINDS, summaryNeedsAttention, control} = await import("../herdr-app/shared/amw.js");
const {default: BRAND} = await import("../herdr-app/mods/tp-brand/brand.js");
const {default: Brand} = await import("../herdr-app/mods/tp-brand/main.js");

const root = new URL("../", import.meta.url);
const json = rel => JSON.parse(readFileSync(new URL(rel, root), "utf8"));
const THEMES = {light: json("herdr-app/themes/papier-light.json"), dark: json("herdr-app/themes/papier-dark.json")};
const INK = json("herdr-app/themes/tipunch-ink.json");
const TOKENS = json("docs/brand/papier.tokens.json");
const MODE = {light: "Light", dark: "Dark"};
/** theme() as Herdr App builds it from a theme file: top level, ansiN, then colors. */
const themeOf = f => ({background: f.background, foreground: f.foreground, selection: f.selection, cursor: f.cursor,
  ...Object.fromEntries(f.ansi.map((c, i) => ["ansi" + i, c])), ...f.colors});

const NATIVE = ["background", "canvas", "chrome", "surface", "popover", "raised", "hover", "selected", "border",
  "input", "ring", "foreground", "muted", "dim", "accent", "accent_foreground", "solid", "solid_foreground",
  "working", "blocked", "done", "idle", "unknown"];
const CUSTOM = ["attention", "onAttention", "success", "danger", "review", "warning", "link", "focus"];

test("PD-1: both Papier themes set every native name and the AMW roles, with the same keys", () => {
  for (const [mode, f] of Object.entries(THEMES)) {
    for (const k of [...NATIVE, ...CUSTOM]) assert.match(f.colors[k] ?? "", /^#[0-9A-Fa-f]{6}$/, `${mode} ${k}`);
    assert.equal(f.ansi.length, 16, mode);
    for (const k of ["background", "foreground", "selection", "cursor"]) assert.match(f[k], /^#[0-9A-Fa-f]{6}$/);
  }
  assert.deepEqual(Object.keys(THEMES.light.colors).sort(), Object.keys(THEMES.dark.colors).sort());
});

test("charter tokens: every role of papier.tokens.json is the theme's value (deviations listed)", () => {
  for (const [mode, f] of Object.entries(THEMES)) {
    const t = themeOf(f), tok = TOKENS.modes[MODE[mode]];
    for (const [name, value] of Object.entries(tok)) {
      assert.equal(role(t, name).toUpperCase(), value.toUpperCase(), `${mode} role ${name}`);
    }
  }
  // Documented deviations: native names the charter does not define (report.md, L1 « Écarts »).
  assert.equal(THEMES.light.colors.blocked, "#B93A0B", "attention ink for text and dots on Light");
  assert.equal(THEMES.dark.colors.blocked, "#FF7A52", "attention ink for text and dots on Dark (4.5:1 on hover and selected)");
});

const TEXT = ["text", "secondary", "link", "success", "danger", "review", "warning", "attentionText"];
const BACKS = ["canvas", "surface", "raised", "hover", "selected"];
test("P4: every text role reaches 4.5:1 on every Papier background, dim included", () => {
  for (const [mode, f] of Object.entries(THEMES)) {
    const t = themeOf(f);
    for (const bg of BACKS) {
      for (const fg of TEXT) {
        const r = contrast(role(t, fg), role(t, bg));
        assert.ok(r >= 4.5, `${mode} ${fg} on ${bg}: ${r.toFixed(2)}`);
      }
      assert.ok(contrast(t.dim, role(t, bg)) >= 4.5, `${mode} dim on ${bg}`);
    }
  }
});

test("P4: text on fills and interactive cues", () => {
  for (const [mode, f] of Object.entries(THEMES)) {
    const t = themeOf(f);
    for (const [fg, bg] of [["onPrimary", "primary"], ["onAttention", "attention"]]) {
      assert.ok(contrast(role(t, fg), role(t, bg)) >= 4.5, `${mode} ${fg} on ${bg}`);
    }
    assert.ok(contrast(t.accent_foreground, t.accent) >= 4.5, `${mode} accent_foreground on accent`);
    for (const cue of ["rule", "focus", "link", "text"]) {
      for (const bg of ["surface", "hover"]) assert.ok(contrast(role(t, cue), role(t, bg)) >= 3, `${mode} ${cue} on ${bg}`);
    }
  }
});

test("PD-6: Dark primary is a fill only (under 3:1 as a cue on the dark surfaces)", () => {
  const t = themeOf(THEMES.dark);
  assert.ok(contrast(role(t, "primary"), role(t, "surface")) < 3);
  assert.ok(contrast(role(t, "onPrimary"), role(t, "primary")) >= 4.5);
});

test("historical look: the role map gives the old top bar literals under tipunch-ink", () => {
  const t = themeOf(INK);
  assert.equal(role(t, "surface"), "#000000");
  assert.equal(role(t, "text"), "#ffffff");
  assert.equal(role(t, "brandSeparator"), "#aaaaaa");
  assert.equal(role(t, "link"), "#a8cf3e");
  assert.equal(role(t, "attentionText"), "#a8cf3e");
  assert.equal(role(t, "secondary"), "#bebebe");
  assert.equal(role(t, "dim"), "#a2a2a2");
  for (const k of CUSTOM) assert.equal(INK.colors[k], undefined, `tipunch-ink has no ${k}: the fallbacks apply`);
});

test("role(): own key first, then the native fallback, then the foreground", () => {
  const t = {foreground: "#111111", blocked: "#222222", attention: "#333333", chrome: "#444444"};
  assert.equal(role(t, "attention"), "#333333");
  assert.equal(role(t, "danger"), "#222222");
  assert.equal(role({...t, surface: "#555555"}, "surface"), "#555555", "a native name is read as is");
  assert.equal(role(t, "nope"), "#111111");
  for (const native of Object.values(ROLE_FALLBACK)) assert.ok(NATIVE.includes(native), native);
  // L2 tidy: no fallback entry for a name every theme carries natively (it would never apply).
  for (const name of Object.keys(ROLE_FALLBACK)) assert.ok(!NATIVE.includes(name), name);
});

test("PD-7: identity per theme name, from the descriptor", () => {
  assert.equal(identityFor(BRAND, "papier-light").style, "papier");
  assert.equal(identityFor(BRAND, "papier-dark").style, "papier");
  assert.equal(identityFor(BRAND, "tipunch-ink").style, "tipunch");
  assert.equal(identityFor(BRAND, "graphite").style, "papier");
  assert.equal(identityFor(BRAND, undefined).style, "papier");
  for (const [name, style] of [["papier-light", "papier"], ["papier-dark", "papier"], ["tipunch-ink", "tipunch"], ["ink", "papier"]]) {
    assert.equal(styleOf(name), style, name);
  }
});

test("P2: wordmark per mode with a quarter clearance, symbol alone under 24 px", () => {
  const p = identityFor(BRAND, "papier-dark");
  const dark = logoFor(p, true, 41), light = logoFor(p, false, 41);
  assert.equal(dark.path, "mods/tp-brand/logo/AMW-Dark.png");
  assert.equal(light.path, "mods/tp-brand/logo/AMW-Light.png");
  assert.equal(dark.h, 27);
  assert.ok(dark.h * 1.5 <= 41, "clearance of a quarter of the height above and below");
  assert.equal(dark.w, Math.round(27 * 352 / 104));
  const small = logoFor(p, true, 30);
  assert.equal(small.symbol, true);
  assert.equal(small.path, "mods/tp-brand/logo/Pli.png");
  assert.equal(logoFor(p, true, 200).h, 48, "capped at the charter's 48 px");
  assert.deepEqual(logoFor(identityFor(BRAND, "tipunch-ink"), true, 41), {path: "mods/tp-brand/logo-lime.png", w: 38, h: 30, symbol: false});
});

test("PD-7: every asset the descriptor names exists, with the vendored fonts and licences", () => {
  const files = [];
  for (const idt of Object.values(BRAND.identities)) {
    for (const v of [idt.wordmark, idt.symbol, idt.toggles]) {
      for (const x of Object.values(v || {})) if (typeof x === "string" && x.startsWith("mods/")) files.push(x);
    }
  }
  assert.ok(files.length >= 6);
  for (const f of files) assert.ok(existsSync(new URL("herdr-app/" + f, root)), f);
  for (const f of ["Anton-Regular.ttf", "BarlowCondensed-Bold.ttf", "BarlowSemiCondensed-Medium.ttf", "OFL-Anton.txt", "OFL-Barlow.txt"]) {
    assert.ok(existsSync(new URL("herdr-app/mods/tp-brand/fonts/" + f, root)), f);
  }
  for (const f of ["AMW-Dark.svg", "AMW-Light.svg", "Pli.svg"]) assert.ok(existsSync(new URL("herdr-app/mods/tp-brand/logo/" + f, root)), f);
});

test("L2: TYPE names only vendored faces (or JetBrains Mono, shipped by Herdr App), each with its vendored weight", () => {
  const VENDORED = {"Anton": [400, "Anton-Regular.ttf"], "Barlow Condensed": [700, "BarlowCondensed-Bold.ttf"],
    "Barlow Semi Condensed": [500, "BarlowSemiCondensed-Medium.ttf"]};
  for (const [kind, f] of Object.entries(TYPE.papier)) {
    if (f.family === "JetBrains Mono") continue;
    const [weight, file] = VENDORED[f.family] || [];
    assert.equal(f.weight, weight, kind + " " + f.family);
    assert.ok(existsSync(new URL("herdr-app/mods/tp-brand/fonts/" + file, root)), file);
  }
  assert.equal(typeFor("tipunch-ink"), null, "historical: the layout ui_font, no per-element family (PD-3)");
  assert.equal(typeFor("papier-light"), TYPE.papier);
  const calls = [];
  const el = new Proxy({}, {get: (_o, k) => (...a) => (calls.push([k, ...a]), el)});
  assert.equal(typeset(el, null, "body"), el);
  assert.deepEqual(calls, [], "no call at all under the historical style");
  typeset(el, TYPE.papier, "group");
  assert.deepEqual(calls, [["font_family", "Barlow Condensed"], ["font_weight", 700]]);
});

test("PD-9: orange fill only when a decision-kind item is open", () => {
  assert.deepEqual([...DECISION_KINDS].sort(), ["awaiting_decision", "blocked", "decision", "dialog", "owner"]);
  assert.equal(needsDecision([]), false);
  assert.equal(needsDecision(undefined), false);
  assert.equal(needsDecision([{kind: "message"}, {kind: "message"}]), false, "pilot messages only");
  for (const kind of DECISION_KINDS) assert.equal(needsDecision([{kind: "message"}, {kind}]), true, kind);
  const messages = {items: [{kind: "message"}], outdated: false};
  assert.equal(summaryNeedsAttention(messages, true), false, "zone 02 summary, Papier, messages only");
  assert.equal(summaryNeedsAttention(messages, false), true, "historical: unchanged, any item");
  assert.equal(summaryNeedsAttention({items: [{kind: "decision"}]}, true), true);
  // Changed by Codex review 1 F2: data to republish alone is a technical state, never orange under Papier.
  assert.equal(summaryNeedsAttention({items: [], outdated: true}, true), false, "Papier: data to republish alone");
  assert.equal(summaryNeedsAttention({items: [{kind: "decision"}], outdated: true}, true), true, "Papier: a decision still counts");
  assert.equal(summaryNeedsAttention({items: [], outdated: true}, false), true, "historical: data to republish unchanged");
  assert.equal(summaryNeedsAttention({items: []}, false), false);
});

/*
 * PD-7: no hex colour literal in the mods' code and shared/amw.js, comments aside. Documented
 * exception: the attention charts' reference data-viz palette (mission 2026-12-18-attention-charts),
 * used only by themes without chart1…chart8 (PD-13; Papier carries its own). Re-examined in L3:
 * CHART_STATUS became the chartGood/chartCritical roles, CHART_NOTE_INK_LIGHT the theme's ink.
 */
const EXCEPTIONS = [/export const CHART_PALETTE = \{[\s\S]*?\n\};/];
test("PD-7: no hex colour literal in tp-* mods, detached mods, brand.js and amw.js (exceptions listed)", () => {
  const files = ["herdr-app/shared/amw.js"];
  for (const dir of ["herdr-app/mods/", "herdr-app/detached/mods/"]) {
    for (const m of readdirSync(new URL(dir, root))) {
      for (const f of readdirSync(new URL(dir + m + "/", root))) if (f.endsWith(".js")) files.push(dir + m + "/" + f);
    }
  }
  assert.ok(files.length >= 13);
  for (const f of files) {
    let code = readFileSync(new URL(f, root), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
    for (const ex of EXCEPTIONS) code = code.replace(ex, "");
    const hits = code.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    assert.deepEqual(hits, [], f);
  }
});

test("PD-7: tp-brand logic names no brand file and no brand text", () => {
  const code = readFileSync(new URL("herdr-app/mods/tp-brand/main.js", root), "utf8");
  for (const word of ["logo-lime", "panel-left.svg", "panel-right.svg", "AMW-Dark", "AMW-Light", "Pli.png", "\"TiPunch Labs\"", "Agent Mission Workflow"]) {
    assert.ok(!code.includes(word), word);
  }
});

function bar(themeName, dark, native = true) {
  stubs.state.settings = {theme: themeName, dark};
  stubs.state.props = {native};
  const b = new Brand();
  return stubs.texts(b.render(undefined));
}
test("tp-brand renders the identity of the active theme (native and classic layouts)", () => {
  for (const dark of [true, false]) {
    const papier = bar(dark ? "papier-dark" : "papier-light", dark);
    assert.ok(!papier.includes("AGENT MISSION WORKFLOW") && !papier.includes("by TiPunch Labs"), "logo only: " + papier.join("|"));
    assert.ok(!papier.includes("TiPunch Labs"));
    assert.ok(papier.some(s => s.startsWith("ATTENTION")));
  }
  const ink = bar("tipunch-ink", true);
  for (const s of ["TiPunch Labs", "/", "AMW"]) assert.ok(ink.includes(s), s);
  const classic = bar("tipunch-ink", true, false);
  for (const s of ["TiPunch Labs", "/", "Herdr"]) assert.ok(classic.includes(s), s);
  const classicPapier = bar("papier-light", false, false);
  assert.ok(!classicPapier.includes("AGENT MISSION WORKFLOW") && !classicPapier.includes("by TiPunch Labs"), classicPapier.join("|"));
  stubs.state.settings = {theme: "papier-dark", dark: true};
  stubs.state.props = {native: true};
});

/** tp-brand top bar texts for published data `data` (no space in the stubs: the root is ""). */
function barWith(themeName, data) {
  stubs.state.settings = {theme: themeName, dark: true};
  stubs.state.props = {native: true};
  const b = new Brand();
  b.state = {key: JSON.stringify(["", ""]), data};
  const out = stubs.texts(b.render(undefined));
  stubs.state.settings = {theme: "papier-dark", dark: true};
  return out;
}
test("PD-9: tp-brand fills the attention control only for a decision-kind item, same count otherwise", () => {
  const messages = {missions: {}, attention: [{kind: "message", text: "m1", at: "2026-12-18T10:00:00Z"}, {kind: "message", text: "m2", at: "2026-12-18T10:05:00Z"}]};
  const decision = {missions: {}, attention: [...messages.attention, {kind: "decision", id: "D-1", mission: "x/m", text: "q?"}]};
  const quiet = barWith("papier-dark", messages);
  assert.ok(quiet.includes("ATTENTION · 2"), quiet.join("|"));
  assert.ok(!quiet.some(s => s.endsWith("→")), "neutral control: no arrow");
  const loud = barWith("papier-dark", decision);
  assert.ok(loud.includes("ATTENTION · 3  →"), loud.join("|"));
  assert.ok(barWith("tipunch-ink", messages).includes("ATTENTION · 2"), "historical control unchanged");
});

test("L3 (PD-14): control() declares press and a 2 px focus ring under Papier; historical keeps only its corners", () => {
  const recorder = () => {
    const calls = [];
    const el = new Proxy({}, {get: (_o, k) => (...a) => {
      if (typeof a[0] === "function") { const inner = recorder(); a[0](inner.el); calls.push([k, inner.calls]); } else calls.push([k, ...a]);
      return el;
    }});
    return {el, calls};
  };
  const t = themeOf(THEMES.light);
  let r = recorder();
  control(r.el, INK.colors, null, 4);
  assert.deepEqual(r.calls, [["rounded", 4]]);
  r = recorder();
  control(r.el, INK.colors, null);
  assert.deepEqual(r.calls, [], "historical, no radius: nothing at all");
  r = recorder();
  control(r.el, t, TYPE.papier, 4);
  assert.deepEqual(r.calls, [["focus", [["border", 2], ["border_color", t.focus]]], ["active", [["bg", t.selected]]]], "square: no rounded");
  r = recorder();
  control(r.el, t, TYPE.papier, 0, false);
  assert.deepEqual(r.calls, [["focus", [["border", 2], ["border_color", t.focus]]]], "a filled control keeps its fill when pressed");
  // Every text role that sits on a pressable element still reads on the pressed fill.
  for (const mode of ["light", "dark"]) {
    const tt = themeOf(THEMES[mode]);
    for (const name of [...TEXT, "dim"]) assert.ok(contrast(role(tt, name), tt.selected) >= 4.5, `${mode} ${name} on selected: ${contrast(role(tt, name), tt.selected).toFixed(2)}`);
  }
  const dark = themeOf(THEMES.dark);
  assert.ok(contrast(dark.onAttention, dark.selected) < 4.5, "why the attention control opts out of the press fill (Dark)");
  assert.match(readFileSync(new URL("herdr-app/mods/tp-brand/main.js", root), "utf8"), /control\(count, t, type, 0, false\)[^\n]*\n\s*\.bg\(role\(t, "attention"\)\)/);
  for (const mode of ["light", "dark"]) assert.ok(contrast(THEMES[mode].colors.focus, THEMES[mode].colors.selected) >= 3, mode + " focus ring on the pressed fill");
});

test("L3 (PD-13): Papier series colours >= 3:1 on chrome and raised; chart status roles keep the historical values", () => {
  for (const [mode, f] of Object.entries(THEMES)) {
    const c = f.colors;
    for (let i = 1; i <= 8; i++) for (const bg of ["chrome", "raised"]) {
      assert.ok(contrast(c["chart" + i], c[bg]) >= 3, `${mode} chart${i} on ${bg}: ${contrast(c["chart" + i], c[bg]).toFixed(2)}`);
    }
    assert.equal(c.chartGood, c.success);
    assert.equal(c.chartCritical, c.danger);
  }
  assert.equal(role(themeOf(INK), "chartGood"), "#0aac23", "the former CHART_STATUS.good");
  assert.equal(role(themeOf(INK), "chartCritical"), "#dc3c3d", "the former CHART_STATUS.critical");
  assert.equal(INK.colors.chart1, undefined, "historical: the reference palette");
});

test("L3 (PD-5): the detached layouts name the Papier pair and pin no colour, like the main ones", () => {
  for (const name of ["amw-attention", "amw-stats"]) {
    const l = json("herdr-app/detached/layouts/" + name + ".json");
    assert.deepEqual(l.theme, {light: "papier-light", dark: "papier-dark"}, name);
    assert.equal(l.colors, undefined, name);
  }
  const install = readFileSync(new URL("herdr-app/install.sh", root), "utf8");
  assert.match(install, /cp -R "\$src\/mods\/tp-brand\/fonts" "\$ds\/mods\/tp-detached-bar\/"/, "Papier fonts staged into each detached home");
});

test("L3: the Attention Center heading follows PD-9 under Papier", () => {
  const code = readFileSync(new URL("herdr-app/mods/tp-attention/main.js", root), "utf8");
  assert.match(code, /n && \(!TY \|\| needsDecision\(view\.items\)\) \? role\(t, "attentionText"\) : t\.foreground/);
  assert.match(code, /\(TY \? DECISION_KINDS : NEEDS_OWNER\)\.has\(i\.kind\)/, "PD-11 kinds under Papier, former set historical");
});

test("L3: a detached dialog whose main window is unreachable says so, in the danger role under Papier", async () => {
  const MSG = "Fenêtre principale injoignable : cette fenêtre reste ouverte";
  for (const mod of ["tp-attention", "tp-stats"]) {
    const {default: View} = await import(`../herdr-app/mods/${mod}/main.js`);
    stubs.state.props = {detached: true};
    stubs.state.settings = {theme: "papier-dark", dark: true};
    const v = new View();
    v.detached = true;
    assert.equal(stubs.findText(v.render(undefined), MSG), null, mod + ": no message before a failed handoff");
    v.handoffFailed = true;
    const tree = v.render(undefined);
    assert.ok(stubs.texts(tree).includes("Rattacher"), mod);
    assert.equal(stubs.findText(tree, MSG)?.color, "danger", mod + ": theme() stub returns the key name");
  }
  stubs.state.props = {native: true};
});

/* R-fix (Codex review 1, visual review 1, PD-15). */
const src = rel => readFileSync(new URL(rel, root), "utf8");
const amw = await import("../herdr-app/shared/amw.js");

test("Codex F1: the Papier top bar compacts by width; attention and both column buttons always stay", () => {
  const {barTier, BAR_TIERS} = amw;
  assert.deepEqual([barTier(0), barTier(1280), barTier(920), barTier(919), barTier(880), barTier(879), barTier(600)], [0, 0, 0, 1, 1, 2, 2]);
  assert.deepEqual(BAR_TIERS, [...BAR_TIERS].sort((a, b) => b - a), "thresholds descend");
  const data = {missions: {}, attention: [{kind: "decision", id: "D-1", mission: "x/m", text: "q?"}]};
  const at = (themeName, width) => {
    stubs.state.settings = {theme: themeName, dark: true};
    stubs.state.props = {native: true};
    const b = new Brand();
    b.barW = width;
    b.state = {key: JSON.stringify(["", ""]), data};
    return stubs.texts(b.render(undefined));
  };
  const wide = at("papier-dark", 1280), mid = at("papier-dark", 900), narrow = at("papier-dark", 700);
  for (const v of [wide, mid, narrow]) assert.ok(!v.includes("AGENT MISSION WORKFLOW"), "logo only at every width");
  assert.ok(wide.some(s => s.endsWith("ouvertes")), wide.join("|"));
  assert.ok(mid.some(s => s.endsWith("ouvertes")), "tier 1: margins compacted, labels full");
  assert.ok(narrow.some(s => s.endsWith(" ouv.")) && !narrow.some(s => s.endsWith("ouvertes")), narrow.join("|"));
  for (const v of [wide, mid, narrow]) assert.ok(v.some(s => s.startsWith("ATTENTION · 1")), "attention control at every width");
  const ink = at("tipunch-ink", 700);
  assert.ok(ink.some(s => s.endsWith("ouvertes")), "historical: no compaction");
  stubs.state.settings = {theme: "papier-dark", dark: true};
  const b = src("herdr-app/mods/tp-brand/main.js");
  assert.match(b, /size\(26\)\.flex_none\(\)/, "column buttons never shrink");
  assert.match(b, /div\(\)\.id\("attention-count"\)\.flex_none\(\)/, "attention control never shrinks");
  assert.match(b, /id\("brand-env"\)\.min_w_0\(\)\.flex_shrink\(4\)\.overflow_hidden\(\)\.whitespace_nowrap\(\)\.text_ellipsis\(\)/, "session text gives way first");
  assert.match(b, /min_w_0\(\)\.flex_shrink\(1\)\.overflow_hidden\(\)/, "counters clip last");
  assert.match(b, /if \(!papier\) stats\.flex_none\(\)\.rounded\(4\)/, "historical counters unchanged");
});

test("V-F1 (PD-15): the five AMW panel headings take the title kind under Papier, one shared size", () => {
  const {PANEL_TITLE, panelTitle, TYPE} = amw;
  assert.ok(PANEL_TITLE.size >= 22 && PANEL_TITLE.line > PANEL_TITLE.size);
  for (const [mod, label] of [["tp-missions", "04 — MISSIONS"], ["tp-team", "01 — ÉQUIPE"], ["tp-context", "05 — CONTEXTE"],
    ["tp-evidence", "03 — VALIDATION"], ["tp-decision", "02 — ATTENTION"]]) {
    const s = src(`herdr-app/mods/${mod}/main.js`);
    assert.ok(s.includes(label) && new RegExp("panelTitle\\(typeset\\([^\\n]*" + label).test(s), mod);
  }
  const calls = [];
  const el = new Proxy({}, {get: (_, k) => (...a) => (calls.push([k, ...a]), el)});
  panelTitle(el, TYPE.papier);
  assert.deepEqual(calls, [["font_family", "Anton"], ["font_weight", 400], ["text_size", PANEL_TITLE.size], ["line_height", PANEL_TITLE.line + "px"]]);
  calls.length = 0;
  panelTitle(el, null);
  assert.equal(calls.length, 0, "historical unchanged");
  assert.match(src("herdr-app/mods/tp-missions/main.js"), /FIT_CHROME \+ \(typeFor\(settings\(\)\.theme\) \? PANEL_TITLE\.line - 16 : 0\)/, "04 fit counts the taller heading");
});

test("V-F2 and V-F5 (PD-15): current items wear the selected role, the active context tab is solid", () => {
  for (const [mod, re] of [["tp-missions", /bg\(m\.selected \? \(type \? t\.selected : t\.raised\) : t\.chrome\)/],
    ["tp-evidence", /bg\(selected \? \(type \? t\.selected : t\.raised\) : t\.chrome\)/],
    ["tp-report", /bg\(on \? \(type \? t\.selected : t\.raised\) : t\.chrome\)/]]) assert.match(src(`herdr-app/mods/${mod}/main.js`), re, mod);
  assert.match(src("herdr-app/mods/tp-tabs/main.js"),
    /type && on\s*\? control\(div\(\), t, type, 0, false\)\.bg\(role\(t, "primary"\)\)\.text_color\(role\(t, "onPrimary"\)\)/);
  for (const mode of ["light", "dark"]) {
    const c = THEMES[mode].colors;
    assert.ok(contrast(c.solid_foreground, c.solid) >= 4.5, mode + " active tab text");
    for (const k of ["foreground", "muted", "dim", "link"]) assert.ok(contrast(c[k], c.selected) >= 4.5, `${mode} ${k} on selected`);
  }
});

test("V-F3 and V-F4 (PD-15): no orange series in the Papier charts; axis text from the computed ink", async () => {
  const {oklabHue} = await import("./stubs/oklab.mjs");
  const att = oklabHue(THEMES.dark.colors.attention);
  for (const mode of ["light", "dark"]) for (let i = 1; i <= 8; i++) {
    const h = oklabHue(THEMES[mode].colors["chart" + i]);
    assert.ok(h < 30 || h > 70, `${mode} chart${i} hue ${h.toFixed(0)} is in the orange band (attention ${att.toFixed(0)})`);
  }
  const s = src("herdr-app/mods/tp-stats/main.js");
  assert.match(s, /const axisInk = chartNoteInk\(t\);/);
  assert.equal((s.match(/, 10, axisInk\)/g) || []).length, 5, "the five axis labels");
  assert.ok(!/num\([^)]*, 10, t\.dim\)/.test(s), "no axis label in raw dim");
});

test("R1: 05 — Contexte tightens its spacing under Papier only (146 px block, executor row whole)", () => {
  assert.match(src("herdr-app/mods/tp-context/main.js"), /\.py\(type \? 5 : 8\)\.gap\(type \? 2 : 3\)/);
});

test("PD-16: every Papier series stays away from the attention orange (OKLab distance >= 9.5)", async () => {
  const {oklabDistance} = await import("./stubs/oklab.mjs");
  for (const mode of ["light", "dark"]) {
    const c = THEMES[mode].colors;
    for (let i = 1; i <= 8; i++) {
      const d = oklabDistance(c["chart" + i], c.attention);
      assert.ok(d >= 9.5, `${mode} chart${i} ${c["chart" + i]} at ${d.toFixed(1)} from attention`);
    }
    assert.ok(contrast(c.chart8, c.chrome) >= 3 && contrast(c.chart8, c.raised) >= 3, mode + " chart8 >= 3:1");
  }
});

test("PD-17 (revision 2026-12-19): logo-only top bar; « by TiPunch Labs » closes the bottom status bar under Papier", async () => {
  const p = BRAND.identities.papier;
  assert.equal(p.credit, "by TiPunch Labs");
  assert.equal(p.name, "Agent Mission Workflow", "the name stays as data");
  assert.ok(p.accessible.includes(p.name) && p.accessible.includes(p.credit), "accessible name keeps the name and the credit");
  assert.equal(BRAND.identities.tipunch.credit, undefined, "historical identity has no credit");
  const {default: Status} = await import("../herdr-app/mods/tp-status/main.js");
  const at = (themeName, width) => {
    stubs.state.settings = {theme: themeName, dark: themeName !== "papier-light"};
    stubs.state.props = {native: true};
    const b = new Brand();
    b.barW = width;
    return stubs.texts(b.render(undefined));
  };
  const status = themeName => {
    stubs.state.settings = {theme: themeName, dark: themeName !== "papier-light"};
    return stubs.texts(new Status().render());
  };
  for (const name of ["papier-dark", "papier-light"]) {
    for (const w of [1280, 900, 700]) {
      const top = at(name, w);
      assert.ok(!top.includes("AGENT MISSION WORKFLOW") && !top.includes("by TiPunch Labs"), `${name} ${w}: ${top.join("|")}`);
    }
    const s = status(name);
    assert.equal(s.at(-1), "by TiPunch Labs", s.join("|"));
    assert.equal(s.at(-2), "commands", "after the palette hint");
  }
  const ink = status("tipunch-ink");
  assert.ok(!ink.includes("by TiPunch Labs") && ink.at(-1) === "commands", "historical: the shipped bar as is");
  assert.ok(!at("tipunch-ink", 1280).includes("by TiPunch Labs"), "historical top bar unchanged");
  stubs.state.settings = {theme: "papier-dark", dark: true};
  const brandSrc = src("herdr-app/mods/tp-brand/main.js"), statusSrc = src("herdr-app/mods/tp-status/main.js");
  assert.match(brandSrc, /return idt\.credit \? el\.tooltip\(idt\.accessible \|\| idt\.name\) : el;/);
  assert.ok(!/idt\.name\.toLocaleUpperCase|text\(idt\.credit/.test(brandSrc), "the top bar draws neither the name nor the credit");
  for (const code of [brandSrc, statusSrc]) assert.ok(!/TiPunch Labs/.test(code.replace(/\/\*[\s\S]*?\*\//g, "")), "the credit text lives in brand.js only");
  for (const l of ["tipunch-native", "tipunch-mission"]) {
    const json = src(`herdr-app/layouts/${l}.json`);
    assert.ok(json.includes('"mod": "tp-status"') && !json.includes('"mod": "workspace-status"'), l);
  }
  assert.match(src("herdr-app/install.sh"), /cp "\$src\/mods\/tp-brand\/brand\.js" "\$m\/brand\.js"/, "brand.js staged into tp-status");
  // PD-17a: the charter metadata type, through the shared type map.
  assert.match(statusSrc, /metadata\(div\(\)\.flex_none\(\)\.text_color\(role\(t, "secondary"\)\)\.child\(credit\), typeFor\(theme_\)\)/);
  const calls = [];
  const el = new Proxy({}, {get: (_, k) => (...a) => (calls.push([k, ...a]), el)});
  amw.metadata(el, amw.TYPE.papier);
  assert.deepEqual(calls, [["font_family", "Barlow Semi Condensed"], ["font_weight", 500], ["text_size", 13], ["line_height", "18px"]]);
});
