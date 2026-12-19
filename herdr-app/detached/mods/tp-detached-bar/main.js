import {View, div} from "gpui-kit";
import {h_flex} from "gpui-base";
import {theme, props, run, checking, setWindowTitle, settings} from "herdr";
import {typeFor, typeset, control} from "./amw.js";

/*
 * Title bar of the detached AMW windows (mission 2026-12-18-attention-float, correction 2): on
 * GNOME/Wayland the window gets no system title bar, so the layout hides it ("titlebar": "none")
 * and this bar, in a `window_drag` block, moves the window (double-click maximizes). It draws the
 * window buttons the system does not: minimize, maximize, close. Each button stops its press so
 * it is never taken as a drag.
 */

const BUTTONS = [["min", "–", "Réduire", "window.minimize"], ["max", "□", "Agrandir", "window.maximize"],
  ["close", "×", "Fermer cette fenêtre", "window.close"]];

export default class DetachedBar extends View {
  init() {
    if (!checking()) setWindowTitle(props()?.title || "AMW");
  }

  render() {
    const t = theme();
    const type = typeFor(settings().theme);
    const bar = typeset(h_flex(), type, "body").id("bar").size_full().items_center().gap(6).px(12).bg(t.chrome).border_b(1).border_color(t.border)
      .child(typeset(div(), type, "group").text_size(12).text_color(t.muted).flex_1().min_w_0().truncate().child((props()?.title || "AMW") + " · fenêtre détachée"));
    for (const [id, glyph, label, command] of BUTTONS) {
      bar.child(control(div(), t, type, 4).id(id).flex_none().w(28).h(22).flex().items_center().justify_center()
        .text_size(13).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .role("button").accessibility_label(label).tooltip(label)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run(command))
        .child(glyph));
    }
    return bar;
  }
}
