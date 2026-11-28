import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, cardTitle} from "./amw.js";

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

  /*
   * The block is 168 px high (layouts/tipunch-mission.json). Everything here is single-line
   * and the buttons sit beside the decision, so title + meta + one decision with its
   * recommendation and two buttons fit (~145 px) without clipping. Further decisions are
   * counted in the box header rather than stacked below it.
   */
  render() {
    const t = theme();
    const {space, r, root, mission: missionId} = current();
    const state = this.state?.key === JSON.stringify([root, missionId]) ? this.state : null;
    const m = state?.mission;
    const ui = v_flex().size_full().bg(t.chrome).px(16).py(12).gap(6).overflow_y_scrollbar();
    const header = h_flex().gap(10).items_center().child(line("02 — MISSION", 12, t.muted).flex_none());
    if (m) {
      const meta = [m.id || missionId, m.status, m.version_under_review ? "version " + m.version_under_review.slice(0, 7) : ""].filter(Boolean);
      header.child(oneLine(meta.join(" · "), 12, t.muted));
    }
    ui.child(header);
    if (!space) return ui.child(line("Ouvrir un espace.", 13, t.muted));
    if (state?.error) ui.child(oneLine(state.error, 13, t.blocked));
    if (m) {
      ui.child(oneLine(typeof m.title === "string" ? m.title : missionId, 20, t.foreground));
    } else if (!missionId) {
      ui.child(oneLine("Aucune mission active", 20, t.foreground));
      ui.child(oneLine("Le pilote la choisit avec « bin/aw herdr focus <mission> ».", 12, t.muted));
    } else if (state) {
      ui.child(oneLine(missionId, 18, t.foreground));
      ui.child(oneLine("Mission absente de " + root + "/.amw-herdr.json (close ou non publiée : bin/aw herdr publish).", 12, t.muted));
    } else ui.child(line("Lecture de la mission…", 13, t.muted));
    const decisions = Array.isArray(m?.decisions) ? m.decisions.filter(d => typeof d?.question === "string" && d.question.trim()) : [];
    if (typeof m?.question === "string" && m.question.trim()) decisions.push({id: "", question: m.question});
    const members = r ? r.members : [];
    const waiting = members.filter(a => a.status === "blocked");
    const buttons = v_flex().flex_none().gap(4);
    if (r?.pilot && !waiting.some(a => a.address === r.pilot.address))
      buttons.child(button("OUVRIR LE PILOTE ↗", "open-pilot", () => run("agent.focus", {terminal: r.pilot.address})));
    for (const a of waiting)
      buttons.child(button("Répondre · " + cardTitle(a), "reply-" + a.address, () => run("agent.focus", {terminal: a.address})));
    const row = h_flex().gap(10).items_center();
    const d = decisions[0];
    if (d) {
      const more = decisions.length > 1 ? " · +" + (decisions.length - 1) + " autre" + (decisions.length > 2 ? "s" : "") : "";
      const box = v_flex().flex_1().min_w_0().px(9).py(5).gap(2).border(1).border_color(t.blocked)
        .child(oneLine("DÉCISION ATTENDUE" + (d.id ? " · " + d.id : "") + more, 12, t.blocked))
        .child(oneLine(d.question, 14, t.foreground));
      if (typeof d.recommendation === "string" && d.recommendation) box.child(oneLine("Recommandation : " + d.recommendation, 12, t.muted));
      row.child(box);
    } else if (waiting.length) row.child(oneLine("Une réponse est attendue dans le terminal.", 13, t.muted).flex_1());
    else row.child(div().flex_1());
    ui.child(row.child(buttons));
    return ui;
  }
}
