import {View, div, PathBuilder, Background} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme, settings, props, closeOverlay, run} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, followData, statsView, chartMode, chartColors,
  chartNoteInk, role, typeFor, typeset, control, frNum, markTop as boxTop, chartsLayout,
  dialogBox, dialogSizeButtons, resizableDialog, STATS_MOD, isDetached, launchWindow, handoffToMain,
  followMain, mainWindowState, detachedSpace, detachedHint} from "./amw.js";

/*
 * AMW statistics (S4, F04/F05): a dialog opened by `mod.open {name: "tp-stats"}` from the palette
 * (« AMW: Statistics ») or the header counters. Read-only: it renders the `stats` block that
 * `bin/aw` publishes from the registry and ledgers (statsView() in amw.js). No model call, no
 * collection, no write. A metric without a source reads « indisponible » with its reason.
 */

const TICK_MS = 60000;
const BAR_W = 220;
const PLOT_H = 140, AXIS_W = 48, PLOT_PAD = 28;
// Chart widths follow the dialog's size preset; set at the start of each render (one dialog at a time).
let PLOT_W = 600, STACK_W = 400, CHART_BAR_W = 220;

/** The space read and its data root. `main`: a detached window's mainWindowState(), null in the main window. */
function current(main = null) {
  const space = main ? detachedSpace(spaces(), terminals(), main) : spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

function text(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/** Type of the active theme (typeFor), set at the start of each render: the helpers below read it. */
let TY = null;

function num(value, size, color) {
  return div().font_family("JetBrains Mono").text_size(size).text_color(color).child(value);
}

/** A section title, as in the Attention Center. */
function title(t, label, aside = "") {
  return h_flex().gap(10).items_center().mt(14).mb(6)
    .child(typeset(text(label, 11, t.dim).font_semibold(), TY, "group").flex_none())
    .child(text(aside, 11, t.dim).flex_1());
}

/** One labelled bar: label, a filled share of BAR_W, the written value, then a muted aside. */
function bar(t, label, share, value, extra = "") {
  const w = Math.max(2, Math.round(BAR_W * Math.min(1, Math.max(0, share))));
  return h_flex().gap(10).items_center().h(20)
    .child(text(label, 12, t.muted).w(170).flex_none().truncate())
    .child(h_flex().w(BAR_W).flex_none().child(div().h(8).w(w).bg(t.foreground)))
    .child(num(value, 12, t.muted).w(80).flex_none())
    .child(text(extra, 12, t.dim).flex_1().min_w_0().truncate());
}

/** The muted line under a section with nothing to show (visual review 1, F4). */
function empty(t, label = "aucune donnée") {
  return text(label, 12, t.dim);
}

/** A native path filling its parent (gpui-kit PathBuilder + window.paint_path, as sheet-tabs does). */
function paint(path, color) {
  return globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
}

/** The whole box of its parent, for a painted background. */
const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();

/**
 * Hatching for observed minutes. `bg()` takes a colour only: a Background (pattern) must be painted
 * through `window.paint_path`, as the win98 mod paints its dither.
 */
function hatch(el, color, width = 2, interval = 5) {
  return el.overflow_hidden().border(1).border_color(color).child(paint(RECT(), Background.pattern_slash(color, width, interval)));
}

/**
 * One mark: estimated minutes solid, observed minutes hatched, so the two never share a mark.
 * `outline`: the outlined neutral (« hors registre », « installation »), an empty frame when estimated.
 */
function mark(color, split, w, h, outline = false) {
  const m = div().w(Math.max(1, w)).h(h).flex_none().rounded(2);
  if (outline && split !== "observed") return m.border(1).border_color(color);
  if (outline) m.border_dashed();
  return split === "observed" ? hatch(m.relative(), color) : m.bg(color);
}

function swatch(color, split = "estimated", outline = false) {
  return mark(color, split, 10, 10, outline);
}

/**
 * A key's colour: its categorical slot; the muted ink for « autres » / « autre type » (-1, filled) and
 * the text ink for « hors registre » / « installation » (-2, outlined; dashed frame when observed), so
 * the two neutrals differ by shape and ink, observed or not.
 */
const slotColor = (t, colors, slot) => (slot >= 0 && slot < colors.length ? colors[slot] : slot === -2 ? t.foreground : t.muted);
const outlined = slot => slot === -2;

/** Legend row: a swatch and a name per key, wrapping; text in text ink. */
function legend(t, keys, colors, observed) {
  const row = h_flex().flex_wrap().gap_x(14).gap_y(4).mb(6);
  for (const k of keys) row.child(h_flex().gap(5).items_center().child(swatch(slotColor(t, colors, k.slot), "estimated", outlined(k.slot))).child(text(k.label, 11, t.muted)));
  if (observed) row.child(h_flex().gap(5).items_center().child(swatch(t.muted, "observed")).child(text("hachuré : minutes observées", 11, t.muted)));
  return row;
}

/**
 * Chart 1: weekly minutes over the whole history, objective as dashed ticks where computable, and
 * beside each tick the baselined missions' own minutes (estimated: hollow square, observed: hatched
 * square) with « minutes / budget » written out.
 */
function curveChart(t, c, colors) {
  // Axis text (visual review 1 F4): the theme ink computed >= 4.5:1 on chrome and raised (chartNoteInk).
  const axisInk = chartNoteInk(t);
  const n = c.weeks.length;
  // Weeks are inset by PLOT_PAD so every objective dash keeps one width, centred on its week tick.
  const inner = PLOT_W - 2 * PLOT_PAD;
  const x = i => (n > 1 ? PLOT_PAD + (i * inner) / (n - 1) : PLOT_W / 2);
  const y = v => PLOT_H - (v / c.max) * PLOT_H;
  const markTop = v => boxTop(v, c.max, PLOT_H);
  const plot = div().relative().w(PLOT_W).h(PLOT_H).flex_none();
  for (const f of [0, 0.5, 1]) {
    const grid = PathBuilder.stroke(1).move_to(0, y(c.max * f)).line_to(PLOT_W, y(c.max * f)).build();
    plot.child(paint(grid, t.border));
  }
  const half = Math.max(3, Math.min(PLOT_PAD - 4, n > 1 ? inner / (n - 1) / 2 - 4 : PLOT_PAD - 4));
  c.objective.forEach((v, i) => {
    if (v == null) return;
    const tick = PathBuilder.stroke(2).dash_array([4, 3]).move_to(x(i) - half, y(v)).line_to(x(i) + half, y(v)).build();
    plot.child(paint(tick, t.foreground));
  });
  for (const [series, color] of [[c.estimated, colors[0]], [c.observed, colors[1]]]) {
    if (!series || !n) continue;
    if (n > 1) {
      let b = PathBuilder.stroke(2).move_to(x(0), y(series[0]));
      for (let i = 1; i < n; i++) b = b.line_to(x(i), y(series[i]));
      plot.child(paint(b.build(), color));
    }
    series.forEach((v, i) => plot.child(div().absolute().left(x(i) - 4).top(markTop(v)).w(8).h(8).rounded(4).bg(color).border(2).border_color(t.chrome)));
  }
  // The baselined missions' own minutes, the like-for-like counterpart of the objective tick: one
  // mark per type (never their sum), then the comparison in words.
  const bObs = c.baselined.observed;
  c.baselined.estimated.forEach((e, i) => {
    if (e == null) return;
    const o = bObs ? bObs[i] : 0;
    const both = o > 0;
    plot.child(div().absolute().left(x(i) - (both ? 9 : 4)).top(markTop(e)).w(8).h(8).border(2).border_color(t.foreground));
    if (both) plot.child(hatch(div().absolute().left(x(i) + 1).top(markTop(o)).w(8).h(8), t.foreground, 1.5, 3));
  });
  // « minutes / budget » under each baselined week, off the plot so it never hides a line or a dash:
  // one row when every label fits its week, two staggered rows when it fits two, else the caption.
  const step = n > 1 ? inner / (n - 1) : PLOT_W;
  const wordsW = Math.max(0, ...c.versus.filter(Boolean).map(v => v.length * 6 + 6));
  const rows = wordsW <= step - 4 ? 1 : wordsW <= 2 * step - 4 ? 2 : 0;
  const versusRow = div().relative().w(PLOT_W).h(rows * 14).flex_none();
  if (rows) c.versus.forEach((v, i) => {
    if (v) versusRow.child(num(v, 10, t.muted).absolute().top(rows === 2 ? (i % 2) * 14 : 0).whitespace_nowrap()
      .left(Math.max(0, Math.min(PLOT_W - wordsW, x(i) - (v.length * 6 + 6) / 2))));
  });
  const axis = v_flex().w(AXIS_W).h(PLOT_H).flex_none().justify_between()
    .child(num(frNum(c.max), 10, axisInk)).child(num(frNum(c.max / 2), 10, axisInk)).child(num("0", 10, axisInk));
  const labels = div().relative().w(PLOT_W).h(16).flex_none();
  c.weeks.forEach((w, i) => labels.child(num(w, 10, axisInk).absolute().top(2).left(Math.max(0, Math.min(PLOT_W - 24, x(i) - 10)))));
  const out = v_flex().gap(2);
  out.child(h_flex().flex_wrap().gap_x(14).gap_y(4).items_center().mb(4)
    .child(h_flex().gap(5).items_center().child(div().w(14).h(2).bg(colors[0])).child(text("minutes estimées, toutes missions", 11, t.muted)))
    .when(!!c.observed, e => e.child(h_flex().gap(5).items_center().child(div().w(14).h(2).bg(colors[1])).child(text("minutes observées", 11, t.muted))))
    .child(h_flex().gap(5).items_center().child(text("- -", 11, t.foreground)).child(text("objectif des missions avec baseline", 11, t.muted)))
    .child(h_flex().gap(5).items_center().child(div().w(8).h(8).border(2).border_color(t.foreground)).child(text("leurs minutes estimées", 11, t.muted)))
    .when(!!bObs, e => e.child(h_flex().gap(5).items_center()
      .child(hatch(div().relative().w(8).h(8), t.foreground, 1.5, 3))
      .child(text("leurs minutes observées", 11, t.muted)))));
  out.child(h_flex().items_start().child(axis.pr(6)).child(plot)
    .child(c.last ? num(frNum(c.last.minutes) + " min", 11, t.foreground).ml(6).mt(Math.max(0, y(c.last.minutes) - 7)) : div()));
  out.child(h_flex().child(div().w(AXIS_W).flex_none()).child(labels));
  if (rows) out.child(h_flex().child(num("obj.", 10, axisInk).w(AXIS_W).flex_none()).child(versusRow));
  else if (c.versus.some(Boolean)) out.child(text("minutes / budget : " + c.weeks.map((w, i) => (c.versus[i] ? w + " " + c.versus[i] : ""))
    .filter(Boolean).join(" · "), 10, t.muted).ml(AXIS_W));
  out.child(text(c.objectiveText, 11, t.dim).mt(2));
  return out;
}

/** Chart 2: projects with an open mission, minutes vs budget; drift says so in words, not colour alone. */
function projectsChart(t, p, colors) {
  const out = v_flex().gap(4);
  if (!p.rows.length) return out.child(empty(t, "Aucun projet avec une mission ouverte."));
  for (const r of p.rows) {
    const track = div().relative().w(CHART_BAR_W).h(12).flex_none();
    if (r.baselined) {
      track.child(h_flex().gap(2).absolute().top(2).left(0)
        .when(r.estimated > 0, e => e.child(mark(colors[0], "estimated", Math.round(CHART_BAR_W * r.estShare), 8)))
        .when(r.observed > 0, e => e.child(mark(colors[0], "observed", Math.round(CHART_BAR_W * r.obsShare), 8))));
      track.child(div().absolute().top(0).left(Math.min(CHART_BAR_W - 2, Math.round(CHART_BAR_W * r.budgetShare))).w(2).h(12).bg(t.foreground));
    } else {
      track.child(div().absolute().top(5).left(0).w(CHART_BAR_W).h(1).bg(t.border));
    }
    const status = !r.baselined ? text(r.without, 11, t.dim).truncate()
      : h_flex().gap(5).items_center()
        .child(text(r.drift ? "▲" : "✓", 12, role(t, r.drift ? "chartCritical" : "chartGood")).flex_none())
        .child(text(r.status, 12, r.drift ? t.foreground : t.muted));
    out.child(v_flex()
      .child(h_flex().gap(10).items_center().min_h(20)
        .child(text(r.project, 12, t.foreground).w(140).flex_none().truncate())
        .child(track)
        .child(num(r.value, 12, r.baselined ? t.muted : t.dim).flex_none())
        .when(!r.baselined, e => e.child(status.flex_1().min_w_0())))
      .when(r.baselined, e => e.child(status.ml(150)))
      .when(!!r.without && r.baselined, e => e.child(text("+ " + r.without + ", sans ratio", 11, t.dim).ml(150))));
  }
  out.child(text("barre : minutes des missions avec baseline (hachuré : minutes observées) · trait vertical : budget = " + p.target
    + " de leurs baselines · sans baseline : aucun ratio calculé", 11, t.dim).mt(2));
  return out;
}

/** Charts 3 and 4: one stacked bar per week, a 2 px gap between segments. */
function stackChart(t, rows, colors, width, aside) {
  const out = v_flex().gap(3);
  for (const r of rows) {
    const bar = h_flex().gap(2).w(width + 20).h(12).flex_none().items_center();
    for (const s of r.segments) {
      const w = Math.round(width * s.share);
      if (w >= 1) bar.child(mark(slotColor(t, colors, s.slot), s.split, w, 10, outlined(s.slot)));
    }
    out.child(h_flex().gap(10).items_center().h(18)
      .child(num(r.week, 11, t.muted).w(40).flex_none())
      .child(bar)
      .child(text(aside(r), 11, t.dim).flex_1().min_w_0().truncate()));
  }
  return out;
}

function chartsSection(t, ch) {
  const out = v_flex().gap(2);
  out.child(title(t, "ATTENTION — GRAPHIQUES", "minutes du journal state/attention.local.toml"));
  if (!ch.available) return out.child(empty(t, ch.reason));
  const mode = chartMode(t.chrome);
  const colors = chartColors(t, mode);
  // Light: the charts' annotations take an ink >= 4.5:1 (chartNoteInk); dark keeps the theme's dim.
  if (mode === "light") t = {...t, dim: chartNoteInk(t)};
  out.child(typeset(text("1 · Attention globale par semaine (tout l'historique)", 12, t.foreground).font_semibold(), TY, "group").mt(4).mb(4));
  out.child(curveChart(t, ch.curve, colors));
  out.child(typeset(text("2 · Projets en cours face à l'objectif", 12, t.foreground).font_semibold(), TY, "group").mt(14).mb(4));
  out.child(projectsChart(t, ch.projects, colors));
  out.child(typeset(text("3 · Poids de chaque projet dans l'attention de la semaine (parts, " + ch.weight.window + ")", 12, t.foreground).font_semibold(), TY, "group").mt(14).mb(4));
  out.child(legend(t, ch.weight.keys, colors, ch.hasObserved));
  out.child(stackChart(t, ch.weight.rows, colors, STACK_W, r => r.total + (r.leader ? " · " + r.leader : "")));
  if (ch.weight.folded) out.child(text(ch.weight.folded, 11, t.dim).mt(2));
  out.child(typeset(text("4 · Minutes par type d'attention (" + ch.kinds.window + ")", 12, t.foreground).font_semibold(), TY, "group").mt(14).mb(4));
  out.child(legend(t, ch.kinds.keys, colors, ch.hasObserved));
  out.child(stackChart(t, ch.kinds.rows, colors, STACK_W, r => r.total));
  return out;
}

/** GPUI builders lent to the shared resizable-dialog helper of amw.js (owner request A2). */
const KIT = {div, h_flex, v_flex, PathBuilder, paint, closeOverlay};

function action(t, id, label, fn) {
  return control(div(), t, TY, 4).id(id).flex_none().px(9).py(3).text_size(12).border(1).border_color(t.border)
    .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().role("button")
    .accessibility_label(label).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(fn).child(label);
}

export default class Stats extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    // Its own OS window (mission 2026-12-18-attention-float): read-only, actions only toward the main window.
    this.detached = isDetached(props());
    this.main = this.detached ? mainWindowState(null, null) : null;
    if (host.checking?.()) return;
    this.life = followData(host, cx, () => current(this.main).root, cx => { this.dirty = true; cx.notify(); }, "tp-stats");
    if (this.detached) followMain(host, cx, STATS_MOD, this.life, spaces, (main, cx) => { this.main = main; cx.notify(); });
    // Ages (« il y a N j ») move with the clock: one redraw a minute while open (cancellable timer).
    cx.spawn(async cx => {
      for (;;) {
        await this.life.sleep(cx, TICK_MS);
        if (this.life.dead) return;
        cx.notify();
      }
    });
  }

  /** Releases every pending wait of this copy. */
  async close() {
    this.life?.end();
  }

  sync(cx) {
    const {root} = current(this.main);
    if (!cx || (!this.dirty && this.state?.key === JSON.stringify([root, ""]))) return;
    this.dirty = false;
    guardedRefresh(this.guard, this.state, JSON.stringify([root, ""]),
      () => loadMission(readTextFile, root, ""),
      (state, c) => {
        if (JSON.stringify(state) === JSON.stringify(this.state)) return;
        this.state = state;
        (c || cx).notify();
      },
      fn => cx.spawn(fn));
  }

  /** « Rattacher »: the dialog opens in the main window, then this OS window closes. */
  reattach(cx) {
    // This window closes only once the dialog is open in the main window (review 1 F1).
    cx.spawn(async c => {
      if (await handoffToMain(host, STATS_MOD)) {
        run("window.close");
        return;
      }
      this.handoffFailed = true;
      c.notify();
    });
  }

  body(t, v, members) {
    const out = v_flex().gap(2);
    // A detached window can be narrow: the counters wrap rather than run off its right edge.
    const counters = this.detached ? h_flex().flex_wrap().gap(36).gap_y(10).items_start() : h_flex().gap(36).items_start();
    for (const c of v.counters) {
      counters.child(v_flex().gap(2)
        .child(num(c.value == null ? "—" : String(c.value), 28, c.value == null ? t.dim : t.foreground))
        .child(typeset(text(c.label, 11, t.dim).font_semibold(), TY, "group"))
        .child(text(c.note, 11, t.muted).max_w(300)));
    }
    out.child(counters);
    const workers = members.filter(m => m.role === "worker");
    out.child(text(workers.filter(m => m.status === "working").length + "/" + workers.length
      + " workers actifs maintenant (état Herdr)", 12, t.muted).mt(6));
    out.child(chartsSection(t, v.charts));

    out.child(title(t, "MISSIONS OUVERTES"));
    if (!v.active.length) out.child(empty(t, "Aucune mission ouverte."));
    for (const a of v.active) {
      out.child(h_flex().gap(10).items_center().min_h(20)
        .child(text(a.id, 12, t.foreground).flex_1().min_w_0().truncate())
        .child(text(a.status, 12, a.blocked ? role(t, "attentionText") : t.muted).flex_none())
        .child(text(a.opened + " · " + a.activity, 12, t.dim).flex_none()));
    }

    // Visual review 1 (F2): the owner's own metric comes before the lifetime project totals.
    const a = v.attention;
    out.child(title(t, "ATTENTION HUMAINE", "source : state/attention.local.toml"));
    out.child(text((a.entries ?? "—") + " sollicitations · " + (a.estimated ?? "—") + " min estimées · " + a.observedText, 13, t.foreground));
    out.child(text(a.ratioText, 12, t.dim).mb(4));
    for (const [label, rows] of [["par type", a.kinds], ["par semaine", a.weeks], ["par projet", a.projects]]) {
      out.child(text(label + " (" + a.unit + ")", 11, t.dim).mt(6));
      if (!rows.length) out.child(empty(t));
      for (const row of rows) out.child(bar(t, row.label, row.share, row.value, row.extra));
    }
    if (a.unattributed.entries) {
      out.child(text("non rattachées à une mission du registre : " + a.unattributed.entries + " · " + a.unattributed.minutes
        + " min (" + a.unattributed.missions.join(", ") + ")", 12, t.dim).mt(2));
    }

    out.child(title(t, "MISSIONS PAR PROJET", "total (ouvertes)"));
    if (!v.projects.length) out.child(empty(t));
    for (const p of v.projects) out.child(bar(t, p.id, p.share, p.total + (p.active ? " (" + p.active + ")" : "")));

    out.child(title(t, "DÉCISIONS"));
    out.child(text((v.decisions.open ?? "—") + " ouverte(s) · " + (v.decisions.withOpenedAt ?? "—") + " avec heure d'ouverture · "
      + v.decisions.closedWait, 12, t.muted));
    if (v.reviews) {
      out.child(title(t, "REVUES"));
      const kinds = Object.entries(v.reviews.by_kind || {}).map(([k, n]) => k + " " + n).join(" · ");
      out.child(text(v.reviews.attempts + " tentatives · " + kinds, 12, t.muted));
    }
    if (v.gaps.length) {
      out.child(title(t, "INDISPONIBLE"));
      for (const g of v.gaps) out.child(text(g, 12, t.dim));
    }
    return out;
  }

  render(cx) {
    this.sync(cx);
    const t = theme();
    TY = typeFor(settings().theme);
    const kit = {...KIT, type: TY};
    const {space, r, root} = current(this.main);
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const v = statsView(data, Date.now());
    const members = r ? r.members : [];
    const viewport = globalThis.window?.viewport_size?.() || {width: 0, height: 0};
    // The panel size lives in this view while the dialog is open (owner request A2); a detached
    // window is the whole OS window (its own viewport).
    const box = this.detached ? {width: viewport.width || 760} : dialogBox(this, viewport);
    ({plotW: PLOT_W, stackW: STACK_W, barW: CHART_BAR_W} = chartsLayout(box.width));
    const overlay = props()?.overlay;
    const header = h_flex().gap(10).items_center().px(20).py(12).border_b(1).border_color(t.border)
      .child(typeset(text("STATISTIQUES AMW", 15, t.foreground).font_semibold(), TY, "group").flex_none())
      .child(text(v.state === "ok" ? "registre publié · calcul déterministe" : "", 12, t.muted).flex_1().min_w_0().truncate());
    if (this.detached) {
      // One action (visual review 1 F3): back to the main window's dialog, then this window closes.
      header.child(action(t, "attach", "Rattacher", (_e, cx) => this.reattach(cx))
        .tooltip("Rouvrir dans la fenêtre principale et fermer cette fenêtre"));
      if (this.handoffFailed) header.child(text("Fenêtre principale injoignable : cette fenêtre reste ouverte", 12, role(t, "danger")).flex_none());
    } else {
      header.child(dialogSizeButtons(kit, t, this, viewport))
        .child(action(t, "detach", "Détacher ↗", () => {
          launchWindow(host, "detach", STATS_MOD).catch(() => {});
          closeOverlay(overlay);
        }))
        .child(action(t, "close", "×", () => closeOverlay(overlay)));
    }
    const hint = this.detached ? detachedHint(r, terminals(), spaces()) : "";
    let body;
    if (!space) body = text("Ouvrir un espace.", 14, t.muted);
    else if (!state) body = text(root ? "Lecture…" : "Aucun pilote : pas de données.", 14, t.muted);
    else if (state.error) body = text(state.error, 13, TY ? role(t, "danger") : t.muted);
    else if (v.state === "absent" && hint) body = text(hint, 14, t.muted);
    else if (v.state === "absent") body = text("Aucune donnée publiée. Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (v.state === "old") body = text("Statistiques indisponibles : données publiées par un bin/aw sans bloc stats. Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (v.state === "error") body = text("Statistiques indisponibles : " + v.reason, 14, t.muted);
    else body = this.body(t, v, members);
    const scroll = div().id("stats-scroll").flex_1().min_h_0().overflow_y_scrollbar().px(20).py(14).child(body);
    if (this.detached) {
      return typeset(v_flex(), TY, "body").id("root").size_full().bg(t.chrome).child(header).child(scroll)
        .child(h_flex().px(20).py(8).border_t(1).border_color(t.border)
          .child(text("Fenêtre détachée, lecture seule · analyse plus poussée : demande-la au pilote dans son terminal", 12, t.dim)));
    }
    const footer = h_flex().px(20).py(8).border_t(1).border_color(t.border)
      .child(text("Analyse plus poussée : demande-la au pilote dans son terminal · Échap ferme", 12, t.dim));
    return resizableDialog(kit, t, this, viewport, overlay, [typeset(header, TY, "body"), typeset(scroll, TY, "body"),
      typeset(footer, TY, "body").child(text("coin ↘ : redimensionner", 11, t.dim).ml_auto())]);
  }
}
