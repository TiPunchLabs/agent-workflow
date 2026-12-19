import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme, settings, props, shared, layout, layoutOptions} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, attentionLine, activeMission,
  followData, isNative, selectedMission, SELECTED_KEY, shortPath, DATA_FILE, copyableId, COPIED_MS, role, typeFor, typeset, summaryNeedsAttention, control, panelTitle} from "./amw.js";

function line(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/** One line that never wraps: long text ends with an ellipsis instead of growing the block. */
function oneLine(value, size, color) {
  return line(value, size, color).min_w_0().truncate();
}

function button(label, id, action) {
  const t = theme(), type = typeFor(settings().theme);
  return typeset(control(div(), t, type), type, "group").id(id).px(9).py(4).text_size(12).bg(t.raised).truncate()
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

// tipunch-native only. The panel sets the 02 block height itself (layout.resize, a UI click):
// « compact » = 96 px; « full » = the content's height, between the summary and the owner's height
// (layout default or drag): shrunk to the summary while nothing waits (visual review 1 F2), and no
// taller than its rows when a few wait (visual review 2 F1). The layout option carries no `set`: a set field refuses layout.resize,
// which is why the c1 pass saw no collapse.
const EMPTY_MIN = 56, COMPACT_PX = 96, FULL_DEFAULT = 200;
const FULL_KEY = "tp-decision.fullPx", APPLIED_KEY = "tp-decision.appliedPx";

/** Finds a layout node by id. */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

/** A stored positive number, or `fallback`. */
function storedNum(key, fallback) {
  try { const n = Number(localStorage.getItem(key)); return n > 0 ? n : fallback; } catch { return fallback; }
}

/** Stores a number, or removes the key for null. */
function storeNum(key, n) {
  try { n == null ? localStorage.removeItem(key) : localStorage.setItem(key, String(n)); } catch {}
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

  /**
   * A decision id as a button: one click copies exactly the id (owner scope change 2026-12-11),
   * then « copié » shows for COPIED_MS. The click stops there: the row's own click never runs.
   */
  idChip(t, id, key, size) {
    const done = this.copied === key;
    const type = typeFor(settings().theme);
    return typeset(control(div(), t, type), type, "code").id("copy-" + key).flex_none().text_size(size).text_color(done ? role(t, "link") : t.muted)
      .hover(s => s.text_color(t.foreground)).cursor_pointer().role("button").accessibility_label("Copier " + id)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        cx.write_to_clipboard(id);
        this.copied = key;
        cx.notify();
        cx.spawn(async c => {
          await this.life.sleep(c, COPIED_MS);
          if (this.life.dead || this.copied !== key) return;
          this.copied = "";
          c.notify();
        });
      })
      .child(done ? id + " · copié" : id);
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
   * Native layout: sets the 02 height for the option and the content. A height this panel did not
   * set (layout default or the owner's drag) becomes the « full » height. Called from a host event
   * (the column's on_size_change) or a task, never from render.
   */
  fit(height, empty) {
    const px = find(layout(), "decision")?.size?.px;
    if (typeof px !== "number" || !(height > 0)) return;
    const applied = storedNum(APPLIED_KEY, 0);
    if (px !== applied && px > EMPTY_MIN) storeNum(FULL_KEY, px);
    const compact = layoutOptions()?.attention_zone === "compact";
    const full = storedNum(FULL_KEY, FULL_DEFAULT);
    const content = Math.max(EMPTY_MIN, Math.round(height) + 20);
    const want = compact ? COMPACT_PX : empty ? content : Math.min(full, content);
    this.mode = compact;
    if (Math.abs(px - want) <= 4) return;
    storeNum(APPLIED_KEY, want === full ? null : want);
    run("layout.resize", {id: "decision", px: want});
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
    const type = typeFor(settings().theme);
    const ui = typeset(v_flex().size_full().bg(t.chrome).px(16).py(10).gap(4).overflow_y_scrollbar(), type, "body");
    // Native: everything goes in one measured column (fit, overflow cue).
    const col = native ? v_flex().id("att-col").flex_none().gap(4) : ui;
    if (!space) return ui.child(panelTitle(typeset(line("02 — ATTENTION", 12, t.muted), type, "group"), type)).child(line("Ouvrir un espace.", 13, t.muted));
    const view = attentionView(state?.data, missionId, r ? r.members : []);
    const header = h_flex().gap(10).items_center()
      .child(panelTitle(typeset(line("02 — ATTENTION", 12, t.muted), type, "group"), type).flex_none())
      .child(oneLine(state ? view.summary : "Lecture…", 13, native ? t.muted : summaryNeedsAttention(view, !!type) ? role(t, "attentionText") : t.muted).flex_1());
    // Native: rows below the visible height are announced (visual review 1 F3).
    const hidden = native ? this.hiddenRows(view.items.length) : 0;
    if (hidden) header.child(line("+" + hidden + " en dessous ↓", 12, t.foreground).flex_none());
    if (r?.pilot) header.child(button("OUVRIR LE PILOTE ↗", "open-pilot", () => run("agent.focus", {terminal: r.pilot.address})).flex_none());
    col.child(header);
    if (state?.error) col.child(oneLine(state.error, 12, role(t, "danger")));
    if (m) {
      const meta = [m.status, m.version_under_review ? "version " + m.version_under_review.slice(0, 7) : ""].filter(Boolean);
      col.child(oneLine("Mission suivie : " + (typeof m.title === "string" ? m.title : missionId) + (meta.length ? " · " + meta.join(" · ") : ""), 12, t.muted));
    } else if (!missionId) col.child(oneLine("Aucune mission suivie : « bin/aw herdr focus <mission> ».", 12, t.muted));
    // Native: a short path, so the reason still fits at 1920 (visual review 2 F4).
    else if (state && !state.error) col.child(oneLine("Mission suivie " + missionId + " absente de " + (native ? shortPath(root + "/" + DATA_FILE, "", 2) : root + "/.amw-herdr.json") + " (close ou non publiée).", 12, t.muted));
    view.items.forEach((i, n) => {
      const strong = i.kind === "decision" || i.kind === "dialog";
      const row = h_flex().id("att-" + n).when(native, el => el.on_size_change(size => this.rowSize(n, size.height))).gap(8).items_start().px(6).py(2).border(1).border_color(strong ? role(t, "attentionText") : t.border)
        .child(line(i.label + (clock(i.at) ? " " + clock(i.at) : ""), 12, strong ? role(t, "attentionText") : t.muted).flex_none());
      const id = copyableId(i);
      if (id) row.child(this.idChip(t, id, "row-" + n, 12));
      row.child(line(attentionLine(i, !id), 13, t.foreground).flex_1().min_w_0());
      const target = i.kind === "dialog" ? i.address : r?.pilot?.address;
      if (target) row.hover(s => s.bg(t.hover)).on_click(() => run("agent.focus", {terminal: target}));
      col.child(row);
    });
    if (!native) return ui;
    const loaded = !!state && !state.error;
    const empty = loaded && !view.items.length;
    this.rows = view.items.length;
    // An option change does not resize the column: re-fit from a task when the mode flips.
    const compact = layoutOptions()?.attention_zone === "compact";
    if (loaded && cx && this.colH && this.mode !== undefined && this.mode !== compact) {
      this.mode = compact;
      try { cx.spawn(async () => this.fit(this.colH, empty)); } catch {}
    }
    col.on_size_change((size, c) => {
      const changed = this.colH !== size.height;
      this.colH = size.height;
      if (loaded) this.fit(size.height, empty);
      if (changed) c?.notify?.();
    });
    return ui.id("att-root").on_size_change((size, c) => {
      if (this.rootH !== size.height) { this.rootH = size.height; c?.notify?.(); }
    }).child(col);
  }
}
