// Detached OS windows (mission 2026-12-18-attention-float, F10): launcher helpers of
// herdr-app/shared/amw.js and the detached layouts. Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, writeFileSync, mkdtempSync, chmodSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DETACHED, detachedHome, mainHomeOf, shWord, launcherArgs, launchWindow, isDetached, ATTENTION_MOD,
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
    "HERDR_APP_HOME='/h/x-amw-stats' herdr-app status >/dev/null 2>&1 || HERDR_APP_HOME='/h/x-amw-stats' setsid -f herdr-app </dev/null >/dev/null 2>&1"]]);
  assert.deepEqual(launcherArgs("main", "/h/x", ATTENTION_MOD), ["sh", ["-c",
    "HERDR_APP_HOME='/h/x' herdr-app do mod.open --name tp-attention </dev/null >/dev/null 2>&1"]]);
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

test("the launcher script itself: no second instance, a start when none runs, quoting holds", () => {
  const dir = mkdtempSync(join(tmpdir(), "amw-launch-"));
  const log = join(dir, "log");
  // A fake herdr-app: `status` succeeds when RUNNING=1; every call logs its home and arguments.
  writeFileSync(join(dir, "herdr-app"), `#!/bin/sh\necho "$HERDR_APP_HOME|$*" >> '${log}'\n[ "$1" = status ] && [ "$RUNNING" != 1 ] && exit 2\nexit 0\n`);
  chmodSync(join(dir, "herdr-app"), 0o755);
  const run = (args, running) => execFileSync(args[0], args[1], {env: {...process.env, PATH: dir + ":" + process.env.PATH, RUNNING: running}});
  const home = join(dir, "it's home-amw-attention");
  run(launcherArgs("detach", home, ATTENTION_MOD), "1");
  run(launcherArgs("detach", home, ATTENTION_MOD), "0");
  run(launcherArgs("main", join(dir, "main"), ATTENTION_MOD), "1");
  // setsid -f returns before its child writes: wait for the log line.
  for (let i = 0; i < 50 && readFileSync(log, "utf8").trim().split("\n").length < 4; i++) execFileSync("sleep", ["0.05"]);
  assert.deepEqual(readFileSync(log, "utf8").trim().split("\n").sort(), [
    home + "|", home + "|status", home + "|status", join(dir, "main") + "|do mod.open --name tp-attention",
  ].sort());
});

test("isDetached: only the explicit layout prop", () => {
  assert.equal(isDetached({detached: true}), true);
  for (const p of [null, undefined, {}, {detached: "true"}, {native: true}]) assert.equal(isDetached(p), false);
});

test("detached layouts: one block, the mod with {detached: true}, silent toasts", () => {
  for (const [mod, d] of Object.entries(DETACHED)) {
    const lay = JSON.parse(readFileSync(new URL("../herdr-app/detached/layouts/" + d.layout + ".json", import.meta.url), "utf8"));
    assert.equal(lay.toast, "tp-quiet");
    assert.deepEqual(lay.children.map(c => c.content), [{mod, props: {detached: true}}]);
  }
  const quiet = readFileSync(new URL("../herdr-app/detached/mods/tp-quiet/main.js", import.meta.url), "utf8");
  assert.match(quiet, /closeOverlay\(props\(\)\?\.overlay\)/);
});
