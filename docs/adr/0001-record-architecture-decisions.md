# 0001. Record architecture decisions

🇬🇧 **English** | 🇫🇷 [Français](0001-record-architecture-decisions.fr.md)

- Status: Accepted
- Date: 2026-11-28

## Context

`CLAUDE.md` and `AGENTS.md` state the current operating rules of Agent Mission Workflow: what
the pilot, executors and reviewers must do. They rarely say why, and some rules replaced earlier
ones (the pilot role, split panes, the default window). A newcomer or a restarted agent asking
"why is it like this?" has to dig through the git history. The owner asked on 2026-11-28 for an
ADR folder completed "with relevance".

## Decision

- Architecture and process decisions are recorded in `docs/adr/NNNN-kebab-slug.md`, numbered
  from `0001` without gaps, listed in [`README.md`](README.md).
- Format (lightweight Michael Nygard style): `# NNNN. Title`, then Status, Date, Context,
  Decision, Alternatives considered, Consequences, Sources.
- Status: `Accepted`, `Superseded by NNNN` or `Deprecated`. A superseding ADR says
  `Supersedes NNNN`. The decision text of an accepted ADR is not rewritten; a new ADR replaces it.
- Date: the date the decision was taken, from its trace. When the trace has no exact date, the
  date of the first commit that records it, and the ADR says so.
- Every statement traces to a versioned file, a commit or a dated owner rule, listed under
  Sources. "Alternatives considered" appears only when a trace names the alternative.
- A decision gets an ADR only if it changes how the system is built or operated, had a plausible
  alternative, and has a trace. Operational reminders stay in `CLAUDE.md`.
- Each ADR exists in English and French, like every versioned doc of this repository
  ([0012](0012-bilingual-documentation.md)).

## Consequences

- `CLAUDE.md` and `AGENTS.md` stay the authoritative operating rules; the ADRs explain them and
  do not override them.
- Adding an ADR: take the next number, copy the format above, write the French twin, add a row
  to the index in both languages.

## Sources

- Owner request, 2026-11-28 (mission `2026-11-28-adr`).
- `CLAUDE.md` (owner rule 2026-11-20 on bilingual documentation).
- History of reversed rules: `git log` (commits `35357f4`, `1317421`, `22adce6`).
