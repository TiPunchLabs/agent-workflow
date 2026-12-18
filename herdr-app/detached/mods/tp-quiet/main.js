import {View, div} from "gpui-kit";
import {props, closeOverlay, checking} from "herdr";

/*
 * Toast mod of the detached AMW windows (mission 2026-12-18-attention-float, D-S0-3): the main window
 * already notifies; a detached window closes every notification at once so nothing is doubled.
 */
export default class Quiet extends View {
  init() {
    if (!checking()) closeOverlay(props()?.overlay);
  }

  render() {
    return div();
  }
}
