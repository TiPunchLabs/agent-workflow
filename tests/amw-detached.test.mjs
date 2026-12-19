// Detached OS windows (mission 2026-12-18-attention-float, F10): launcher helpers of
// herdr-app/shared/amw.js and the detached layouts. Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, writeFileSync, mkdtempSync, chmodSync, mkdirSync, existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DETACHED, LOOK_SYNC, detachedHome, mainHomeOf, shWord, launcherArgs, launchWindow, handoffToMain, isDetached, ATTENTION_MOD,
  STATS_MOD} from "../herdr-app/shared/amw.js";

const HOME = "/home/u/.config/herdr-app";

test("each detachable mod has its own home next to the main one, and back", () => {
  assert.deepEqual(Object.keys(DETACHED).sort(), [ATTENTION_MOD, STATS_MOD].sort());
  assert.equal(detachedHome(HOME, ATTENTION_MOD), HOME + "-amw-attention");
  assert.equal(detachedHome(HOME, STATS_MOD), HOME + "-amw-stats");
  for (const mod of Object.keys(DETACHED)) assert.equal(mainHomeOf(detachedHome(HOME, mod), mod), HOME);
  assert.equal(detachedHome(HOME, "tp-brand"), null);
  assert.equal(detachedHome("", ATTENTION_MOD), null);
  assert.equal(mainHomeOf(HOME, ATTENTION_MOD), null, "the main window is not a detached one");
  assert.equal(mainHomeOf(HOME + "-amw-stats", ATTENTION_MOD), null, "another mod's home");
  assert.equal(mainHomeOf("-amw-attention", ATTENTION_MOD), null);
});

test("launcherArgs: fixed sh -c shapes, quoted home, nothing for unknown kinds or mods", () => {
  assert.deepEqual(launcherArgs("detach", "/h/x-amw-stats", STATS_MOD), ["sh", ["-c",
    "M='/h/x' D='/h/x-amw-stats' L='amw-stats'; " + LOOK_SYNC + "; "
    + "HERDR_APP_HOME='/h/x-amw-stats' herdr-app status >/dev/null 2>&1 || { printf '{\"last_run\": \"%s\", \"presented\": []}\\n'"
    + " \"$(herdr-app --version | cut -d' ' -f2)\" > '/h/x-amw-stats/update-notes.json'"
    + " && HERDR_APP_HOME='/h/x-amw-stats' setsid -f herdr-app </dev/null >/dev/null 2>&1; }"]]);
  assert.deepEqual(launcherArgs("main", "/h/x", ATTENTION_MOD), ["sh", ["-c",
    "HERDR_APP_HOME='/h/x' herdr-app status </dev/null 2>/dev/null | tr -d ' \\n' | grep -q '\"overlays\":\\[[^]]*\"tp-attention\"'"
    + " || HERDR_APP_HOME='/h/x' herdr-app do mod.open --name tp-attention </dev/null >/dev/null 2>&1"]]);
  assert.equal(launcherArgs("rm", "/h/x", ATTENTION_MOD), null);
  assert.equal(launcherArgs("main", "/h/x", "tp-brand"), null);
  assert.equal(launcherArgs("main", "", ATTENTION_MOD), null);
  assert.equal(launcherArgs("main", null, ATTENTION_MOD), null);
  assert.equal(shWord("/a b/it's"), "'/a b/it'\\''s'");
});

test("launchWindow: detach from the main home, main from the detached home, nothing from the wrong one", async () => {
  const calls = [];
  const host = home => ({appHome: () => home, exec: (...a) => { calls.push(a); return Promise.resolve({code: 0}); }});
  await launchWindow(host(HOME), "detach", ATTENTION_MOD);
  await launchWindow(host(HOME + "-amw-attention"), "main", ATTENTION_MOD);
  assert.equal(await launchWindow(host(HOME), "main", ATTENTION_MOD), null, "main window: no main launch");
  assert.equal(await launchWindow(host(HOME + "-amw-stats"), "main", ATTENTION_MOD), null);
  assert.deepEqual(calls, [
    [...launcherArgs("detach", HOME + "-amw-attention", ATTENTION_MOD), {timeout: 10000}],
    [...launcherArgs("main", HOME, ATTENTION_MOD), {timeout: 10000}],
  ]);
});

/**
 * A fake herdr-app on PATH: `status` fails unless RUNNING=1 and lists OPEN (a mod name) as an open
 * overlay, in the app's multi-line JSON; every call logs "<home>|<args>". Returns run(args, env) →
 * exit code, and the log reader.
 */
