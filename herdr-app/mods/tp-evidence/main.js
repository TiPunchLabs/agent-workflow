import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, nextCommand, theme} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, journalTail, criteriaOverview, criteriaRatio} from "./amw.js";

const JOURNAL_LINES = 60;
const BAR_WIDTH = 72;

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

function button(label, id, action) {
  const t = theme();
  return div().id(id).px(9).py(5).bg(t.raised)
    .hover(s => s.bg(t.hover)).on_click(action).child(label);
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

function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, root: r ? dataRoot(r, space) : "", mission: r?.mission || ""};
}

export default class EvidencePanel extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.showAudit = true;
    this.view = "all";
    this.filter = "todo";
    if (host.checking?.()) return;
    this.view = stored("view", "all") === "mission" ? "mission" : "all";
    this.filter = stored("filter", "todo") === "all" ? "all" : "todo";
    // tp-evidence.view / tp-evidence.filter (keys.json, `herdr-app do`) switch like the buttons.
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        if (c === "view") this.set("view", this.view === "all" ? "mission" : "all", cx);
        else if (c === "filter") this.set("filter", this.filter === "todo" ? "all" : "todo", cx);
      }
    });
    this.refresh(cx);
    cx.timer.every(3000, cx => {
      if (host.window?.()?.visible !== false) this.refresh(cx);
    });
  }

  refresh(cx) {
    const {root, mission} = current();
    guardedRefresh(this.guard, this.state, JSON.stringify([root, mission]),
      () => loadMission(readTextFile, root, mission, true),
      (state, c) => {
        if (JSON.stringify(state) === JSON.stringify(this.state)) return;
        this.state = state;
        (c || cx).notify();
      },
      fn => cx.spawn(fn));
  }

  /** Change the view ("all" | "mission") or the filter ("todo" | "all") and remember it. */
  set(key, value, cx) {
    this[key] = value;
    try { localStorage.setItem(key, value); } catch { /* the choice just lasts until the next start */ }
    cx.notify();
  }

  /** Every published mission with its criteria; counting and order come from criteriaOverview(). */
  overview(ui, t, data, missionId) {
    const todo = this.filter === "todo";
    const view = criteriaOverview(data, missionId, todo);
    ui.child(line(view.summary, 13, view.totals.failed ? t.blocked : t.foreground));
    ui.child(h_flex().gap(6)
      .child(choice("À faire", "filter-todo", todo, (_e, cx) => this.set("filter", "todo", cx)))
      .child(choice("Tout", "filter-all", !todo, (_e, cx) => this.set("filter", "all", cx))));
    for (const g of view.groups) {
      const name = [g.project, g.title].filter(Boolean).join(" · ");
      if (!g.counts.total) {
        ui.child(line(name + " — aucun critère publié" + (g.onHold ? " · en pause" : ""), 12, t.muted));
        continue;
      }
      const meta = [criteriaRatio(g.counts), g.focused ? "suivie" : "", g.onHold ? "en pause" : ""].filter(Boolean).join(" · ");
      const box = v_flex().p(8).gap(4).border(1).border_color(g.focused ? t.foreground : t.border)
        .child(line(name, 13, g.onHold ? t.muted : t.foreground))
        .child(h_flex().gap(8).items_center().child(progress(g.counts, t)).child(line(meta, 12, t.muted)));
      for (const c of g.shown) {
        const [sign, color] = mark(c.status, t);
        box.child(line(sign + "  " + (c.id ? c.id + " " : "") + c.label, 13, g.onHold ? t.muted : color));
      }
      ui.child(box);
    }
    return ui;
  }

  render() {
    const t = theme();
    const {space, root, mission: missionId} = current();
    const state = this.state?.key === JSON.stringify([root, missionId]) ? this.state : null;
    const ui = v_flex().size_full().bg(t.chrome).p(16).gap(7).overflow_y_scrollbar();
    ui.child(line("03 — VALIDATION", 12, t.foreground));
    if (!space) return ui.child("Ouvrir un espace projet.");
    const all = this.view === "all";
    ui.child(h_flex().gap(6)
      .child(choice("Toutes les missions", "view-all", all, (_e, cx) => this.set("view", "all", cx)))
      .child(choice("Mission suivie", "view-mission", !all, (_e, cx) => this.set("view", "mission", cx))));
    if (!state) return ui.child(line("Lecture du dossier de mission…", 13, t.muted));
    if (state.error) ui.child(line(state.error, 13, t.blocked));
    if (all) return this.overview(ui, t, state.data, missionId);
    const m = state.mission;
    ui.child(line("Critères de réussite", 18, t.foreground));
    const criteria = Array.isArray(m?.criteria) ? m.criteria.filter(c => typeof c?.label === "string") : [];
    if (!m) ui.child(line("Aucune mission active.", 13, t.muted));
    else if (!criteria.length) ui.child(line("Aucun critère publié : le pilote les ajoute au registre ([[missions.criteria]]) puis lance bin/aw check.", 13, t.muted));
    for (const c of criteria) {
      const [sign, color] = mark(c.status, t);
      const box = v_flex().p(8).gap(4).border(1).border_color(t.border)
        .child(line(sign + "  " + (c.id ? c.id + " " : "") + c.label, 15, color));
      if (typeof c.evidence === "string" && c.evidence) box.child(line(c.evidence, 12, t.muted));
      ui.child(box);
    }
    if (state.audit != null) {
      ui.child(button(this.showAudit ? "Masquer le journal" : "Lire le journal de mission",
        "audit-toggle", (_e, cx) => { this.showAudit = !this.showAudit; cx.notify(); }));
      if (this.showAudit) ui.child(line(journalTail(state.audit, JOURNAL_LINES), 12, t.foreground));
    } else if (m) ui.child(line("Journal de mission indisponible (" + (m.audit || "AUDIT.md") + ").", 13, t.muted));
    return ui;
  }
}
