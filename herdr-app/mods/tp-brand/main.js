import {View,div,image,svg} from "gpui-kit";
import {h_flex} from "gpui-base";
import {layout,run,theme,settings,props,layoutOptions,agents,spaces,terminals,readTextFile,shared,notify,nextCommand} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, metricsView, metricsParts,
  followData, copyLife, isNative, selectedMission, SELECTED_KEY, OPEN_CENTER, OPEN_STATS, notifyPlan, parseKeys, keysSlot,
  paletteAction, runCommands, MESSAGE_LEVEL, role, identityFor, logoFor, typeFor, typeset, needsDecision, control, barTier, metadata} from "./amw.js";
import BRAND from "./brand.js";

const NOTIFIED_KEY = "tp-brand.notified";

const COLUMNS = {
  sidebar: {side: "gauche", keys: "Ctrl+Shift+A"},
  validation: {side: "droite", keys: "Ctrl+Shift+D"},
};
/** Height of the top bar block in both layouts (brand block "size": {"px": 42}). */
const BAR_PX = 42;

/** The identity and type shown for the active theme, and whether the window is dark now. */
function look() {
  const s = settings?.() || {};
  return {id: identityFor(BRAND, s.theme), type: typeFor(s.theme), dark: s.dark !== false};
}

/** Finds a layout node by id (layout() carries the live `hidden` flag, keyboard toggles included). */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * Collapse/expand button for one column; stays in the top bar so a hidden column can be reopened.
 * Identity "icon": the historical Lucide icon. "pane": a split rectangle (charter), the column's
 * pane filled when the column is open, empty when closed; the state is also in the label.
 */
function toggle(id, t, idt) {
  const c = COLUMNS[id];
  const hidden = Boolean(find(layout(), id)?.hidden);
  const text = `${hidden ? "Déplier" : "Replier"} la colonne de ${c.side} (${c.keys})`;
  const box = div().id(`collapse-${id}`).size(26).flex_none().flex().items_center().justify_center()
    .role("button").accessibility_label(text).tooltip(text).cursor_pointer()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(() => run("layout.toggle", {id}));
  if (idt?.toggles?.style !== "pane") {
    return box.rounded(6).text_color(hidden ? role(t, "secondary") : role(t, "link"))
      .hover(s => s.bg(role(t, "hover")).text_color(role(t, "link")))
      .child(svg(idt?.toggles?.[id] || "").size(16));
  }
  const pane = div().w(6).h_full().bg(hidden ? role(t, "surface") : role(t, "link"));
  const side = id === "sidebar" ? "border_r" : "border_l";
  const frame = div().w(20).h(14).flex().border(1).border_color(role(t, "text"))
    .justify_start().child(pane[side](1).border_color(role(t, "text")));
  if (id !== "sidebar") frame.justify_end();
  return control(box, t, typeFor(settings().theme)).hover(s => s.bg(role(t, "hover"))).child(frame);
}

