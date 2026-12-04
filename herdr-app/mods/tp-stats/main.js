import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, theme, props, closeOverlay} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, followData, statsView} from "./amw.js";

/*
 * AMW statistics (S4, F04/F05): a dialog opened by `mod.open {name: "tp-stats"}` from the palette
 * (« AMW: Statistics ») or the header counters. Read-only: it renders the `stats` block that
 * `bin/aw` publishes from the registry and ledgers (statsView() in amw.js). No model call, no
 * collection, no write. A metric without a source reads « indisponible » with its reason.
 */

const TICK_MS = 60000;
const BAR_W = 220;

function current() {
  const space = spaces().find(s => s.active);
  const r = space ? roster(terminals(), agents(), space.id) : null;
  return {space, r, root: r ? dataRoot(r, space) : ""};
}

function text(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

function num(value, size, color) {
  return div().font_family("JetBrains Mono").text_size(size).text_color(color).child(value);
}

/** A section title, as in the Attention Center. */
function title(t, label, aside = "") {
  return h_flex().gap(10).items_center().mt(14).mb(6)
    .child(text(label, 11, t.dim).font_semibold().flex_none())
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

function action(t, id, label, fn) {
  return div().id(id).flex_none().px(9).py(3).text_size(12).rounded(4).border(1).border_color(t.border)
    .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().role("button")
    .accessibility_label(label).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(fn).child(label);
}

export default class Stats extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    if (host.checking?.()) return;
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-stats");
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
    const {root} = current();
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

  body(t, v, members) {
    const out = v_flex().gap(2);
    const counters = h_flex().gap(36).items_start();
    for (const c of v.counters) {
      counters.child(v_flex().gap(2)
        .child(num(c.value == null ? "—" : String(c.value), 28, c.value == null ? t.dim : t.foreground))
        .child(text(c.label, 11, t.dim).font_semibold())
        .child(text(c.note, 11, t.muted).max_w(300)));
    }
    out.child(counters);
    const workers = members.filter(m => m.role === "worker");
    out.child(text(workers.filter(m => m.status === "working").length + "/" + workers.length
      + " workers actifs maintenant (état Herdr)", 12, t.muted).mt(6));

    out.child(title(t, "MISSIONS OUVERTES"));
    if (!v.active.length) out.child(empty(t, "Aucune mission ouverte."));
    for (const a of v.active) {
      out.child(h_flex().gap(10).items_center().min_h(20)
        .child(text(a.id, 12, t.foreground).flex_1().min_w_0().truncate())
        .child(text(a.status, 12, a.blocked ? t.blocked : t.muted).flex_none())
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
    const {space, r, root} = current();
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const v = statsView(data, Date.now());
    const members = r ? r.members : [];
    const header = h_flex().gap(10).items_center().px(20).py(12).border_b(1).border_color(t.border)
      .child(text("STATISTIQUES AMW", 15, t.foreground).font_semibold().flex_none())
      .child(text(v.state === "ok" ? "registre publié · calcul déterministe" : "", 12, t.muted).flex_1())
      .child(action(t, "close", "×", () => closeOverlay(props()?.overlay)));
    let body;
    if (!space) body = text("Ouvrir un espace.", 14, t.muted);
    else if (!state) body = text(root ? "Lecture…" : "Aucun pilote : pas de données.", 14, t.muted);
    else if (state.error) body = text(state.error, 13, t.muted);
    else if (v.state === "absent") body = text("Aucune donnée publiée. Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (v.state === "old") body = text("Statistiques indisponibles : données publiées par un bin/aw sans bloc stats. Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (v.state === "error") body = text("Statistiques indisponibles : " + v.reason, 14, t.muted);
    else body = this.body(t, v, members);
    const footer = h_flex().px(20).py(8).border_t(1).border_color(t.border)
      .child(text("Analyse plus poussée : demande-la au pilote dans son terminal · Échap ferme", 12, t.dim));
    return v_flex().id("root").size_full().bg(t.chrome)
      .child(header)
      .child(div().id("stats-scroll").flex_1().min_h_0().overflow_y_scrollbar().px(20).py(14).child(body))
      .child(footer);
  }
}
