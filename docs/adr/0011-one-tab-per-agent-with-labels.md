# 0011. One tab per mission agent, labelled with role, project and subject

🇬🇧 **English** | 🇫🇷 [Français](0011-one-tab-per-agent-with-labels.fr.md)

- Status: Accepted
- Date: 2026-11-20 (owner decision)

## Context

Agents run in Herdr ([0004](0004-drive-agents-through-herdr.md)). The first rules started each
new executor or reviewer in a pane split from the current tab, labelled with its role only (for
example `EXÉCUTION — <project id>`).

## Decision

- A new agent gets a new tab, never a split: one tab per mission agent, its root pane holds the
  agent.
- Every tab label says at a glance who works on what: `<ROLE> — <project id> · <mission subject>`,
  in French, the subject in 2–4 plain words. The same text labels the tab and its pane; the tab is
  renamed when its role or mission changes.
- Temporary tabs (executor, reviewer, fallback reviewer) are closed only by the workflow that
  created them, under the conditions of `CLAUDE.md` §4a.

## Alternatives considered

- Splitting a pane at the project path for each new agent, labelled with the role only (the rule
  of commit `35357f4`, replaced on 2026-11-20).

## Consequences

- Older agents still in a split are closed with `herdr pane close`.
- In Herdr App, `bin/aw herdr launch` applies the same tab and label rule
  ([0013](0013-herdr-app-default-window-label-roles.md)).

## Sources

- `CLAUDE.md` §4 ("New agent = new tab, never a split (owner decision 2026-11-20)") and §4a
  ("owner rule 2026-11-20").
- Commit `35357f4` (2026-11-14): `herdr pane split` rule; commit `1317421` (2026-11-20, "docs: open
  agents in labelled tabs and ship every doc in English and French").
