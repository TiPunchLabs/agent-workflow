import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme, props, shared} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, attentionLine, activeMission,
  followData, isNative, selectedMission, SELECTED_KEY} from "./amw.js";

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/** One line that never wraps: long text ends with an ellipsis instead of growing the block. */
function oneLine(value, size, color) {
  return line(value, size, color).min_w_0().truncate();
}

function button(label, id, action) {
  const t = theme();
  return div().id(id).px(9).py(4).text_size(12).bg(t.raised).truncate()
    .hover(s => s.bg(t.hover)).on_click(action).child(label);
}

/**
 * Space, roster, data root and the mission shown. Outside tipunch-native (no props.native) the
 * mission is the pilot's amw.mission and the load key includes it, as before S2. In tipunch-native
 * the load key is the root only and the mission is resolved at render by selectedMission().
 */
function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  const native = isNative(props());
  const pilotMission = r?.mission || "";
  return {space, r, native, root: r ? dataRoot(r, space) : "", mission: native ? "" : pilotMission, pilotMission};
}

/** "HH:MM" of an ISO time, else "". */
function clock(at) {
  const m = /T(\d\d:\d\d)/.exec(String(at || ""));
  return m ? m[1] : "";
}

export default class AttentionPanel extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); });
  }

  /** Load when the shown key changed (start, relabel, new root) or a watch saw a write. */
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

  /*
   * The block is 200 px high (layouts/tipunch-mission.json) and scrolls: a one-line summary,
   * the focused mission on one line, then one row per waiting item across every published
   * mission (focused first). Item text wraps so a long question stays readable in full;
   * the rows below are one scroll away, never dropped. Waiting = bin/aw attention_items()
   * for published items + amw.js liveWaiting() for live agents (R2), nothing decided here.
   */
  render(cx) {
    this.sync(cx);
    const t = theme();
    const {space, r, root, mission: loadId, native, pilotMission} = current();
    const state = this.state?.key === JSON.stringify([root, loadId]) ? this.state : null;
    const missionId = native ? selectedMission(shared(SELECTED_KEY), pilotMission, state?.data).id : loadId;
    const m = native ? activeMission(state?.data, missionId) : state?.mission;
    const ui = v_flex().size_full().bg(t.chrome).px(16).py(10).gap(4).overflow_y_scrollbar();
    if (!space) return ui.child(line("02 — ATTENTION", 12, t.muted)).child(line("Ouvrir un espace.", 13, t.muted));
    const view = attentionView(state?.data, missionId, r ? r.members : []);
    const header = h_flex().gap(10).items_center()
      .child(line("02 — ATTENTION", 12, t.muted).flex_none())
      .child(oneLine(state ? view.summary : "Lecture…", 13, view.items.length || view.outdated ? t.blocked : t.muted).flex_1());
    if (r?.pilot) header.child(button("OUVRIR LE PILOTE ↗", "open-pilot", () => run("agent.focus", {terminal: r.pilot.address})).flex_none());
    ui.child(header);
    if (state?.error) ui.child(oneLine(state.error, 12, t.blocked));
    if (m) {
      const meta = [m.status, m.version_under_review ? "version " + m.version_under_review.slice(0, 7) : ""].filter(Boolean);
      ui.child(oneLine("Mission suivie : " + (typeof m.title === "string" ? m.title : missionId) + (meta.length ? " · " + meta.join(" · ") : ""), 12, t.muted));
    } else if (!missionId) ui.child(oneLine("Aucune mission suivie : « bin/aw herdr focus <mission> ».", 12, t.muted));
    else if (state && !state.error) ui.child(oneLine("Mission suivie " + missionId + " absente de " + root + "/.amw-herdr.json (close ou non publiée).", 12, t.muted));
    view.items.forEach((i, n) => {
      const strong = i.kind === "decision" || i.kind === "dialog";
      const row = h_flex().id("att-" + n).gap(8).items_start().px(6).py(2).border(1).border_color(strong ? t.blocked : t.border)
        .child(line(i.label + (clock(i.at) ? " " + clock(i.at) : ""), 12, strong ? t.blocked : t.muted).flex_none())
        .child(line(attentionLine(i), 13, t.foreground).flex_1().min_w_0());
      const target = i.kind === "dialog" ? i.address : r?.pilot?.address;
      if (target) row.hover(s => s.bg(t.hover)).on_click(() => run("agent.focus", {terminal: target}));
      ui.child(row);
    });
    return ui;
  }
}
