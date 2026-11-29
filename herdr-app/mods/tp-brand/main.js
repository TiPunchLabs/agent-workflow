import {View,div,image,svg} from "gpui-kit";
import {h_flex} from "gpui-base";
import {layout,run,theme} from "herdr";

const COLUMNS = {
  sidebar: {side: "gauche", keys: "Ctrl+Shift+G", icon: "mods/tp-brand/panel-left.svg"},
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

export default class Brand extends View {
  render() {
    const t = theme();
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
