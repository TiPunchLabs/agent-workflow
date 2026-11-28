import {View,div,image} from "gpui-kit";
import {h_flex} from "gpui-base";
export default class Brand extends View {
  render() {
    return h_flex().size_full().bg("#000000").px(16).gap(9).items_center()
      .child(image("mods/tp-brand/logo-lime.png").w(30).h(30))
      .child(div().text_size(16).font_semibold().text_color("#ffffff").child("TiPunch Labs"))
      .child(div().text_size(14).text_color("#aaaaaa").child("/"))
      .child(div().text_size(16).text_color("#a8cf3e").child("Herdr"));
  }
}
