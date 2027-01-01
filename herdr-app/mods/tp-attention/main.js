import {View, div, PathBuilder} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, readTextFile, run, theme, settings, props, shared, setShared, layout, closeOverlay} from "herdr";
import * as host from "herdr";
import {roster, dataRoot, loadMission, loadGuard, guardedRefresh, attentionView, attentionCounts, attentionGroups,
  attentionKey, waitText, agentStateText, decisionDetail, missingLine, parseKeys, keysSlot, followData,
  PICK_KEY, focusPilotCommand, focusAgentCommand, contextCommands, selectMissionWrite, runCommands,
  copyableId, COPIED_MS, dialogBox, dialogSizeButtons, resizableDialog, ATTENTION_MOD, isDetached, launchWindow, handoffToMain,
  followMain, mainWindowState, detachedSpace, detachedHint, DETACH_PICK_KEY, detachPick,
  role, typeFor, typeset, control, needsDecision, DECISION_KINDS} from "./amw.js";

/*
 * Attention Center (S3, F02/F03/F05): a dialog opened by `mod.open {name: "tp-attention"}` from the
 * header count, a toast or (S4) the palette. Read-only: it lists what waits for the owner (the same
 * attentionView() as the header and the missions column), shows a decision's recorded fields, and
 * navigates with S2 commands only (agent.focus, amw.selected, layout.show/select), through the
 * exported entry points of amw.js that S4 reuses. A caller can open a given decision by writing
 * pickDecisionWrite() (UI key amw.attention.pick) before OPEN_CENTER. The owner still answers in the
 * pilot's terminal; nothing here records, sends or changes a decision.
 */

const SEEN_KEY = "tp-attention.seen";

/** A native path filling its parent (the resize grip). */
function paint(path, color) {
  return globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
}

/** GPUI builders lent to the shared resizable-dialog helper of amw.js (owner request A2). */
const KIT = {div, h_flex, v_flex, PathBuilder, paint, closeOverlay};
const TICK_MS = 60000;

