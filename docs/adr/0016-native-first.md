# 0016. Native First — Extend Second — Build Last

🇬🇧 **English** | 🇫🇷 [Français](0016-native-first.fr.md)

- Status: Accepted
- Date: 2026-12-04

## Context

The AMW Native Herdr Evolution programme (S1–S4, merged in PR #13, #15, #16, #17) moved the
pilot window onto capabilities Herdr App already ships: the `files` and `changes` mods, `stack`
tabs, layout options, `mod.open` overlays, `notify`, the command palette (`mod.json` `palette`)
and `TextView.markdown`. Each step first checked what the platform really offers (versions,
sandbox probes) and then wrote only the missing part. That is why there is no AMW palette,
settings screen, file browser, diff viewer, Markdown renderer or metrics collector in this
repository. The rule was applied step by step but written nowhere, so a future mission could
rebuild something the platform already has.

## Decision

When a mission changes AMW itself (its window, its tooling, its workflow), the pilot frames it
in this order and writes the result in `mission.md`:

1. Name the need.
2. Look for a native capability (Herdr App, herdr-core, Claude Code, Codex) and check that it
   really works in the installed version, in a sandbox if needed.
3. Reuse it when it brings real value; replace or simplify an existing AMW mechanism when it can.
4. Write a light adaptation when the native part is close but not enough.
5. Build a specific feature only when the native capabilities are insufficient.
6. Record the trade-off: what was reused, adapted, built, and why.

The rule lives in one place in the pilot's instructions (`CLAUDE.md` §2, step 1). It adds no
skill, no governance file and no automated watch of new platform versions.

## Consequences

- Framing an AMW evolution starts with a short capability check; versions are checked, not
  upgraded, unless the mission says so.
- A native capability that is documented but not demonstrated counts as « to explore », not
  as adopted.
- Project missions (sites, applications, content) are not affected.
- Evidence of the programme: `evidence/missions/2026-12-04-herdr-native-global/g02-native-matrix.md`
  (local mission folder, not versioned).
