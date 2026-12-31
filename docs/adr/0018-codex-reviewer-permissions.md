# 0018. The Codex reviewer writes only its review and asks the owner

🇬🇧 **English** | 🇫🇷 [Français](0018-codex-reviewer-permissions.fr.md)

- Status: Accepted
- Date: 2026-12-30

## Context

Reviewers started with `--sandbox workspace-write` could write the whole working folder, and the
reviewed project through `--add-dir`: the sources, criteria and report they judge. When the review
belonged to a folder outside those roots, writing it raised a permission dialog. Since Codex 0.180.0
the recorded reviewer sessions also ran with `approvals_reviewer = auto_review`, where an agent
answers the permission requests. That contradicts the rule that only the owner answers them.

## Decision

- `bin/aw herdr launch` fixes the permissions of every Codex reviewer with a Codex permission
  profile: read everything, write only `<mission>/reviews/` and the scratch `/tmp/codex-review/`, no
  network.
- It sets `approvals_reviewer = "user"` and `--ask-for-approval on-request`, whatever the registry
  says. Only a short list of harmless options (folder, model, reasoning, update
  check) is accepted; everything else is refused, including options Codex may add later. The older
  sandbox options of a registry are dropped.
- The profile gets a new name at each launch: Codex merges profiles of the same name from its
  configuration files, which could widen a fixed name.
- Reviews are written in `<mission>/reviews/review-N.md`. Reviews beside `report.md` stay readable.
- A Codex reviewer never runs `hc` or `herdr` commands; the pilot watches the review file.

## Alternatives considered

- Adding the mission folder with `--add-dir`: rejected, the reviewer could then change the criteria
  and the executor's report.
- Accepting `auto_review`: rejected by the owner, it hides requests instead of removing them.

## Consequences

- The profile limits commands run in the sandbox. The pre-approved wrappers
  ([0015](0015-installed-trusted-reviewer-wrappers.md)) still run outside it, by their own rules.
- A reviewer started by hand, or by a project's own procedure, receives the same arguments (`bin/aw
  herdr launch … --dry-run` prints them). A procedure that expects the review elsewhere gets a copy
  made by the pilot ([how](../architecture.md#a-project-procedure-that-starts-codex-itself)).
- Codex still loads the owner's configuration and that of trusted projects: their MCP servers and
  hooks run outside this profile.

## Sources

- `bin/aw` (`codex_review_args`), `tests/test_aw_herdr.py`; `CLAUDE.md` §4c; `AGENTS.md` rules 3 and
  9.
- Codex 0.180.0 behaviour checked on 2026-12-30 in a throwaway repository (mission
  `2026-12-30-light-02-adaptive`, local evidence).
