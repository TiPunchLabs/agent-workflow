# 0015. Reviewer wrappers run as installed trusted copies

🇬🇧 **English** | 🇫🇷 [Français](0015-installed-trusted-reviewer-wrappers.fr.md)

- Status: Accepted
- Date: 2026-12-02
- Supersedes: [0014](0014-pre-approved-reviewer-wrappers.md)

## Context

[0014](0014-pre-approved-reviewer-wrappers.md) allowed the reviewer wrappers at their repository
path. A Codex allow rule runs the command outside the sandbox, and the repository is a
reviewer-writable root: a sandboxed Codex could edit a wrapper, or a tool it found through `PATH`,
and get host execution without a prompt. The Codex review of mission `2026-12-02-codex-signal`
(security assessment) found this for `aw-review-pytest`, `aw-review-docker` and `aw-review-trash`;
that mission had already moved `aw-review-signal` to an installed copy.

## Decision

- `bin/review-tools/` holds the sources of four wrappers, each validating its own arguments:
  `aw-review-pytest`, `aw-review-docker`, `aw-review-trash`, `aw-review-signal`.
- Codex runs only their installed copies in `~/.local/libexec/agent-workflow/` (0755), outside
  every reviewer-writable root. Each copy is self-contained: `#!/usr/bin/python3 -I`, fixed
  environment, tools by absolute path resolved at install time, no repository code. Scratch paths
  under `/tmp/codex-review/` (reviewer-writable) are opened without following symlinks.
- `aw-review-pytest` runs the tests in a bwrap box: every namespace unshared (no network),
  filesystem read-only, private `/tmp`, `/run` and home (only `~/Workspace` and uv's directories
  reappear, read-only), only the run's scratch directory writable.
- `aw-review-docker` never forwards a volume source: dockerd resolves it after the wrapper's
  check, and the reviewer can swap it in between. Each source is copied (no symlink followed,
  sockets, devices and FIFOs refused, size cap) into a fresh snapshot under
  `~/.cache/agent-workflow/docker-snapshots/`, mounted read-only and deleted after the run.
- The rules template `bin/review-tools/aw-review.rules` allows the installed paths only; the
  repository paths are `not_match` examples. One command installs the four copies and the
  rules: `bin/review-tools/install`.
- Anything else still asks the owner.

## Consequences

- Editing a wrapper source changes nothing until it is reinstalled from a trusted checkout.
- Upgrading `uv`, `hc`, `bwrap`, `docker` or `trash` needs a reinstall (absolute paths).
- Test code still runs as the owner's user. It sees the system read-only and, of the home, only
  `~/Workspace` and uv's directories; it writes only its scratch directory. A Unix socket inside
  `~/Workspace` would stay reachable.
- A container sees a copy of its volumes taken at start, not live files.

## Sources

- `bin/review-tools/` (wrappers, `install`, `aw-review.rules`); `AGENTS.md` rule 8.
- Mission `agent-workflow/2026-12-02-codex-wrappers`; review-1 of mission
  `agent-workflow/2026-12-02-codex-signal`, section « Security assessment ».
