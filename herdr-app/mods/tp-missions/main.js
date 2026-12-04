import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme, shared, setShared} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, missionList, followData,
  selectedMission, selectionValue, SELECTED_KEY, MISSION_STATUS_TEXT} from "./amw.js";

function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/*
 * 04 — MISSIONS (tipunch-native only): open missions grouped by project, from .amw-herdr.json.
 * A click selects the mission the panels show: setShared(amw.selected) — UI state only, never
 * a label, a file, the registry or a command (s2a-design §4).
 */
export default class Missions extends View {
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
    const {root} = current();
    guardedRefresh(this.guard, this.state, JSON.stringify([root, ""]),
      () => loadMission(readTextFile, root, ""),
      (state, c) => {
        if (JSON.stringify(state) === JSON.stringify(this.state)) return;
        this.state = state;
        (c || cx).notify();
      },
      fn => cx.spawn(fn));
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    const ui = v_flex().size_full().bg(t.chrome).px(12).py(10).gap(6).overflow_y_scrollbar();
    // gpui elements are added once: the heading row is built completely, then added (round 2:
    // adding the back link after ui.child(head) broke the view on the first click).
    const head = h_flex().gap(8).items_center().child(line("04 — MISSIONS", 12, t.foreground).font_semibold().flex_none());
    const {space, r, root} = current();
    if (!space) return ui.child(head).child(line("Sélectionner un espace.", 13, t.muted));
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    if (!state) return ui.child(head).child(line(root ? "Lecture…" : "Aucun pilote : pas de données.", 13, t.muted));
    if (state.error) return ui.child(head).child(line(state.error, 12, t.blocked));
    const pilotMission = r?.mission || "";
    const sel = selectedMission(shared(SELECTED_KEY), pilotMission, state.data);
    const list = missionList(state.data, sel.id, attentionView(state.data, sel.id, r ? r.members : []).items);
    // In the heading row, so selecting never shifts the list under the pointer.
    if (sel.source === "click") {
      head.child(div().flex_1()).child(div().id("back-to-pilot").flex_none().text_size(12).text_color(t.muted).hover(s => s.text_color(t.foreground)).cursor_pointer()
        .role("button").on_click(() => setShared(SELECTED_KEY, null)).accessibility_label("Revenir à la mission du pilote").child("↩ mission du pilote"));
    }
    ui.child(head);
    if (!list.groups.length) ui.child(line("Aucune mission ouverte.", 13, t.muted));
    for (const g of list.groups) {
      ui.child(line(g.project || "(sans projet)", 12, t.dim).mt(4));
      for (const m of g.missions) {
        const status = (MISSION_STATUS_TEXT[m.status] || m.status) + (m.decisions ? " · " + m.decisions + " décision" + (m.decisions > 1 ? "s" : "") : "");
        const row = v_flex().id("mission-" + m.id).px(8).py(4).gap(1).border_l(2)
          .border_color(m.selected ? t.foreground : t.chrome).bg(m.selected ? t.raised : t.chrome)
          .hover(s => s.bg(t.hover)).cursor_pointer().role("button")
          .accessibility_label("Afficher la mission " + m.title)
          .on_click(() => setShared(SELECTED_KEY, selectionValue(m.id, pilotMission)))
          .child(line(m.title, 13, m.selected ? t.foreground : t.muted).min_w_0().truncate())
          .child(h_flex().gap(6)
            .child(line(status, 11, m.status === "blocked" || m.waiting ? t.blocked : t.dim))
            .when(m.waiting, el => el.child(line("● attend", 11, t.blocked))));
        ui.child(row);
      }
    }
    if (list.idleProjects) ui.child(line(list.idleProjects + " autre" + (list.idleProjects > 1 ? "s" : "") + " projet" + (list.idleProjects > 1 ? "s" : "") + " embarqué" + (list.idleProjects > 1 ? "s" : "") + " sans mission ouverte", 11, t.dim).mt(4));
    return ui;
  }
}
