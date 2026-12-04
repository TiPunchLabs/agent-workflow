import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, nextCommand, theme, props, shared} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, criteriaOverview, criteriaRatio,
  followData, isNative, selectedMission, SELECTED_KEY} from "./amw.js";

const BAR_WIDTH = 72;

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/** A two-state choice: the selected option is raised, the other one muted. */
function choice(label, id, selected, action) {
  const t = theme();
  return div().id(id).px(9).py(4).text_size(12).border(1).border_color(selected ? t.foreground : t.border)
    .bg(selected ? t.raised : t.chrome).text_color(selected ? t.foreground : t.muted)
    .hover(s => s.bg(t.hover)).on_click(action).child(label);
}

/** Sign and colour of a criterion status. */
function mark(status, t) {
  return status === "passed" ? ["✓", t.done] : status === "failed" ? ["×", t.blocked] : ["○", t.muted];
}

/** Passed / failed / remaining share of a mission's criteria, as a thin bar. */
function progress(counts, t) {
  const px = n => Math.round(BAR_WIDTH * n / counts.total);
  const passed = px(counts.passed), failed = px(counts.failed);
  return h_flex().flex_none().w(BAR_WIDTH).h(4).bg(t.border)
    .child(div().h(4).w(passed).bg(t.done))
    .child(div().h(4).w(failed).bg(t.blocked));
}

/** A stored panel choice, or `fallback` when storage is empty or unavailable. */
function stored(key, fallback) {
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
}

/** As in tp-decision: tipunch-native loads by root and resolves the selected mission at render. */
function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  const native = isNative(props());
  const pilotMission = r?.mission || "";
  return {space, native, root: r ? dataRoot(r, space) : "", mission: native ? "" : pilotMission, pilotMission};
}

export default class EvidencePanel extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.filter = "todo";
    if (host.checking?.()) return;
    this.filter = stored("filter", "todo") === "all" ? "all" : "todo";
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-evidence");
    // tp-evidence.filter (keys.json, `herdr-app do`) switches like the buttons. The lifetime wrapper
    // only releases this script loop on close; the host-side nextCommand() wait itself is still
    // reported "stranded" on reload, layout switch and close (AC-29 under D4, report §E R1).
    cx.spawn(async cx => {
      for (;;) {
        const command = await this.life.wait(nextCommand(), null);
        if (this.life.dead) return;
        if (command === "filter") this.setFilter(this.filter === "todo" ? "all" : "todo", cx);
      }
    });
  }

  /** Releases every pending wait of this copy (AC-29). */
  async close() {
    this.life?.end();
  }

  /** Load when the shown key changed (start, relabel, new root) or the poll saw a change. */
  sync(cx) {
    const {root, mission} = current();
    if (!cx || (!this.dirty && this.state?.key === JSON.stringify([root, mission || ""]))) return;
    this.dirty = false;
    this.refresh(cx);
  }

  refresh(cx) {
    const {root, mission} = current();
    guardedRefresh(this.guard, this.state, JSON.stringify([root, mission]),
      () => loadMission(readTextFile, root, mission),
      (state, c) => {
        if (JSON.stringify(state) === JSON.stringify(this.state)) return;
        this.state = state;
        (c || cx).notify();
      },
      fn => cx.spawn(fn));
  }

  /** Change the filter ("todo" | "all") and remember it. */
  setFilter(value, cx) {
    this.filter = value;
    try { localStorage.setItem("filter", value); } catch { /* the choice just lasts until the next start */ }
    cx.notify();
  }

  /** Every published mission with its criteria; counting and order come from criteriaOverview(). */
  overview(ui, t, data, missionId) {
    const todo = this.filter === "todo";
    const view = criteriaOverview(data, missionId, todo);
    const native = isNative(props());
    // Native: the summary is routine (muted); lime stays on failed criteria (visual review 1 F1).
    ui.child(line(view.summary, 13, native ? t.muted : view.totals.failed ? t.blocked : t.foreground));
    ui.child(h_flex().gap(6)
      .child(choice("À faire", "filter-todo", todo, (_e, cx) => this.setFilter("todo", cx)))
      .child(choice("Tout", "filter-all", !todo, (_e, cx) => this.setFilter("all", cx))));
    for (const g of view.groups) {
      const name = [g.project, g.title].filter(Boolean).join(" · ");
      if (!g.counts.total) {
        ui.child(line(name + " — aucun critère publié" + (g.onHold ? " · en pause" : ""), 12, t.muted));
        continue;
      }
      const meta = [criteriaRatio(g.counts), g.focused ? (native ? "sélectionnée" : "suivie") : "", g.onHold ? "en pause" : ""].filter(Boolean).join(" · ");
      // Native: only the selected mission is framed; the others are plain rows (visual review 1 F8).
      const box = native && !g.focused
        ? v_flex().px(8).py(6).gap(4).border_t(1).border_color(t.border)
        : v_flex().p(8).gap(4).border(1).border_color(g.focused ? (native ? t.accent : t.foreground) : t.border);
      // Every group keeps its heading and progress, framed or not (review 2 F4).
      box.child(line(name, 13, g.onHold ? t.muted : t.foreground))
        .child(h_flex().gap(8).items_center().child(progress(g.counts, t)).child(line(meta, 12, t.muted)));
      for (const c of g.shown) {
        const [sign, color] = mark(c.status, t);
        box.child(line(sign + "  " + (c.id ? c.id + " " : "") + c.label, 13, g.onHold ? t.muted : color));
      }
      ui.child(box);
    }
    return ui;
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    const {space, root, mission: loadId, native, pilotMission} = current();
    const state = this.state?.key === JSON.stringify([root, loadId]) ? this.state : null;
    const missionId = native ? selectedMission(shared(SELECTED_KEY), pilotMission, state?.data).id : loadId;
    const ui = v_flex().size_full().bg(t.chrome).p(16).gap(7).overflow_y_scrollbar();
    ui.child(line("03 — VALIDATION", 12, t.foreground));
    if (!space) return ui.child("Ouvrir un espace projet.");
    if (!state) return ui.child(line("Lecture du dossier de mission…", 13, t.muted));
    if (state.error) ui.child(line(state.error, 13, t.blocked));
    return this.overview(ui, t, state.data, missionId);
  }
}
