import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, panes, focused, readTextFile, run, theme, settings, shared, setShared, home, layout} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, activeMission, followData, selectedMission,
  nativeContext, nativeContextLine, nativeContextRows, SELECTED_KEY, MISSION_STATUS_TEXT, typeFor, typeset, control,
  COLLAPSED_KEY, collapsedOf, toggleCollapsed, contextSize, resizeStep, sectionHead} from "./amw.js";

function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

/** The folder the shipped files/changes mods show, resolved exactly as their location() does. */
function nativeFolder(space) {
  const f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return {folder: pane?.cwd || f?.cwd || space?.folder || "", on};
}

/** One row that keeps its height (the block is fixed: rows must not be squeezed onto each other). */
function line(value, size, color) {
  return div().flex_none().text_size(size).text_color(color).child(value);
}

/*
 * 05 — CONTEXTE (tipunch-native, above the context stack so it stays visible over Files and
 * Changes): the selected mission, the folder the native tabs show, and whether it is the
 * mission's folder (nativeContext). On a mismatch it offers « Voir l'exécuteur » (agent.focus on
 * the mission's worker, from amw.mission labels), which makes Files/Changes follow its worktree.
 */
export default class Context extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-context");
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

  /** Sizes the 05 block to its state (layout.resize is a UI click): its heading when collapsed, else its fixed height. */
  fit(type) {
    const step = resizeStep(layout(), "context-head", contextSize(shared(COLLAPSED_KEY), type), this.sizeGuard, shared("layout"));
    this.sizeGuard = step.guard;
    if (step.args) run("layout.resize", step.args);
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    const type = typeFor(settings().theme);
    const collapsed = collapsedOf(shared(COLLAPSED_KEY), "context-head");
    // Out of render: the state comes from a click or a restart, not from a host event.
    cx?.spawn(async () => this.fit(type));
    // Papier: 5/2 px instead of 8/3 so the 146 px block keeps the executor buttons whole under the taller
    // Anton heading (R1 captures: the row lost 4 px); historical spacing unchanged.
    const ui = typeset(v_flex().size_full().bg(t.chrome).px(14).py(type ? 5 : 8).gap(type ? 2 : 3).overflow_y_scrollbar(), type, "body");
    const {space, r, root} = current();
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const sel = selectedMission(shared(SELECTED_KEY), r?.mission || "", data);
    const m = activeMission(data, sel.id);
    // The heading line (project · status · suivie/sélection) is also the collapsed summary (H5).
    const summary = m ? {text: [m.project, MISSION_STATUS_TEXT[m.status] || m.status, sel.source === "click" ? "sélection" : "suivie"].filter(Boolean).join(" · "), color: t.dim} : null;
    const head = sectionHead({div, h_flex}, t, type, {id: "context-head", collapsed, summary, always: true, bold: false,
      onToggle: () => setShared(COLLAPSED_KEY, toggleCollapsed(shared(COLLAPSED_KEY), "context-head"))});
    // Collapsed: same padding as 04/01 (collapsedPx), heading line only; the stack below takes the height.
    if (collapsed) return typeset(v_flex().size_full().bg(t.chrome).px(14).py(10), type, "body").child(head);
    ui.child(head);
    const title = m ? (typeof m.title === "string" ? m.title : sel.id) : state?.error || sel.id || "";
    if (title) ui.child(line(title, 13, m ? t.foreground : t.muted).min_w_0().truncate());
    if (!space) return ui;
    const c = nativeContext(nativeFolder(space), sel.id, data, r ? r.members : []);
    const rows = nativeContextRows(c, home());
    // Routine state, not an owner action: white when Files/Changes differ, muted otherwise (visual review 1 F1).
    ui.child(line(rows.headline, 12, rows.warn ? t.foreground : t.muted).min_w_0().truncate()
      .accessibility_label(nativeContextLine(c)).tooltip(nativeContextLine(c)));
    ui.child(typeset(line(rows.shown, 11, t.dim), type, "code").min_w_0().truncate().tooltip(c.folder || ""));
    if (rows.expected) ui.child(typeset(line(rows.expected, 11, t.dim), type, "code").min_w_0().truncate().tooltip(c.expected));
    if (c.state === "mismatch" && c.executors.length) {
      const row = h_flex().flex_none().gap(6).mt(2);
      for (const e of c.executors) {
        row.child(control(div(), t, type).id("see-" + e.address).px(8).py(2).text_size(12).bg(t.raised).hover(s => s.bg(t.hover))
          .cursor_pointer().role("button").accessibility_label("Voir l'exécuteur " + e.name + " (" + e.address + ")")
          .on_click(() => run("agent.focus", {terminal: e.address})).tooltip(e.name + " · " + e.address).child((c.executors.length > 1 ? "Voir " + e.name : "Voir l'exécuteur") + " ↗"));
      }
      ui.child(row);
    }
    return ui;
  }
}
