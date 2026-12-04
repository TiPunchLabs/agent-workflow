import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme, props, shared, layout, layoutOptions} from "herdr";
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

// tipunch-native only (visual review 1 F2): with nothing pending the block shrinks to its
// content; when items come back it returns to the height it had (default 200 px).
const EMPTY_MIN = 56, FULL_KEY = "tp-decision.fullPx", FULL_DEFAULT = 200;

/** Finds a layout node by id. */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

/** A stored number, or `fallback`. */
function storedPx(fallback) {
  try { const n = Number(localStorage.getItem(FULL_KEY)); return n > EMPTY_MIN ? n : fallback; } catch { return fallback; }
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
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-decision");
  }

  /** Releases every pending wait of this copy (AC-29). */
  async close() {
    this.life?.end();
  }

  /** Load when the shown key changed (start, relabel, new root) or a watch saw a write. */
  sync(cx) {
    const {root, mission} = current();
    if (!cx || (!this.dirty && this.state?.key === JSON.stringify([root, mission || ""]))) return;
    this.dirty = false;
    this.refresh(cx);
  }

  /** Height of attention row n, for the overflow cue. */
  rowSize(n, h) {
    (this.rowH ??= [])[n] = h;
  }

  /** How many of `count` rows end below the visible block (needs the measured heights). */
  hiddenRows(count) {
    if (!count || !this.rootH || !this.colH || !this.rowH) return 0;
    const rows = this.rowH.slice(0, count).reduce((a, h) => a + (h || 0) + 4, 0);
    let y = this.colH - rows + 10;
    let shown = 0;
    for (let n = 0; n < count; n++) {
      y += (this.rowH[n] || 0) + 4;
      if (y - 4 <= this.rootH - 10) shown++;
    }
    return count - shown;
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

  /**
   * Native layout: collapse the block to its content when nothing waits, restore it when items
   * return. Called from the content's on_size_change (a host event). Skipped under the « compact »
   * option, which owns the size. Only touches the size this panel set itself.
   */
  fit(height, empty) {
    if (layoutOptions()?.attention_zone === "compact") return;
    const px = find(layout(), "decision")?.size?.px;
    if (typeof px !== "number") return;
    const collapsed = Math.max(EMPTY_MIN, Math.round(height) + 20);
    if (empty) {
      if (px === collapsed) return;
      if (px > collapsed + 4 && px !== this.collapsedPx) try { localStorage.setItem(FULL_KEY, String(px)); } catch {}
      this.collapsedPx = collapsed;
      run("layout.resize", {id: "decision", px: collapsed});
    } else if (px < FULL_DEFAULT && (px === this.collapsedPx || px <= collapsed)) {
      this.collapsedPx = null;
      run("layout.resize", {id: "decision", px: storedPx(FULL_DEFAULT)});
    }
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
    // Native: everything goes in one measured column (fit, overflow cue).
    const col = native ? v_flex().id("att-col").gap(4) : ui;
    if (!space) return ui.child(line("02 — ATTENTION", 12, t.muted)).child(line("Ouvrir un espace.", 13, t.muted));
    const view = attentionView(state?.data, missionId, r ? r.members : []);
    const header = h_flex().gap(10).items_center()
      .child(line("02 — ATTENTION", 12, t.muted).flex_none())
      .child(oneLine(state ? view.summary : "Lecture…", 13, native ? t.muted : view.items.length || view.outdated ? t.blocked : t.muted).flex_1());
    // Native: rows below the visible height are announced (visual review 1 F3).
    const hidden = native ? this.hiddenRows(view.items.length) : 0;
    if (hidden) header.child(line("+" + hidden + " en dessous ↓", 12, t.foreground).flex_none());
    if (r?.pilot) header.child(button("OUVRIR LE PILOTE ↗", "open-pilot", () => run("agent.focus", {terminal: r.pilot.address})).flex_none());
    col.child(header);
    if (state?.error) col.child(oneLine(state.error, 12, t.blocked));
    if (m) {
      const meta = [m.status, m.version_under_review ? "version " + m.version_under_review.slice(0, 7) : ""].filter(Boolean);
      col.child(oneLine("Mission suivie : " + (typeof m.title === "string" ? m.title : missionId) + (meta.length ? " · " + meta.join(" · ") : ""), 12, t.muted));
    } else if (!missionId) col.child(oneLine("Aucune mission suivie : « bin/aw herdr focus <mission> ».", 12, t.muted));
    else if (state && !state.error) col.child(oneLine("Mission suivie " + missionId + " absente de " + root + "/.amw-herdr.json (close ou non publiée).", 12, t.muted));
    view.items.forEach((i, n) => {
      const strong = i.kind === "decision" || i.kind === "dialog";
      const row = h_flex().id("att-" + n).when(native, el => el.on_size_change(size => this.rowSize(n, size.height))).gap(8).items_start().px(6).py(2).border(1).border_color(strong ? t.blocked : t.border)
        .child(line(i.label + (clock(i.at) ? " " + clock(i.at) : ""), 12, strong ? t.blocked : t.muted).flex_none())
        .child(line(attentionLine(i), 13, t.foreground).flex_1().min_w_0());
      const target = i.kind === "dialog" ? i.address : r?.pilot?.address;
      if (target) row.hover(s => s.bg(t.hover)).on_click(() => run("agent.focus", {terminal: target}));
      col.child(row);
    });
    if (!native) return ui;
    const empty = !!state && !state.error && !view.items.length;
    this.rows = view.items.length;
    col.on_size_change((size, c) => {
      const changed = this.colH !== size.height;
      this.colH = size.height;
      this.fit(size.height, empty);
      if (changed) c?.notify?.();
    });
    return ui.id("att-root").on_size_change((size, c) => {
      if (this.rootH !== size.height) { this.rootH = size.height; c?.notify?.(); }
    }).child(col);
  }
}