function fakeApp() {
  const dir = mkdtempSync(join(tmpdir(), "amw-launch-"));
  const log = join(dir, "log");
  writeFileSync(log, "");
  writeFileSync(join(dir, "herdr-app"), `#!/bin/sh
echo "$HERDR_APP_HOME|$*" >> '${log}'
if [ "$1" = status ]; then
  [ "$RUNNING" = 1 ] || exit 2
  printf '{\\n  "layout": "tipunch-native",\\n  "overlays": [\\n    "frame-welcome"%s\\n  ],\\n  "errors": []\\n}\\n' "\${OPEN:+,
    \\"$OPEN\\"}"
fi
[ "$1" = --version ] && echo "herdr-app 9.9.9"
[ "$1" = do ] && [ "$RUNNING" != 1 ] && exit 3
exit 0
`);
  chmodSync(join(dir, "herdr-app"), 0o755);
  const run = (args, env) => {
    try {
      execFileSync(args[0], args[1], {env: {...process.env, PATH: dir + ":" + process.env.PATH, RUNNING: "1", OPEN: "", ...env}});
      return 0;
    } catch (e) {
      return e.status;
    }
  };
  const lines = (n = 0) => {
    for (let i = 0; i < 50 && readFileSync(log, "utf8").trim().split("\n").filter(Boolean).length < n; i++) execFileSync("sleep", ["0.05"]);
    return readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  };
  return {dir, run, lines};
}

test("the detach script: no second instance, a start when none runs, notes seen, quoting holds", () => {
  const {dir, run, lines} = fakeApp();
  const home = join(dir, "it's home-amw-attention");
  mkdirSync(home);
  assert.equal(run(launcherArgs("detach", home, ATTENTION_MOD), {RUNNING: "1"}), 0);
  assert.equal(existsSync(join(home, "update-notes.json")), false, "running: nothing written");
  assert.equal(run(launcherArgs("detach", home, ATTENTION_MOD), {RUNNING: "0"}), 0);
  // setsid -f returns before its child writes: wait for the log line.
  assert.deepEqual(lines(4).sort(), [home + "|", home + "|status", home + "|status", "|--version"].sort());
  assert.deepEqual(JSON.parse(readFileSync(join(home, "update-notes.json"), "utf8")), {last_run: "9.9.9", presented: []});
  // A home install.sh never made: nothing starts.
  const {run: run2, lines: lines2} = fakeApp();
  assert.notEqual(run2(launcherArgs("detach", join(dir, "absent-amw-attention"), ATTENTION_MOD), {RUNNING: "0"}), 0);
  assert.deepEqual(lines2(), [join(dir, "absent-amw-attention") + "|status", "|--version"]);
});

test("review 1 F1: the main script opens the dialog only when it is closed, both mods; failure is non-zero", () => {
  for (const mod of [ATTENTION_MOD, STATS_MOD]) {
    const {dir, run, lines} = fakeApp();
    const main = join(dir, "main");
    const args = launcherArgs("main", main, mod);
    // Initially open: no mod.open (it would toggle the dialog closed), success.
    assert.equal(run(args, {OPEN: mod}), 0, mod + " open");
    assert.deepEqual(lines(), [main + "|status"]);
    // Another overlay of the other mod open: still opens this one.
    const other = mod === ATTENTION_MOD ? STATS_MOD : ATTENTION_MOD;
    assert.equal(run(args, {OPEN: other}), 0);
    // Initially closed: one mod.open, success.
    assert.equal(run(args, {}), 0, mod + " closed");
    assert.deepEqual(lines().slice(1), [main + "|status", main + "|do mod.open --name " + mod, main + "|status", main + "|do mod.open --name " + mod]);
    // Main window gone: non-zero, so the detached window stays.
    assert.notEqual(run(args, {RUNNING: "0"}), 0);
  }
});

test("handoffToMain: true only on exit 0 of the main script; rejection and no main home are false", async () => {
  const host = (home, result) => ({appHome: () => home, exec: () => result});
  assert.equal(await handoffToMain(host(HOME + "-amw-stats", Promise.resolve({code: 0})), STATS_MOD), true);
  assert.equal(await handoffToMain(host(HOME + "-amw-stats", Promise.resolve({code: 1})), STATS_MOD), false);
  assert.equal(await handoffToMain(host(HOME + "-amw-stats", Promise.reject(new Error("timeout"))), STATS_MOD), false);
  assert.equal(await handoffToMain(host(HOME, Promise.resolve({code: 0})), STATS_MOD), false, "not a detached home");
});

test("isDetached: only the explicit layout prop", () => {
  assert.equal(isDetached({detached: true}), true);
  for (const p of [null, undefined, {}, {detached: "true"}, {native: true}]) assert.equal(isDetached(p), false);
});

