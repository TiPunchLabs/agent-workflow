// Runs tp-evidence's Validation renderer under node with recording host stubs (tests/stubs/):
// every mission group with criteria must keep its heading and ratio, framed or not (review 2 F4).
import test from "node:test";
import assert from "node:assert/strict";
import {register} from "node:module";
import {readFileSync} from "node:fs";

register("./stubs/host-loader.mjs", import.meta.url);
const stubs = await import("./stubs/host-stubs.mjs");
const {default: EvidencePanel} = await import("../herdr-app/mods/tp-evidence/main.js");

const base = JSON.parse(readFileSync(new URL("./fixtures/amw-herdr-s2.json", import.meta.url), "utf8"));
// Put one mission with criteria on hold, so the on-hold branch is covered too.
const data = structuredClone(base);
data.missions["homelab/2026-12-01-fx-scout"].status = "on_hold";

function rendered(missionId, filter, native = true) {
  stubs.state.props = {native};
  const panel = new EvidencePanel();
  panel.filter = filter;
  return stubs.texts(panel.overview(stubs.div(), stubs.theme(), data, missionId));
}

const SELECTED = "contes-creole/2026-12-02-fx-veillee";
for (const native of [true, false]) {
  for (const [label, id] of [["selected", SELECTED], ["no selection", ""]]) {
    for (const filter of ["todo", "all"]) {
      test(`Validation keeps every group heading (${native ? "native" : "classic"}, ${label}, ${filter})`, () => {
        const out = rendered(id, filter, native);
        for (const [mid, m] of Object.entries(data.missions)) {
          const name = [m.project, m.title || mid].filter(Boolean).join(" · ");
          if (!m.criteria?.length) {
            assert.ok(out.some(s => s.startsWith(name + " — aucun critère publié")), name);
            continue;
          }
          const at = out.indexOf(name);
          assert.ok(at >= 0, "heading missing for " + mid);
          assert.match(out[at + 1], /^\d+\/\d+ OK/, "ratio missing for " + mid);
          if (id === mid) assert.match(out[at + 1], native ? /sélectionnée/ : /suivie/);
          if (m.status === "on_hold") assert.match(out[at + 1], /en pause/);
        }
      });
    }
  }
}
