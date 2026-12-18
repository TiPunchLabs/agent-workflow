/*
 * Identity descriptor of the AMW top bar (mission 2026-12-18-amw-papier, PD-7). Data only: names,
 * asset paths, sizes and colour ROLES (see ROLE_FALLBACK in shared/amw.js), never a colour value.
 * Changing the identity = editing this file and the assets in mods/tp-brand/, not main.js.
 * `themes` maps a theme name (settings().theme) to an identity; any other theme gets `default`.
 * Herdr App cannot import JSON in a mod (checked on 0.1.21), hence a data-only module.
 */
export default {
  default: "papier",
  themes: {"papier-light": "papier", "papier-dark": "papier", "tipunch-ink": "tipunch"},
  identities: {
    // Papier charter v1: Pli + MW wordmark, expanded name, condensed type, square shapes.
    papier: {
      style: "papier",
      name: "Agent Mission Workflow",
      accessible: "AMW — Agent Mission Workflow",
      wordmark: {light: "mods/tp-brand/logo/AMW-Light.png", dark: "mods/tp-brand/logo/AMW-Dark.png", ratio: 352 / 104, max: 48},
      symbol: {file: "mods/tp-brand/logo/Pli.png", ratio: 124 / 104, below: 24},
      clearance: 0.25,
      fonts: {title: "Anton", group: "Barlow Condensed", body: "Barlow Semi Condensed", code: "JetBrains Mono"},
      toggles: {style: "pane"},
    },
    // The historical TiPunch look, kept for themes/tipunch-ink.json (pixel-identical to before).
    tipunch: {
      style: "tipunch",
      name: "TiPunch Labs",
      accessible: "TiPunch Labs — AMW",
      wordmark: {file: "mods/tp-brand/logo-lime.png", w: 38, h: 30},
      parts: [
        {text: "TiPunch Labs", role: "text", size: 16, semibold: true},
        {text: "/", role: "brandSeparator", size: 14},
        {product: {native: "AMW", classic: "Herdr"}, role: "link", size: 16},
      ],
      toggles: {style: "icon", sidebar: "mods/tp-brand/panel-left.svg", validation: "mods/tp-brand/panel-right.svg"},
    },
  },
};
