import {View, div} from "gpui-kit";
import {v_flex, h_flex, TextView} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme, settings, shared, layout} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, activeMission, followData, selectedMission,
  reportSources, SELECTED_KEY, POLL_MS, typeFor, typeset, control} from "./amw.js";

function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

/** Finds a layout node by id. */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/*
 * Report tab (tipunch-native): the selected mission's report.md, reviews (latest first) and
 * mission.md, rendered read-only with the native TextView.markdown. Sources are re-read when
 * the selection changes, every 3 s while the tab is shown (changed texts only) and on « Recharger ».
 * Links: a link to one of the listed artifacts opens it here; any other link is not opened.
 */
export default class Report extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.dir = "";
    this.sources = null;
    this.pick = "";
    if (host.checking?.()) return;
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-report");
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

  /** (Re)load the artifacts of `dir`; a newer call wins. */
  load(dir, cx) {
    const ticket = this.ticket = (this.ticket || 0) + 1;
    cx.spawn(async cx => {
      const sources = await reportSources(readTextFile, dir);
      if (ticket !== this.ticket) return;
      this.sources = sources;
      cx.notify();
    });
  }

  /**
   * Re-reads the folder's artifacts every POLL_MS while the Report tab is the shown child of the
   * context stack and the window is visible; redraws only when a text changed. Every folder
   * transition (including to none) bumps a generation, so an old loop ends and can never become
   * current again (review 1 F2). Timer-based like followData (AC-29: no pending watchFolder).
   */
  follow(dir, cx) {
    const gen = this.followGen = (this.followGen || 0) + 1;
    if (!dir || !this.life || !cx) return;
    cx.spawn(async cx => {
      for (;;) {
        await this.life.sleep(cx, POLL_MS);
        if (gen !== this.followGen || this.life.dead) return;
        if (host.window?.()?.visible === false || find(layout(), "context")?.active !== "ctx-report") continue;
        let sources;
        try { sources = await this.life.wait(reportSources(readTextFile, dir), null); } catch { continue; }
        if (gen !== this.followGen || this.life.dead || !sources) return;
        const texts = list => JSON.stringify((list || []).map(x => [x.key, x.text]));
        if (texts(sources) === texts(this.sources)) continue;
        this.sources = sources;
        cx.notify();
      }
    });
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    const type = typeFor(settings().theme);
    const ui = typeset(v_flex().size_full().bg(t.chrome).px(14).py(10).gap(8), type, "body");
    const {r, root} = current();
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const sel = selectedMission(shared(SELECTED_KEY), r?.mission || "", state?.data || null);
    const m = activeMission(state?.data || null, sel.id);
    const dir = typeof m?.dir === "string" && m.dir.startsWith("/") ? m.dir : "";
    if (dir !== this.dir && cx) {
      this.dir = dir;
      this.sources = null;
      this.pick = "";
      this.follow(dir, cx);
      if (dir) this.load(dir, cx);
    }
    if (!m) return ui.child(line(sel.id ? "Mission absente des données publiées." : "Aucune mission sélectionnée.", 13, t.muted));
    if (!dir) return ui.child(line("Dossier de mission non publié : « bin/aw herdr publish ».", 13, t.muted));
    if (!this.sources) return ui.child(line("Lecture de " + dir + "…", 12, t.muted));
    const bar = h_flex().gap(6).items_center();
    const shown = this.sources.find(s => s.key === this.pick) || this.sources[0];
    for (const s of this.sources) {
      const on = s === shown;
      bar.child(control(div(), t, type).id("src-" + s.key).px(8).py(3).text_size(12).border(1).border_color(on ? t.foreground : t.border)
        .bg(on ? (type ? t.selected : t.raised) : t.chrome).text_color(on ? t.foreground : t.muted).hover(st => st.bg(t.hover)).cursor_pointer()
        .role("button").on_click((_e, cx) => { this.pick = s.key; cx.notify(); }).child(s.label));
    }
    bar.child(div().flex_1());
    bar.child(control(div(), t, type).id("reload").px(8).py(3).text_size(12).text_color(t.muted).hover(st => st.text_color(t.foreground))
      .cursor_pointer().role("button").on_click((_e, cx) => this.load(dir, cx)).child("Recharger"));
    ui.child(bar);
    if (!shown) return ui.child(line("Aucun report.md, review-N.md ni mission.md dans " + dir + ".", 13, t.muted));
    ui.child(typeset(line(shown.path, 11, t.dim), type, "code").min_w_0().truncate());
    ui.child(TextView.markdown("report-" + shown.key, shown.text).raw_html(false).selectable(true).scrollable(true)
      .flex_1().min_h_0().text_size(13)
      .on_link_click((url, cx) => {
        // URLs arrive raw (probe V4): "mission.md", "/abs/report.md", "file:///abs/x.md", "https://…".
        const name = url.replace(/^file:\/\//, "").split(/[?#]/)[0].split("/").pop();
        const target = this.sources.find(s => url === s.path || url === "file://" + s.path || (!/^[a-z]+:/i.test(url) && name === s.path.split("/").pop()));
        if (target) { this.pick = target.key; cx.notify(); }
      }));
    return ui;
  }
}
