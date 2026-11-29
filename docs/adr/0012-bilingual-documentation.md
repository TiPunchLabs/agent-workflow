# 0012. Every versioned document exists in English and French

🇬🇧 **English** | 🇫🇷 [Français](0012-bilingual-documentation.fr.md)

- Status: Accepted
- Date: 2026-11-20 (owner rule)

## Context

The repository is public and documented in English, while the owner works in French. The public
`README.md` got a French twin on 2026-11-16; `CLAUDE.md` and `AGENTS.md` were English only until
2026-11-20.

## Decision

- Every versioned `.md` exists in English (`<name>.md`, default, authoritative) and in French
  (`<name>.fr.md`, complement).
- Both carry, right under the H1, the flag switcher `🇬🇧 **English** | 🇫🇷 [Français](<name>.fr.md)`
  (French file: `🇬🇧 [English](<name>.md) | 🇫🇷 **Français**`).
- Any change to an English doc updates its French twin in the same change; a new doc is created
  as a pair. Local reports, reviews and mission artifacts are not covered.

## Alternatives considered

- English-only documentation (the state of `CLAUDE.md` and `AGENTS.md` before commit `1317421`).

## Consequences

- The English file is the one Claude Code loads (`CLAUDE.md`); the French twin is a reference
  translation.
- Every doc change touches two files; this ADR folder follows the rule.

## Sources

- `CLAUDE.md` introduction ("owner rule 2026-11-20"); `CLAUDE.fr.md` note under the H1.
- Commits `78ebfbe` (2026-11-16, README in English and French) and `1317421` (2026-11-20).
