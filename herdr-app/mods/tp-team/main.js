import {View, div} from "gpui-kit";
import {v_flex, h_flex} from "gpui-base";
import {agents, spaces, terminals, theme, settings, run, setAgentOrder, props, layoutOptions, layout, shared, setShared} from "herdr";
import {ROLE_GROUPS, STATUS_TEXT, roster, pilotHint, cardTitle, isNative, role as colour, typeFor, typeset, control,
  COLLAPSED_KEY, collapsedOf, toggleCollapsed, teamSize, resizeStep, teamSummary, sectionHead} from "./amw.js";

function shortMission(id) {
  return id ? id.slice(id.lastIndexOf("/") + 1) : "";
}

export default class Team extends View {
  /** Sizes the 01 block to its state (layout.resize is a UI click): its heading when collapsed, else the rest. */
  fit(type) {
    const step = resizeStep(layout(), "agents", teamSize(shared(COLLAPSED_KEY), type), this.sizeGuard, shared("layout"));
    this.sizeGuard = step.guard;
    if (step.args) run("layout.resize", step.args);
  }

  render(cx) {
    const t = theme();
    const type = typeFor(settings().theme);
    const collapsed = collapsedOf(shared(COLLAPSED_KEY), "agents");
    // Out of render: the state comes from a click or a restart, not from a host event.
    cx?.spawn(async () => this.fit(type));
    const space = spaces().find(s => s.active);
    const r = space ? roster(terminals(), agents(), space.id) : null;
    const head = sectionHead({div, h_flex}, t, type, {id: "agents", collapsed,
      summary: r ? (s => ({text: s.text, attention: s.waiting > 0}))(teamSummary(r.members)) : null,
      onToggle: () => setShared(COLLAPSED_KEY, toggleCollapsed(shared(COLLAPSED_KEY), "agents"))});
    // tipunch-native option idle_workers = false: workers and reviewers that are not working
    // or waiting are counted but not listed (the pilot is always listed).
    const quiet = isNative(props()) && layoutOptions().idle_workers === false;
    const listed = m => !quiet || m.role === "pilot" || m.status === "working" || m.status === "blocked";
    if (collapsed) {
      // Collapsed: same padding as 04's heading (collapsedPx), no scroll area; agent navigation keeps its order.
      if (r) setAgentOrder(ROLE_GROUPS.flatMap(([role]) => r.members.filter(m => m.role === role && listed(m)).map(m => m.address)));
      return typeset(v_flex().size_full().px(12).py(10).bg(t.chrome), type, "body").child(head);
    }
    const root = typeset(v_flex().size_full().p(12).gap(9).bg(t.chrome).overflow_y_scrollbar(), type, "body");
    root.child(head);
    if (!space) return root.child("Sélectionner un espace.");
    const order = [];
    for (const [role, title] of ROLE_GROUPS) {
      const all = r.members.filter(m => m.role === role);
      const group = all.filter(listed);
      if (role === "unassigned" && !all.length) continue;
      root.child(div().text_color(t.muted).child(title + " · " + all.length + (group.length < all.length ? " (" + (all.length - group.length) + " masqués)" : "")));
      if (role === "pilot" && r.problem) root.child(div().text_size(12).text_color(colour(t, "danger")).child(pilotHint(r)));
      for (const m of group) {
        order.push(m.address);
        const card = control(v_flex(), t, type).id("focus-" + m.address).p(8).gap(5).bg(t.surface)
          .hover(s => s.bg(t.hover)).when(type, el => el.border(1).border_color(t.border))
          .on_click(() => run("agent.focus", {terminal: m.address}));
        card.child(typeset(div().font_semibold().text_size(15), type, "group").child(cardTitle(m)));
        card.child(div().text_size(12).text_color(t[m.status] || t.muted)
          .child(m.program + " · " + (STATUS_TEXT[m.status] || m.status)));
        const detail = [m.address, role === "pilot" ? shortMission(r.mission) : shortMission(m.mission)].filter(Boolean).join(" · ");
        card.child(typeset(div().text_size(11).text_color(t.dim), type, "code").child(detail));
        if (role === "unassigned") card.child(typeset(div().text_size(11).text_color(t.dim), type, "code")
          .child("bin/aw herdr label " + m.address + " worker|reviewer"));
        root.child(card);
      }
    }
    setAgentOrder(order);
    return root;
  }
}