/** The space read and its data root. `main`: a detached window's mainWindowState(), null in the main window. */
function current(main = null) {
  const space = main ? detachedSpace(spaces(), terminals(), main) : spaces().find(s => s.active);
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

/** Type of the active theme (typeFor), set at the start of each render: the helpers below read it. */
let TY = null;

/** A block or field heading: semibold, the group face under Papier. */
const heading = (value, size, color) => typeset(text(value, size, color).font_semibold(), TY, "group");

/** A small action; mouse down stopped so the dialog never takes it as a drag. `quiet`: a text link. */
function action(t, id, label, fn, strong = false, quiet = false) {
  return control(div(), t, TY, 4).id(id).flex_none().px(quiet ? 4 : 9).py(3).text_size(12).border(1)
    .border_color(quiet ? t.chrome : strong ? t.foreground : t.border).text_color(strong ? t.foreground : t.muted)
    .hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().role("button").accessibility_label(label)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(fn).child(label);
}

/** A titled block of the decision view; nothing when the field is empty. */
function field(t, title, value, emphasis = false) {
  if (!value) return null;
  return v_flex().gap(3)
    .child(heading(title, 11, emphasis ? role(t, "attentionText") : t.dim))
    .child(text(value, 14, t.foreground).w_full());
}

const NEEDS_OWNER = new Set(["decision", "blocked", "awaiting_decision", "owner"]);

export default class AttentionCenter extends View {
  init(_props, cx) {
    this.state = null;
    this.guard = loadGuard();
    this.pick = "";
    this.seen = undefined;
    this.keys = [];
    // Its own OS window (mission 2026-12-18-attention-float): read-only, actions only toward the main window.
    this.detached = isDetached(props());
    this.main = this.detached ? mainWindowState(null, null) : null;
    if (host.checking?.()) return;
    this.life = followData(host, cx, () => current(this.main).root, cx => { this.dirty = true; cx.notify(); }, "tp-attention");
    if (this.detached) followMain(host, cx, ATTENTION_MOD, this.life, spaces, (main, cx) => {
      // A new « Détacher » shows the item read there; « ← Liste » stays possible afterwards.
      if (main.at !== this.main.at) this.pick = main.pick;
      this.main = main;
      cx.notify();
    });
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

  /**
   * A decision id as a button: one click copies exactly the id (owner scope change 2026-12-11),
   * then « copié » shows for COPIED_MS. The click stops there: the row's own click never runs.
   */
  idChip(t, id, key, size) {
    const done = this.copied === key;
    return typeset(control(div(), t, TY), TY, "code").id("copy-" + key).flex_none().text_size(size).text_color(done ? role(t, "link") : t.muted)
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

  /** « Détacher »: the center's own OS window starts (or stays, if it runs), then the dialog closes. */
  detach() {
    setShared(DETACH_PICK_KEY, detachPick(this.pick));
    launchWindow(host, "detach", ATTENTION_MOD).catch(() => {});
    this.close_();
  }

  /** « Rattacher »: the dialog opens in the main window, then this OS window closes. */
  reattach(cx) {
    // This window closes only once the dialog is open in the main window (review 1 F1).
    cx.spawn(async c => {
      if (await handoffToMain(host, ATTENTION_MOD)) {
        run("window.close");
        return;
      }
      this.handoffFailed = true;
      c.notify();
    });
  }

  /** The pilot's terminal: where every answer is typed. Not from a detached window (another home). */
  pilotButton(t, r, id) {
    if (this.detached) return null;
    const c = focusPilotCommand(r);
    return c ? action(t, id, "Répondre au pilote ↗", () => this.go(c), true) : null;
  }

  /** Mission-level links (S2 selection and context tabs), once per mission. */
  missionLinks(t, id, r, prefix) {
    const row = h_flex().gap(6).items_center().flex_none();
    if (this.detached) return row;
    row.child(action(t, prefix + "-mission", "Mission", () => this.select(id, r), false, true));
    if (find(layout(), "ctx-report")) row.child(action(t, prefix + "-report", "Rapport", () => this.context(id, r, "report"), false, true));
    if (find(layout(), "ctx-validation")) row.child(action(t, prefix + "-validation", "Validation", () => this.context(id, r, "validation"), false, true));
    return row;
  }

  row(t, i, n, r, now) {
    const key = attentionKey(i);
    const fresh = this.seen && !this.seen.has(key);
    // PD-11: under Papier the same decision kinds as everywhere else (dialog included).
    const strong = (TY ? DECISION_KINDS : NEEDS_OWNER).has(i.kind);
    const id = copyableId(i);
    const meta = [id ? "" : i.id || "", waitText(i, now) || agentStateText(i, now)].filter(Boolean).join(" · ");
    const head = h_flex().gap(8).items_center()
      .child(text(i.label || i.kind, 12, strong ? role(t, "attentionText") : t.muted).font_semibold().flex_none());
    if (id) head.child(this.idChip(t, id, "it-" + n, 12));
    if (meta) head.child(text(meta, 12, t.muted).min_w_0());
    if (fresh) head.child(text("nouveau", 11, role(t, "link")).flex_none());
    const box = v_flex().id("item-" + n).gap(4).px(12).py(8).border_l(2).border_color(strong ? role(t, "attentionText") : t.border)
      .bg(t.raised).child(head).child(text(i.text, 14, t.foreground).w_full());
    if (i.recommendation) box.child(text("Recommandation du pilote : " + i.recommendation, 13, t.muted).w_full());
    if (i.kind === "decision") box.child(h_flex().child(action(t, "it" + n + "-open", "Voir la décision →", (_e, cx) => { this.pick = key; cx.notify(); })));
    else if (i.kind === "dialog" && i.address && !this.detached) box.child(h_flex().child(action(t, "it" + n + "-agent", "Voir l'agent ↗", () => this.go(focusAgentCommand(i.address)))));
    return box;
  }

  list(t, view, data, r, now) {
    const body = v_flex().gap(14);
    if (!view.items.length) return body.child(text("Rien en attente. Aucune intervention n'est nécessaire.", 14, t.muted));
    attentionGroups(view, data).forEach((g, gi) => {
      const title = g.mission ? (g.project ? g.project + " · " : "") + g.title : "Général";
      const head = h_flex().gap(10).items_center().child(heading(title.toUpperCase(), 11, t.dim).flex_1().min_w_0());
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
    const wait = waitText(item, now);
    const meta = h_flex().gap(8).items_center();
    const id = copyableId(item);
    if (id) meta.child(this.idChip(t, id, "dv", 12));
    if (wait) meta.child(text(wait, 12, t.dim));
    const v = v_flex().gap(14)
      .child(h_flex().gap(10).items_center().child(back).child(text(head, 12, t.muted).min_w_0()))
      .child(meta);
    v.child(field(t, "QUESTION", d.question) || text("Question non enregistrée.", 13, t.dim));
    // Order (visual review F6): the choice and what each option changes, then evidence, the action last.
    for (const f of [field(t, "RECOMMANDATION DU PILOTE", d.recommendation, true), field(t, "ALTERNATIVE", d.alternative),
      field(t, "CONSÉQUENCES", d.consequences)]) if (f) v.child(f);
    const missing = missingLine(d.missing);
    if (missing) v.child(text(missing, 12, t.dim));
    if (d.evidence) v.child(v_flex().gap(3)
      .child(heading("PREUVES", 11, t.dim)).child(text(d.evidence, 13, t.muted).w_full()));
    v.child(v_flex().gap(6).pt(12).border_t(1).border_color(t.border)
      .child(heading("ACTION ATTENDUE", 11, t.dim))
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
    TY = typeFor(settings().theme);
    const kit = {...KIT, type: TY};
    const now = Date.now();
    const {space, r, root} = current(this.main);
    const state = this.state?.key === JSON.stringify([root, ""]) ? this.state : null;
    const data = state?.data || null;
    const view = attentionView(data, "", r ? r.members : []);
    const counts = data ? attentionCounts(view) : null;
    if (counts) {
      this.seenFor(root);
      this.keys = view.items.map(attentionKey);
    }
    const n = counts ? counts.total : null;
    // Resizable panel (owner request A2, same helper as tp-stats): the size lasts while it is open.
    const viewport = globalThis.window?.viewport_size?.() || {width: 0, height: 0};
    if (!this.detached) dialogBox(this, viewport);
    const overlay = props()?.overlay;
    const projects = new Set(view.items.map(i => i.project).filter(Boolean)).size;
    const header = h_flex().gap(10).items_center().px(20).py(12).border_b(1).border_color(t.border)
      // PD-9 (Papier): the attention ink only when a decision-kind item waits.
      .child(heading(n == null ? "ATTENTION —" : n ? "ATTENTION · " + n : "ATTENTION", 15,
        n && (!TY || needsDecision(view.items)) ? role(t, "attentionText") : t.foreground).flex_none())
      .child(text(n ? projects + " projet" + (projects > 1 ? "s" : "") : "", 12, t.muted).flex_1());
    const pilot = this.pilotButton(t, r, "pilot");
    if (pilot) header.child(pilot);
    if (this.detached) {
      // One action (visual review 1 F3): back to the main window's dialog, then this window closes.
      header.child(action(t, "attach", "Rattacher", (_e, cx) => this.reattach(cx))
        .tooltip("Rouvrir dans la fenêtre principale et fermer cette fenêtre"));
      if (this.handoffFailed) header.child(text("Fenêtre principale injoignable : cette fenêtre reste ouverte", 12, role(t, "danger")).flex_none());
    } else {
      header.child(dialogSizeButtons(kit, t, this, viewport))
        .child(action(t, "detach", "Détacher ↗", () => this.detach()))
        .child(action(t, "close", "×", () => this.close_()));
    }
    const hint = this.detached ? detachedHint(r, terminals(), spaces()) : "";
    let body;
    if (!space) body = text("Ouvrir un espace.", 14, t.muted);
    else if (!state) body = text(root ? "Lecture…" : "Aucun pilote : pas de données.", 14, t.muted);
    else if (state.error) body = text(state.error, 13, TY ? role(t, "danger") : t.muted);
    else if (!data && hint) body = text(hint, 14, t.muted);
    else if (!data) body = text("Aucune donnée publiée (" + root + "/.amw-herdr.json absent). Dans le terminal du pilote : bin/aw herdr publish.", 14, t.muted);
    else if (view.outdated) body = text(view.summary, 14, t.muted);
    else if (this.pick) body = this.decision(t, view.items.find(i => attentionKey(i) === this.pick), data, r, now);
    else body = this.list(t, view, data, r, now);
    const scroll = div().id("att-scroll").flex_1().min_h_0().overflow_y_scrollbar().px(20).py(14).child(body);
    if (this.detached) {
      return typeset(v_flex(), TY, "body").id("root").size_full().bg(t.chrome).child(header).child(scroll)
        .child(h_flex().px(20).py(8).border_t(1).border_color(t.border)
          .child(text("Fenêtre détachée, lecture seule · pour répondre : le terminal du pilote, dans la fenêtre principale", 12, t.dim)));
    }
    const footer = h_flex().px(20).py(8).border_t(1).border_color(t.border)
      .child(text("Réponse : toujours dans le terminal du pilote · Échap ferme", 12, t.dim));
    return resizableDialog(kit, t, this, viewport, overlay, [typeset(header, TY, "body"), typeset(scroll, TY, "body"),
      typeset(footer, TY, "body").child(text("coin ↘ : redimensionner", 11, t.dim).ml_auto())]);
  }
}