test("detached layouts: a draggable title bar, then the mod with {detached: true}; silent toasts", () => {
  for (const [mod, d] of Object.entries(DETACHED)) {
    const lay = JSON.parse(readFileSync(new URL("../herdr-app/detached/layouts/" + d.layout + ".json", import.meta.url), "utf8"));
    assert.equal(lay.toast, "tp-quiet");
    assert.equal(lay.titlebar, "none");
    assert.deepEqual(lay.children.map(c => c.content.mod), ["tp-detached-bar", mod]);
    assert.equal(lay.children[0].window_drag, true);
    assert.deepEqual(lay.children[1].content.props, {detached: true});
  }
  const bar = readFileSync(new URL("../herdr-app/detached/mods/tp-detached-bar/main.js", import.meta.url), "utf8");
  assert.deepEqual([...bar.matchAll(/"(window\.\w+)"/g)].map(m => m[1]), ["window.minimize", "window.maximize", "window.close"]);
  assert.match(bar, /on_mouse_down\("left", \(_e, cx\) => cx\.stop_propagation\(\)\)/);
  const quiet = readFileSync(new URL("../herdr-app/detached/mods/tp-quiet/main.js", import.meta.url), "utf8");
  assert.match(quiet, /closeOverlay\(props\(\)\?\.overlay\)/);
});

/** A main home and its detached Attention home, as install.sh and the app leave them. */
function homes(dir, {appearance, layout = "tipunch-native", pick, detachedPick} = {}) {
  const main = join(dir, "main"), det = main + "-amw-attention";
  mkdirSync(join(main, "layouts", ".state"), {recursive: true});
  mkdirSync(join(det, "layouts"), {recursive: true});
  writeFileSync(join(main, "settings.json"), JSON.stringify(appearance === undefined ? {zoom: 1} : {zoom: 1, appearance}));
  writeFileSync(join(main, "shared.json"), JSON.stringify({layout}));
  if (pick !== undefined) writeFileSync(join(main, "layouts", ".state", layout + ".json"), JSON.stringify({file: {id: "root"}, theme: pick}));
  writeFileSync(join(det, "settings.json"), JSON.stringify({sounds: {enabled: false}, updates: "off", appearance: "light"}));
  if (detachedPick) {
    mkdirSync(join(det, "layouts", ".state"));
    writeFileSync(join(det, "layouts", ".state", "amw-attention.json"), JSON.stringify({file: {id: "root"}, nodes: {}, theme: detachedPick}));
  }
  const read = rel => JSON.parse(readFileSync(join(det, rel), "utf8"));
  return {main, det, read};
}

test("PD-12: detach copies the main window's appearance and AMW theme pick into the detached home", () => {
  const {dir, run} = fakeApp();
  const h = homes(dir, {appearance: "dark", pick: {light: "papier-light", dark: "tipunch-ink"}});
  assert.equal(run(launcherArgs("detach", h.det, ATTENTION_MOD), {RUNNING: "1"}), 0);
  assert.deepEqual(h.read("settings.json"), {sounds: {enabled: false}, updates: "off", appearance: "dark"}, "other keys kept");
  assert.deepEqual(h.read("layouts/.state/amw-attention.json"), {theme: {light: "papier-light", dark: "tipunch-ink"}});
});

test("PD-12: no appearance and no pick in the main home remove them from the detached home, other keys kept", () => {
  const {dir, run} = fakeApp();
  const h = homes(dir, {detachedPick: {light: "papier-light", dark: "tipunch-ink"}});
  assert.equal(run(launcherArgs("detach", h.det, ATTENTION_MOD), {RUNNING: "1"}), 0);
  assert.deepEqual(h.read("settings.json"), {sounds: {enabled: false}, updates: "off"});
  assert.deepEqual(h.read("layouts/.state/amw-attention.json"), {file: {id: "root"}, nodes: {}});
});

test("PD-12: a non-AMW main layout, an odd appearance or unreadable files change nothing, and the start goes on", () => {
  const {dir, run, lines} = fakeApp();
  const pick = {light: "papier-light", dark: "papier-dark"};
  const h = homes(dir, {appearance: "dark", layout: "win98", pick: {dark: "ink"}, detachedPick: pick});
  assert.equal(run(launcherArgs("detach", h.det, ATTENTION_MOD), {RUNNING: "1"}), 0);
  assert.deepEqual(h.read("layouts/.state/amw-attention.json").theme, pick, "another layout's pick is not copied");
  writeFileSync(join(h.main, "settings.json"), JSON.stringify({appearance: "$(touch /tmp/x)"}));
  writeFileSync(join(h.main, "shared.json"), "{ not json");
  assert.equal(run(launcherArgs("detach", h.det, ATTENTION_MOD), {RUNNING: "0"}), 0);
  assert.equal(h.read("settings.json").appearance, "dark", "an unknown appearance value is not copied");
  assert.deepEqual(h.read("layouts/.state/amw-attention.json").theme, pick);
  assert.ok(lines(4).includes(h.det + "|"), "the window still starts");
});
