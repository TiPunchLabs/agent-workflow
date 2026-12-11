import {View, div} from "gpui-kit";
import {v_flex, h_flex, TextView} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme, props, shared, setShared, layout, closeOverlay} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, attentionCounts, attentionGroups,
  attentionKey, waitText, agentStateText, decisionDetail, missingLine, parseKeys, keysSlot, followData,
  PICK_KEY, focusPilotCommand, focusAgentCommand, contextCommands, selectMissionWrite, runCommands, selectableHtml, selectionCopy} from "./amw.js";

/*
 * Attention Center (S3, F02/F03/F05): a dialog opened by `mod.open {name: "tp-attention"}` from the
 * header count, a toast or (S4) the palette. Read-only: it lists what waits for the owner (the same
 * attentionView() as the header and the missions column), shows a decision's recorded fields, and
 * navigates with S2 commands only (agent.focus, amw.selected, layout.show/select), through the
 * exported entry points of amw.js that S4 reuses. A caller can open a given decision by writing
 * pickDecisionWrite() (UI key amw.attention.pick) before OPEN_CENTER. The owner still answers in the
 * pilot's terminal; nothing here records, sends or changes a decision. The recorded fields of a
 * decision are native selectable text (TextView), so the owner can select and copy them.
 */

const SEEN_KEY = "tp-attention.seen";
const TICK_MS = 60000;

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

function text(value, size, color) {
  return div().text_size(size).text_color(color).child(value);
}

/** A small action; mouse down stopped so the dialog never takes it as a drag. `quiet`: a text link. */
function action(t, id, label, fn, strong = false, quiet = false) {
  return div().id(id).flex_none().px(quiet ? 4 : 9).py(3).text_size(12).rounded(4).border(1)
    .border_color(quiet ? t.chrome : strong ? t.foreground : t.border).text_color(strong ? t.foreground : t.muted)
    .hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().role("button").accessibility_label(label)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(fn).child(label);
}

/**
 * A recorded value the owner can select and copy, native TextView. A settled selection is also copied
 * to the clipboard, as Herdr's terminals do (copy_on_select); the whole field copies the recorded value
 * exactly (selectionCopy). Mouse down stopped so a drag selects text instead of moving the dialog.
 */
function selectable(id, value, size, color) {
  return div().id(id + "-box").text_size(size).text_color(color).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .child(TextView.html(id, selectableHtml(value)).selectable(true)
      .on_selection_change((sel, cx) => {
        const copy = selectionCopy(value, sel?.text);
        if (copy) cx.write_to_clipboard(copy);
      }));
}

/** A titled block of the decision view; nothing when the field is empty. */
function field(t, id, title, value, emphasis = false, size = 14, color = t.foreground) {
  if (!value) return null;
  return v_flex().gap(3)
    .child(text(title, 11, emphasis ? t.blocked : t.dim).font_semibold())
    .child(selectable(id, value, size, color).w_full());
}

const NEEDS_OWNER = new Set(["decision", "blocked", "awaiting_decision", "owner"]);

