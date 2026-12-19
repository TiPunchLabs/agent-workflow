/*
 * Identity descriptor of the AMW top bar (mission 2026-12-18-amw-papier, PD-7). Data only: names,
 * asset paths, sizes and colour ROLES (see ROLE_FALLBACK in shared/amw.js), never a colour value.
 * Changing the identity = editing this file and the assets in mods/tp-brand/, not main.js.
 * Identities are keyed by style (styleOf() in shared/amw.js: tipunch-ink → tipunch, any other
 * theme → papier); typography is TYPE in shared/amw.js, shared by every tp-* mod.
 * Herdr App cannot import JSON in a mod (checked on 0.1.21), hence a data-only module.
 */
export default {
  identities: {
    // Papier charter v1: Pli + MW wordmark, condensed type, square shapes. The top bar shows the logo only
    // (mission 2026-12-19-amw-topbar-name): the name is kept as data, in the accessible name and tooltip.
    papier: {
      style: "papier",
      name: "Agent Mission Workflow",
      // PD-17 (owner request): a credit, not a second logo. Drawn at the end of the bottom status bar
      // (tp-status, revision 2026-12-19); also in the wordmark's accessible name and tooltip.
      credit: "by TiPunch Labs",
      accessible: "AMW — Agent Mission Workflow, by TiPunch Labs",
      wordmark: {light: "mods/tp-brand/logo/AMW-Light.png", dark: "mods/tp-brand/logo/AMW-Dark.png", ratio: 352 / 104, max: 48},
      symbol: {file: "mods/tp-brand/logo/Pli.png", ratio: 124 / 104, below: 24},
      clearance: 0.25,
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
