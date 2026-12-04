import {View, div} from "gpui-kit";
import {h_flex} from "gpui-base";
import {layout, run, theme} from "herdr";

// Header of the tipunch-native context stack. The built-in "tabs" strip labels children
// "1", "2"… (sandbox probe V3, herdr-app 0.1.20), so this strip names them.
const STACK = "context";
const TABS = [["ctx-validation", "Validation"], ["ctx-files", "Files"], ["ctx-changes", "Changes"], ["ctx-report", "Report"]];

/** Finds a layout node by id. */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class ContextTabs extends View {
  render() {
    const t = theme();
    const active = find(layout(), STACK)?.active || TABS[0][0];
    const bar = h_flex().size_full().bg(t.chrome).px(10).gap(2).items_end().border_b(1).border_color(t.border);
    for (const [id, label] of TABS) {
      const on = id === active;
      bar.child(div().id("tab-" + id).px(10).py(5).text_size(12).border_b(2).border_color(on ? t.accent : t.chrome)
        .text_color(on ? t.foreground : t.muted).hover(s => s.text_color(t.foreground)).cursor_pointer()
        .role("tab").accessibility_label("Onglet " + label)
        .on_click(() => run("layout.select", {stack: STACK, child: id})).child(label));
    }
    return bar;
  }
}
