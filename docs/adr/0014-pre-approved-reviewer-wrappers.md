# 0014. Pre-approved wrappers for the Codex reviewer

🇬🇧 **English** | 🇫🇷 [Français](0014-pre-approved-reviewer-wrappers.fr.md)

- Status: Superseded by [0015](0015-installed-trusted-reviewer-wrappers.md)
- Date: 2026-11-28

## Context

The reviewer re-runs cheap checks on the named version (`AGENTS.md` rule 2) and never widens its
own permissions (rule 6). Test suites, throwaway containers and scratch cleanup need commands that
the Codex sandbox does not allow without a prompt to the owner.

## Decision

- `bin/review-tools/` holds three wrappers, each validating its own arguments:
  `aw-review-pytest` (offline, no network, scratch under `/tmp/codex-review/<name>`),
  `aw-review-docker` (allowlisted local image only, `--rm --network none` forced, read-only bind
  mounts only), `aw-review-trash` (only inside `/tmp/codex-review/`).
- A Codex rules template, `bin/review-tools/aw-review.rules`, allows exactly these wrappers (and
  read-only Docker listings) without a prompt. It is installed in `~/.codex/rules/` with the
  repository's absolute path substituted.
- Anything else still asks the owner.

## Consequences

- Reviews can run tests and containers without interrupting the owner, inside fixed limits.
- The rules match absolute paths: each machine installs its own copy from the template.

## Sources

- `AGENTS.md` reviewer rules 2, 6 and 8; `bin/review-tools/aw-review.rules` header.
- Commit `0c1f18e` (2026-11-28, "feat(review): pre-approved Codex reviewer wrappers and rules
  template").
