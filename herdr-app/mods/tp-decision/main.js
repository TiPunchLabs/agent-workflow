import {View, div} from "gpui-kit";
import {v_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, cardTitle} from "./amw.js";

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
  return {space, r, root: r ? dataRoot(r, space) : "", mission: r?.mission || ""};
}

export default class MissionPanel extends View {
  init(_props, cx) {
    this.state = null;
    this.pending = false;
    if (host.checking?.()) return;
    this.refresh(cx);
    cx.timer.every(3000, cx => {
      if (host.window?.()?.visible !== false) this.refresh(cx);
    });
  }

  refresh(cx) {
    const {root, mission} = current();
    if (this.pending) return;
    this.pending = true;
    cx.spawn(async cx => {
      const state = await loadMission(readTextFile, root, mission, false);
      this.pending = false;
      if (JSON.stringify(state) !== JSON.stringify(this.state)) {
        this.state = state;
        cx.notify();
      }
    });
  }

  render() {
    const t = theme();
    const {space, r, root, mission: missionId} = current();
    const state = this.state?.key === JSON.stringify([root, missionId]) ? this.state : null;
    const m = state?.mission;
    const ui = v_flex().size_full().bg(t.chrome).p(16).gap(7).overflow_y_scrollbar();
    ui.child(line("02 — MISSION", 12, t.muted));
    if (!space) return ui.child(line("Ouvrir un espace.", 13, t.muted));
    if (state?.error) ui.child(line(state.error, 13, t.blocked));
    if (m) {
      ui.child(line(typeof m.title === "string" ? m.title : missionId, 20, t.foreground));
      const meta = [m.id || missionId, m.status, m.version_under_review ? "version " + m.version_under_review.slice(0, 7) : ""].filter(Boolean);
      ui.child(line(meta.join(" · "), 12, t.muted));
    } else if (!missionId) {
      ui.child(line("Aucune mission active", 20, t.foreground));
      ui.child(line("Le pilote la choisit avec « bin/aw herdr focus <mission> ».", 12, t.muted));
    } else if (state) {
      ui.child(line(missionId, 18, t.foreground));
      ui.child(line("Mission absente de " + root + "/.amw-herdr.json (close ou non publiée : bin/aw herdr publish).", 12, t.muted));
    } else ui.child(line("Lecture de la mission…", 13, t.muted));
    const decisions = Array.isArray(m?.decisions) ? m.decisions.filter(d => typeof d?.question === "string" && d.question.trim()) : [];
    if (typeof m?.question === "string" && m.question.trim()) decisions.push({id: "", question: m.question});
    for (const d of decisions) {
      const box = v_flex().px(9).py(6).gap(3).border(1).border_color(t.blocked)
        .child(line("DÉCISION ATTENDUE" + (d.id ? " · " + d.id : ""), 12, t.blocked))
        .child(line(d.question, 15, t.foreground));
      if (typeof d.recommendation === "string" && d.recommendation) box.child(line("Recommandation : " + d.recommendation, 12, t.muted));
      ui.child(box);
    }
    const members = r ? r.members : [];
    const waiting = members.filter(a => a.status === "blocked");
    if (!decisions.length && waiting.length) ui.child(line("Une réponse est attendue dans le terminal.", 13, t.muted));
    if (r?.pilot && !waiting.some(a => a.address === r.pilot.address))
      ui.child(button("OUVRIR LE PILOTE ↗", "open-pilot", () => run("agent.focus", {terminal: r.pilot.address})));
    for (const a of waiting)
      ui.child(button("Répondre · " + cardTitle(a), "reply-" + a.address, () => run("agent.focus", {terminal: a.address})));
    return ui;
  }
}
