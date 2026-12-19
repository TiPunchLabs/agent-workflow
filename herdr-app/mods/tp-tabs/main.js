import {View, div} from "gpui-kit";
import {h_flex} from "gpui-base";
import {layout, run, theme, settings} from "herdr";
import {role, typeFor, typeset, control} from "./amw.js";

// Header of the tipunch-native context stack. The built-in "tabs" strip labels children
// "1", "2"… (sandbox probe V3, herdr-app 0.1.20), so this strip names them.
// Tabs are the stack's own children (hidden ones skipped), so removing a block from the layout
// removes its tab: dropping Changes stays a one-block layout edit.
const STACK = "context";
const LABELS = {"ctx-validation": "Validation", "ctx-files": "Files", "ctx-changes": "Changes", "ctx-report": "Report"};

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
    const stack = find(layout(), STACK);
    const tabs = (stack?.children ?? []).filter(c => c?.id && !c.hidden).map(c => [c.id, LABELS[c.id] || c.id]);
    const active = stack?.active || tabs[0]?.[0];
    const type = typeFor(settings().theme);
    const bar = typeset(h_flex(), type, "body").size_full().bg(t.chrome).px(10).gap(2).items_end().border_b(1).border_color(t.border);
    for (const [id, label] of tabs) {
      const on = id === active;
      // Papier (visual review 1 F5): the active tab is a solid fill with its own ink, kept when pressed
      // or hovered (white on the pressed fill would not read); historical: the link underline.
      const tab = type && on
        ? control(div(), t, type, 0, false).bg(role(t, "primary")).text_color(role(t, "onPrimary")).border_b(2).border_color(role(t, "primary"))
        : control(div(), t, type).border_b(2).border_color(on ? role(t, "link") : t.chrome)
          .text_color(on ? t.foreground : t.muted).hover(s => s.text_color(t.foreground));
      bar.child(tab.id("tab-" + id).px(10).py(5).text_size(12).cursor_pointer()
        .role("tab").accessibility_label("Onglet " + label)
        .on_click(() => run("layout.select", {stack: STACK, child: id})).child(label));
    }
    return bar;
  }
}
