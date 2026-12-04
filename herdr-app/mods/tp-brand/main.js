import {View,div,image,svg} from "gpui-kit";
import {h_flex} from "gpui-base";
import {layout,run,theme,props,layoutOptions,agents,spaces,terminals,readTextFile,shared,notify} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, metricsView, metricsParts,
  followData, isNative, selectedMission, SELECTED_KEY, OPEN_CENTER, notifyPlan, parseKeys, keysSlot} from "./amw.js";

const NOTIFIED_KEY = "tp-brand.notified";

const COLUMNS = {
  sidebar: {side: "gauche", keys: "Ctrl+Shift+A", icon: "mods/tp-brand/panel-left.svg"},
  validation: {side: "droite", keys: "Ctrl+Shift+D", icon: "mods/tp-brand/panel-right.svg"},
};

/** Finds a layout node by id (layout() carries the live `hidden` flag, keyboard toggles included). */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

/** Collapse/expand button for one column; stays in the top bar so a hidden column can be reopened. */
function toggle(id, t) {
  const c = COLUMNS[id];
  const hidden = Boolean(find(layout(), id)?.hidden);
  const text = `${hidden ? "Déplier" : "Replier"} la colonne de ${c.side} (${c.keys})`;
  return div().id(`collapse-${id}`).size(26).flex_none().flex().items_center().justify_center().rounded(6)
    .text_color(hidden ? t.muted : t.accent).hover(s => s.bg(t.hover).text_color(t.accent)).cursor_pointer()
    .role("button").accessibility_label(text).tooltip(text)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(() => run("layout.toggle", {id}))
    .child(svg(c.icon).size(16));
}

/** Space, roster and data root (tipunch-native only). */
function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

function text(value, size, color) {
  return div().flex_none().text_size(size).text_color(color).child(value);
}

export default class Brand extends View {
  /** Outside tipunch-native (no props.native) nothing is loaded: the band renders as before S2. */
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    if (!isNative(props())) return;
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-brand");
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
        this.notifyNew(state);
        (c || cx).notify();
      },
      fn => cx.spawn(fn));
  }

  /**
   * The one AMW notification emitter (s3a-design §8): after each changed read of the data, toasts
   * the attention items not notified yet. Keys live in localStorage per data root; the first read
   * only seeds them. Live dialogs never notify here (Herdr does). Option `notifications` false:
   * keys stay current, no toast. Runs from the load callback, never from render.
   */
  notifyNew(state) {
    if (host.checking?.() || !state?.data || state.error) return;
    const view = attentionView(state.data, "", []);
    if (view.outdated) return;
    let root = "";
    try { root = JSON.parse(state.key)[0] || ""; } catch {}
    const slot = keysSlot(NOTIFIED_KEY, root);
    let stored = null;
    try { stored = parseKeys(localStorage.getItem(slot)); } catch {}
    const plan = notifyPlan(view.items, stored, layoutOptions().notifications !== false);
    try { localStorage.setItem(slot, JSON.stringify(plan.known)); } catch {}
    if (plan.toast) notify(plan.toast);
  }

  /*
   * tipunch-native: identity, active environment, the attention count (same attentionView() as
   * tp-decision: text, not a control in S2; S3 makes it the Attention Center entry) and the
   * counters of s2a-design §6 (option `metrics`). Missing data reads "—", never 0.
   */
  native(t, cx) {
    this.sync(cx);
    const {space, r, root} = current();
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const members = r ? r.members : [];
    const sel = selectedMission(shared(SELECTED_KEY), r?.mission || "", data);
    const view = attentionView(data, sel.id, members);
    const n = data && !view.outdated ? view.items.length : null;
    const bar = h_flex().size_full().bg("#000000").px(8).gap(9).items_center()
      .child(toggle("sidebar", t))
      .child(image("mods/tp-brand/logo-lime.png").w(38).h(30))
      .child(text("TiPunch Labs", 16, "#ffffff").font_semibold())
      .child(text("/", 14, "#aaaaaa"))
      .child(text("AMW", 16, "#a8cf3e"));
    const env = [r?.pilot ? "pilote " + r.pilot.address : "aucun pilote", space?.name || ""].filter(Boolean).join(" · ");
    bar.child(text(env, 12, t.muted).ml(10));
    bar.child(div().flex_1());
    // S3 (F01): the count opens the Attention Center (mod.open toggles it).
    const attention = n == null ? "ATTENTION —" : n ? "ATTENTION · " + n : "Rien en attente";
    const tip = n ? n + " élément" + (n > 1 ? "s attendent" : " attend") + " ta réponse — ouvrir le centre d'attention" : "Ouvrir le centre d'attention";
    bar.child(div().id("attention-count").flex_none().px(8).py(3).text_size(13).rounded(4)
      .border(1).border_color(n ? t.blocked : "#000000").text_color(n ? t.blocked : t.muted)
      .hover(s => s.bg(t.hover).border_color(n ? t.blocked : t.border)).cursor_pointer()
      .role("button").accessibility_label(tip).tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run(OPEN_CENTER.name, OPEN_CENTER.args))
      .child(attention));
    if (layoutOptions().metrics !== false) {
      const parts = metricsParts(metricsView(data, view, members));
      parts.forEach(([value, strong], i) => {
        if (i) bar.child(text("·", 12, t.dim));
        bar.child(text(value, 12, strong ? t.blocked : t.muted));
      });
    }
    return bar.child(div().w(4)).child(toggle("validation", t));
  }

  render(cx) {
    const t = theme();
    if (isNative(props())) return this.native(t, cx);
    return h_flex().size_full().bg("#000000").px(8).gap(9).items_center()
      .child(toggle("sidebar", t))
      .child(image("mods/tp-brand/logo-lime.png").w(38).h(30))
      .child(div().text_size(16).font_semibold().text_color("#ffffff").child("TiPunch Labs"))
      .child(div().text_size(14).text_color("#aaaaaa").child("/"))
      .child(div().text_size(16).text_color("#a8cf3e").child("Herdr"))
      .child(div().flex_1())
      .child(toggle("validation", t));
  }
}
