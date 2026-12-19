import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme, settings, shared, setShared, layout, run} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, missionList, followData,
  role, typeFor, typeset, needsDecision, control,
  selectedMission, selectionValue, SELECTED_KEY, MISSION_STATUS_TEXT, panelTitle, PANEL_TITLE} from "./amw.js";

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
// 04 block height = list height + heading and padding, between these bounds (px).
const FIT_MIN = 120, FIT_MAX = 420, FIT_CHROME = 44;

/** Finds a layout node by id. */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Missions extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-missions");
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

  /**
   * Sizes the 04 block to its list (visual review 1 F6): the rest of the column goes to 01 — Équipe.
   * Runs from the list's on_size_change, a host event (layout.resize is a UI click, no data).
   */
  fit(height) {
    // Papier: the heading is PANEL_TITLE.line tall instead of the 16 px of the 12 px heading.
    const chrome = FIT_CHROME + (typeFor(settings().theme) ? PANEL_TITLE.line - 16 : 0);
    const want = Math.max(FIT_MIN, Math.min(FIT_MAX, Math.round(height) + chrome));
    const px = find(layout(), "missions")?.size?.px;
    if (typeof px === "number" && Math.abs(px - want) <= 4) return;
    run("layout.resize", {id: "missions", px: want});
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    const type = typeFor(settings().theme);
    // Heading outside the scroll area so it never scrolls under Spaces (visual review 1 F7).
    const ui = typeset(v_flex().size_full().bg(t.chrome).px(12).py(10).gap(6), type, "body");
    // gpui elements are added once: the heading row is built completely, then added (round 2:
    // adding the back link after ui.child(head) broke the view on the first click).
    const head = h_flex().flex_none().gap(8).items_center().child(panelTitle(typeset(line("04 — MISSIONS", 12, t.foreground).font_semibold(), type, "group"), type).flex_none());
    const {space, r, root} = current();
    if (!space) return ui.child(head).child(line("Sélectionner un espace.", 13, t.muted));
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    if (!state) return ui.child(head).child(line(root ? "Lecture…" : "Aucun pilote : pas de données.", 13, t.muted));
    if (state.error) return ui.child(head).child(line(state.error, 12, role(t, "danger")));
    const pilotMission = r?.mission || "";
    const sel = selectedMission(shared(SELECTED_KEY), pilotMission, state.data);
    const items = attentionView(state.data, sel.id, r ? r.members : []).items;
    const list = missionList(state.data, sel.id, items);
    // In the heading row, so selecting never shifts the list under the pointer.
    if (sel.source === "click") {
      head.child(div().flex_1()).child(control(div(), t, type).id("back-to-pilot").flex_none().text_size(12).text_color(t.muted).hover(s => s.text_color(t.foreground)).cursor_pointer()
        .role("button").on_click(() => setShared(SELECTED_KEY, null)).accessibility_label("Revenir à la mission du pilote").child("← pilote"));
    }
    ui.child(head);
    const content = v_flex().id("missions-list").gap(6).on_size_change(size => this.fit(size.height));
    if (!list.groups.length) content.child(line("Aucune mission ouverte.", 13, t.muted));
    for (const g of list.groups) {
      content.child(line(g.project || "(sans projet)", 12, t.dim).mt(4));
      for (const m of g.missions) {
        // One count per line: the marker « ● N en attente » (same count as the header) replaces « N décision(s) ».
        const status = (MISSION_STATUS_TEXT[m.status] || m.status) + (m.decisions && !m.waiting ? " · " + m.decisions + " décision" + (m.decisions > 1 ? "s" : "") : "");
        // Lime only for what needs the owner (visual review 1 F1): the selection bar, « bloquée », « attend ».
        const row = control(v_flex(), t, type).id("mission-" + m.id).px(8).py(4).gap(1).border_l(2)
          .border_color(m.selected ? role(t, "link") : t.chrome).bg(m.selected ? (type ? t.selected : t.raised) : t.chrome)
          .hover(s => s.bg(t.hover)).cursor_pointer().role("button")
          .accessibility_label("Afficher la mission " + m.title)
          .on_click(() => setShared(SELECTED_KEY, selectionValue(m.id, pilotMission)))
          .child(line(m.title, 13, m.selected ? t.foreground : t.muted).min_w_0().truncate())
          .child(h_flex().gap(6)
            .child(line(status, 11, m.status === "blocked" ? role(t, "attentionText") : t.dim))
            // PD-9 (Papier): orange ink only when a decision-kind item waits; pilot messages alone in secondary.
            .when(m.waiting, el => el.child(line("● " + m.waitingCount + " en attente", 11,
              type && !needsDecision(items.filter(i => i.mission === m.id)) ? t.muted : role(t, "attentionText")))));
        content.child(row);
      }
    }
    if (list.idleProjects) content.child(line(list.idleProjects + " autre" + (list.idleProjects > 1 ? "s" : "") + " projet" + (list.idleProjects > 1 ? "s" : "") + " embarqué" + (list.idleProjects > 1 ? "s" : "") + " sans mission ouverte", 11, t.dim).mt(4));
    return ui.child(div().id("missions-scroll").flex_1().min_h_0().overflow_y_scrollbar().child(content));
  }
}