export default class AttentionCenter extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.pick = "";
    this.seen = undefined;
    this.keys = [];
    if (host.checking?.()) return;
    this.life = followData(host, cx, () => current().root, cx => { this.dirty = true; cx.notify(); }, "tp-attention");
    // Wait durations move with the clock: one redraw a minute while open (cancellable timer, AC-P4).
    cx.spawn(async cx => {
      for (;;) {
        await this.life.sleep(cx, TICK_MS);
        if (this.life.dead) return;
        cx.notify();
      }
    });
  }

  /** Remembers what was on screen (« nouveau » next time), then releases every wait (AC-P4). */
  async close() {
    if (this.slot && this.seen !== undefined) {
      try { localStorage.setItem(this.slot, JSON.stringify(this.keys)); } catch {}
    }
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

  close_() {
    closeOverlay(props()?.overlay);
  }

  /** The keys seen at the previous opening, read once per data root (null: first use, nothing new). */
  seenFor(root) {
    const slot = keysSlot(SEEN_KEY, root);
    if (this.slot !== slot) {
      this.slot = slot;
      let stored = null;
      try { stored = parseKeys(localStorage.getItem(slot)); } catch {}
      this.seen = stored ? new Set(stored) : null;
    }
    return this.seen;
  }

  /** Selection of the S2 mission list (UI state only). */
  select(id, r) {
    const w = selectMissionWrite(id, r?.mission || "");
    setShared(w.key, w.value);
  }

  /** Closes the center, then moves the keyboard (a focus run before the close went back to the dialog's opener). */
  go(commands) {
    this.close_();
    runCommands(run, commands);
  }

  /** Report or Validation tab of the mission, when the layout has the S2 context column. */
  context(id, r, tab) {
    this.select(id, r);
    this.go(contextCommands(tab));
  }

  /** The pilot's terminal: where every answer is typed. */
  pilotButton(t, r, id) {
    const c = focusPilotCommand(r);
    return c ? action(t, id, "Répondre au pilote ↗", () => this.go(c), true) : null;
  }

  /** Mission-level links (S2 selection and context tabs), once per mission. */
  missionLinks(t, id, r, prefix) {
    const row = h_flex().gap(6).items_center().flex_none();
    row.child(action(t, prefix + "-mission", "Mission", () => this.select(id, r), false, true));
    if (find(layout(), "ctx-report")) row.child(action(t, prefix + "-report", "Rapport", () => this.context(id, r, "report"), false, true));
    if (find(layout(), "ctx-validation")) row.child(action(t, prefix + "-validation", "Validation", () => this.context(id, r, "validation"), false, true));
    return row;
  }

  row(t, i, n, r, now) {
    const key = attentionKey(i);
    const fresh = this.seen && !this.seen.has(key);
    const strong = NEEDS_OWNER.has(i.kind);
    const meta = [i.id || "", waitText(i, now) || agentStateText(i, now)].filter(Boolean).join(" · ");
    const head = h_flex().gap(8).items_center()
      .child(text(i.label || i.kind, 12, strong ? t.blocked : t.muted).font_semibold().flex_none());
    if (meta) head.child(text(meta, 12, t.muted).min_w_0());
    if (fresh) head.child(text("nouveau", 11, t.accent).flex_none());
    const box = v_flex().id("item-" + n).gap(4).px(12).py(8).border_l(2).border_color(strong ? t.blocked : t.border)
      .bg(t.raised).child(head).child(text(i.text, 14, t.foreground).w_full());
    if (i.recommendation) box.child(text("Recommandation du pilote : " + i.recommendation, 13, t.muted).w_full());
    if (i.kind === "decision") box.child(h_flex().child(action(t, "it" + n + "-open", "Voir la décision →", (_e, cx) => { this.pick = key; cx.notify(); })));
    else if (i.kind === "dialog" && i.address) box.child(h_flex().child(action(t, "it" + n + "-agent", "Voir l'agent ↗", () => this.go(focusAgentCommand(i.address)))));
    return box;
  }

  list(t, view, data, r, now) {
    const body = v_flex().gap(14);
    if (!view.items.length) return body.child(text("Rien en attente. Aucune intervention n'est nécessaire.", 14, t.muted));
    attentionGroups(view, data).forEach((g, gi) => {
      const title = g.mission ? (g.project ? g.project + " · " : "") + g.title : "Général";
      const head = h_flex().gap(10).items_center().child(text(title.toUpperCase(), 11, t.dim).font_semibold().flex_1().min_w_0());
      if (g.mission) head.child(this.missionLinks(t, g.mission, r, "g" + gi));
      const grp = v_flex().gap(6).child(head);
      g.items.forEach((i, k) => grp.child(this.row(t, i, gi * 100 + k, r, now)));
      body.child(grp);
    });
    return body;
  }

  decision(t, item, data, r, now) {
    const back = action(t, "back", "← Liste", (_e, cx) => { this.pick = ""; cx.notify(); });
    const d = item ? decisionDetail(data, item) : null;
    if (!d) return v_flex().gap(10).child(back).child(text("Cette décision n'est plus ouverte : elle a été traitée dans le registre.", 14, t.muted));
    const m = data?.missions?.[item.mission];
    const head = [item.project, typeof m?.title === "string" && m.title ? m.title : item.mission].filter(Boolean).join(" · ");
    // The id stands alone so a copy never takes the wait text, which moves every minute.
    const wait = waitText(item, now);
    const meta = h_flex().gap(4).items_center();
    if (d.id) meta.child(selectable("dv-id-" + d.id, d.id, 12, t.dim).flex_none());
    if (wait) meta.child(text((d.id ? "· " : "") + wait, 12, t.dim));
    const key = "dv-" + attentionKey(item) + "-";
    const v = v_flex().gap(14)
      .child(h_flex().gap(10).items_center().child(back).child(text(head, 12, t.muted).min_w_0()))
      .child(meta);
    v.child(field(t, key + "question", "QUESTION", d.question) || text("Question non enregistrée.", 13, t.dim));
    // Order (visual review F6): the choice and what each option changes, then evidence, the action last.
    for (const f of [field(t, key + "recommendation", "RECOMMANDATION DU PILOTE", d.recommendation, true),
      field(t, key + "alternative", "ALTERNATIVE", d.alternative),
      field(t, key + "consequences", "CONSÉQUENCES", d.consequences)]) if (f) v.child(f);
    const missing = missingLine(d.missing);
    if (missing) v.child(text(missing, 12, t.dim));
    const evidence = field(t, key + "evidence", "PREUVES", d.evidence, false, 13, t.muted);
    if (evidence) v.child(evidence);
    v.child(v_flex().gap(6).pt(12).border_t(1).border_color(t.border)
      .child(text("ACTION ATTENDUE", 11, t.dim).font_semibold())
      .child(text("Répondre dans le terminal du pilote. Ce centre n'enregistre aucune réponse.", 14, t.foreground).w_full())
      .child(h_flex().gap(6).items_center().child(this.pilotButton(t, r, "dv-pilot") || div()).child(this.missionLinks(t, item.mission, r, "dv"))));
    return v;
  }

  render(cx) {
    this.sync(cx);
    // A decision asked by another caller (pickDecisionWrite): show it once, then clear the request.
    const asked = shared(PICK_KEY);
    if (typeof asked === "string" && asked) {
      this.pick = asked;
      setShared(PICK_KEY, "");
    }
    const t = theme();
    const now = Date.now();
    const {space, r, root} = current();
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const view = attentionView(data, "", r ? r.members : []);
    const counts = data ? attentionCounts(view) : null;
    if (counts) {
      this.seenFor(root);
      this.keys = view.items.map(attentionKey);
    }
    const n = counts ? counts.total : null;
    const projects = new Set(view.items.map(i => i.project).filter(Boolean)).size;
    const header = h_flex().gap(10).items_center().px(20).py(12).border_b(1).border_color(t.border)
      .child(text(n == null ? "ATTENTION —" : n ? "ATTENTION · " + n : "ATTENTION", 15, n ? t.blocked : t.foreground).font_semibold().flex_none())
      .child(text(n ? projects + " projet" + (projects > 1 ? "s" : "") : "", 12, t.muted).flex_1());
    const pilot = this.pilotButton(t, r, "pilot");
    if (pilot) header.child(pilot);
    header.child(action(t, "close", "×", () => this.close_()));
    let body;
    if (!space) body = text("Ouvrir un espace.", 14, t.muted);
    else if (!state) body = text(root ? "Lecture…" : "Aucun pilote : pas de données.", 14, t.muted);
    else if (state.error) body = text(state.error, 13, t.muted);
    else if (!data) body = text("Aucune donnée publiée (" + root + "/.amw-herdr.json absent). Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (view.outdated) body = text(view.summary, 14, t.muted);
    else if (this.pick) body = this.decision(t, view.items.find(i => attentionKey(i) === this.pick), data, r, now);
    else body = this.list(t, view, data, r, now);
    const footer = h_flex().px(20).py(8).border_t(1).border_color(t.border)
      .child(text("Réponse : toujours dans le terminal du pilote · Échap ferme", 12, t.dim));
    return v_flex().id("root").size_full().bg(t.chrome)
      .child(header)
      .child(div().id("att-scroll").flex_1().min_h_0().overflow_y_scrollbar().px(20).py(14).child(body))
      .child(footer);
  }
}
