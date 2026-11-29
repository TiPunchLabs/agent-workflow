import {View, div} from "gpui-kit";
import {v_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, staleState, journalTail} from "./amw.js";

const JOURNAL_LINES = 60;

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

function button(label, id, action) {
  const t = theme();
  return div().id(id).px(9).py(5).bg(t.raised)
    .hover(s => s.bg(t.hover)).on_click(action).child(label);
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
    if (host.checking?.()) return;
    this.refresh(cx);
    cx.timer.every(3000, cx => {
      if (host.window?.()?.visible !== false) this.refresh(cx);
    });
  }

  refresh(cx) {
    const {root, mission} = current();
    const ticket = this.guard.start();
    if (!ticket) return;
    if (ticket.stale) {
      this.state = staleState(JSON.stringify([root, mission]));
      cx.notify();
    }
    cx.spawn(async cx => {
      const state = await loadMission(readTextFile, root, mission, true);
      if (!this.guard.finish(ticket)) return;
      if (JSON.stringify(state) !== JSON.stringify(this.state)) {
        this.state = state;
        cx.notify();
      }
    });
  }

  render() {
    const t = theme();
    const {space, root, mission: missionId} = current();
    const state = this.state?.key === JSON.stringify([root, missionId]) ? this.state : null;
    const ui = v_flex().size_full().bg(t.chrome).p(16).gap(7).overflow_y_scrollbar();
    ui.child(line("03 — VALIDATION", 12, t.foreground));
    if (!space) return ui.child("Ouvrir un espace projet.");
    if (!state) return ui.child(line("Lecture du dossier de mission…", 13, t.muted));
    if (state.error) ui.child(line(state.error, 13, t.blocked));
    const m = state.mission;
    ui.child(line("Critères de réussite", 18, t.foreground));
    const criteria = Array.isArray(m?.criteria) ? m.criteria.filter(c => typeof c?.label === "string") : [];
    if (!m) ui.child(line("Aucune mission active.", 13, t.muted));
    else if (!criteria.length) ui.child(line("Aucun critère publié : le pilote les ajoute au registre ([[missions.criteria]]) puis lance bin/aw check.", 13, t.muted));
    for (const c of criteria) {
      const [sign, color] = c.status === "passed" ? ["✓", t.done] :
        c.status === "failed" ? ["×", t.blocked] : ["○", t.muted];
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