/** The wordmark (or the symbol alone below its minimum height), with its accessible name. */
function logo(idt, dark, available) {
  const l = logoFor(idt, dark, available);
  if (!l) return div();
  const el = div().flex_none().role("image").accessibility_label(idt.accessible || idt.name)
    .child(image(l.path).w(l.w).h(l.h));
  return idt.credit ? el.tooltip(idt.accessible || idt.name) : el;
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

/** The identity's text parts after the logo (historical look): role colours, product per layout. */
function parts(idt, t, native) {
  return (idt?.parts || []).map(p => {
    const el = text(p.product ? p.product[native ? "native" : "classic"] : p.text, p.size, role(t, p.role));
    return p.semibold ? el.font_semibold() : el;
  });
}

export default class Brand extends View {
  /** Outside tipunch-native (no props.native) nothing is loaded: the band renders as before S2. */
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    if (host.checking?.()) return;
    const native = isNative(props());
    this.life = native ? followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-brand")
      : copyLife("tp-brand");
    this.listen(cx, native);
  }

  /**
   * S4: the one palette listener of the TiPunch mods (s4a-design §5). `tp-brand.<command>` from the
   * palette (mods/tp-brand/mod.json) maps to navigation descriptors by paletteAction(); outside
   * tipunch-native it only says where the command works. Reads state, never writes it.
   */
  listen(cx, native) {
    cx.spawn(async () => {
      for (;;) {
        const command = await this.life.wait(nextCommand(), null);
        if (this.life.dead) return;
        const {r} = current();
        const action = paletteAction(command, {native, r, selected: shared(SELECTED_KEY), data: this.state?.data || null});
        runCommands(run, action.commands);
        if (action.toast) notify({...action.toast, level: MESSAGE_LEVEL, timeout: 8000});
      }
    });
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
    const {id: idt, type, dark} = look();
    const papier = idt?.style === "papier";
    const env = [r?.pilot ? "pilote " + r.pilot.address : "aucun pilote", space?.name || ""].filter(Boolean).join(" · ");
    const tier = this.tier();
    const bar = papier ? this.papierHead(t, idt, type, dark, env, tier)
      : h_flex().size_full().bg(role(t, "surface")).px(8).gap(9).items_center()
        .child(toggle("sidebar", t, idt)).child(logo(idt, dark, BAR_PX)).children(parts(idt, t, true))
        .child(text(env, 12, role(t, "secondary")).ml(10));
    bar.child(div().flex_1());
    // S3 (F01): the count opens the Attention Center (mod.open toggles it).
    const attention = n == null ? "ATTENTION —" : n ? "ATTENTION · " + n : "Rien en attente";
    const tip = n ? n + " élément" + (n > 1 ? "s attendent" : " attend") + " ta réponse — ouvrir le centre d'attention" : "Ouvrir le centre d'attention";
    const count = div().id("attention-count").flex_none().cursor_pointer()
      .role("button").accessibility_label(tip).tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run(OPEN_CENTER.name, OPEN_CENTER.args));
    if (!papier) {
      bar.child(count.px(8).py(3).text_size(13).rounded(4)
        .border(1).border_color(n ? role(t, "attentionText") : role(t, "surface")).text_color(n ? role(t, "attentionText") : role(t, "secondary"))
        .hover(s => s.bg(role(t, "hover")).border_color(n ? role(t, "attentionText") : role(t, "rule")))
        .child(attention));
    } else if (n && needsDecision(view.items)) {
      // Charter: a decision waiting for the owner = orange fill with number, text and arrow (PD-9).
      bar.child(typeset(control(count, t, type, 0, false).h(30).px(12).flex().items_center(), type, "group").text_size(15)
        .bg(role(t, "attention")).text_color(role(t, "onAttention")).border(1).border_color(role(t, "attention"))
        .hover(s => s.border_color(role(t, "onAttention")))
        .child(attention + "  →"));
    } else {
      // Nothing waiting, or pilot messages only: a neutral outlined control with the same count.
      bar.child(typeset(control(count, t, type).h(30).px(12).flex().items_center(), type, "group").text_size(15)
        .border(1).border_color(role(t, "rule")).text_color(role(t, "secondary"))
        .hover(s => s.bg(role(t, "hover")).text_color(role(t, "text")))
        .child(attention));
    }
    if (layoutOptions().metrics !== false) {
      // S4 (D5): the counters open the statistics overlay, as the attention count opens the center.
      const full = metricsParts(metricsView(data, view, members));
      const parts = papier && tier >= 3 ? metricsParts(metricsView(data, view, members), true) : full;
      const stats = h_flex().id("metrics").gap(9).items_center().px(6).py(3).cursor_pointer()
        .hover(s => s.bg(role(t, "hover"))).role("button").accessibility_label("Ouvrir les statistiques AMW")
        .tooltip("Statistiques AMW")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run(OPEN_STATS.name, OPEN_STATS.args));
      // Papier: the counters clip last (after the session text) rather than push the column button out.
      if (!papier) stats.flex_none().rounded(4);
      else typeset(control(stats, t, type), type, "body").min_w_0().flex_shrink(1).overflow_hidden()
        .tooltip("Statistiques AMW : " + full.map(p => p[0]).join(" · "));
      const size = papier ? 15 : 12;
      parts.forEach(([value, strong], i) => {
        if (i) stats.child(text("·", size, role(t, papier ? "secondary" : "dim")));
        stats.child(text(value, size, strong ? role(t, "attentionText") : role(t, "secondary")));
      });
      bar.child(stats);
    }
    return bar.child(div().w(4)).child(toggle("validation", t, idt));
  }

  /**
   * Papier top bar, left part (charter « Bandeau permanent »): column button, wordmark with its
   * clearance, a rule, the expanded name in condensed capitals, the real session information.
   */
  papierHead(t, idt, type, dark, env, tier = 0) {
    const pad = tier ? 8 : 12;
    const head = typeset(h_flex().id("brand-bar").size_full().bg(role(t, "surface")).border_b(1).border_color(role(t, "rule"))
      .px(pad).gap(pad).items_center(), type, "body")
      .on_size_change((size, c) => {
        const before = barTier(this.barW);
        this.barW = size.width;
        if (barTier(size.width) !== before) c?.notify?.();
      })
      .child(toggle("sidebar", t, idt))
      .child(logo(idt, dark, BAR_PX - 1))
      .child(div().flex_none().w(1).h(24).bg(role(t, "rule")));
    if (tier < 2) {
      const name = typeset(text(idt.name.toLocaleUpperCase("fr"), 18, role(t, "text")), type, "group");
      // PD-17: the credit sits on the name's baseline, in metadata size; the first label to go (tier 1).
      // gpui centres the two boxes (items_baseline has no effect here): centred, the credit's baseline
      // sat 3 px above the name's; a 6 px top margin lowers it 3 px (measured at 1280: both rows 27).
      head.child(tier < 1 && idt.credit
        ? h_flex().flex_none().items_center().gap(8).child(name).child(metadata(text(idt.credit, 13, role(t, "secondary")), type).mt(6))
        : name);
    }
    // The session text gives way first: it truncates with an ellipsis and keeps the full text as tooltip.
    if (env) head.child(div().id("brand-env").min_w_0().flex_shrink(4).overflow_hidden().whitespace_nowrap().text_ellipsis()
      .text_size(13).text_color(role(t, "secondary")).ml(tier ? 4 : 8).tooltip(env).child(env));
    return head;
  }

  /** Compaction tier of the Papier bar: its measured width, else the window's (first frame). */
  tier() {
    const w = this.barW || globalThis.window?.viewport_size?.()?.width || 0;
    return barTier(w);
  }

  render(cx) {
    const t = theme();
    if (isNative(props())) return this.native(t, cx);
    const {id: idt, type, dark} = look();
    const head = idt?.style === "papier" ? this.papierHead(t, idt, type, dark, "", this.tier())
      : h_flex().size_full().bg(role(t, "surface")).px(8).gap(9).items_center()
        .child(toggle("sidebar", t, idt)).child(logo(idt, dark, BAR_PX)).children(parts(idt, t, false));
    return head.child(div().flex_1()).child(toggle("validation", t, idt));
  }
}
