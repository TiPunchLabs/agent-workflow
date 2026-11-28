# Development

🇬🇧 **English** | 🇫🇷 [Français](development.fr.md)

## Prerequisites

Python ≥ 3.11 (stdlib only for `bin/aw`), Node (for the mod tests), uv, pre-commit,
Herdr App for the window. No secret is needed: see [`../.env.example`](../.env.example).

## Tests

```bash
uv run --with pytest python -m pytest -q tests/   # bin/aw (fakes for hc / herdr-app)
node --test tests/                                # herdr-app/shared/amw.js
bin/aw check                                      # registries; also republishes .amw-herdr.json
```

## Lint and format

```bash
uv tool run ruff check bin/aw tests/
uv tool run ruff format --check bin/aw tests/     # config: ruff.toml (line length 100)
shellcheck herdr-app/install.sh bin/aw-watch
```

## Pre-commit

`.pre-commit-config.yaml` is versioned; install the git hook once per clone:

```bash
pre-commit install                # enable on commit (staged files only)
pre-commit run --all-files        # first run reformats bin/aw, tests/test_aw_herdr.py and
                                  # herdr-app/install.sh: do it in its own commit
```

Secrets: the `gitleaks` hook blocks a commit whose staged diff holds a secret. For a full
scan of the history and the working tree:

```bash
gitleaks git --redact . && gitleaks dir --redact .   # gitleaks on PATH
```

`evidence/`, `sandbox/`, `state/` and the bundled font license are excluded.

## Herdr App layout

```bash
herdr-app/install.sh            # checks every mod, copies what changed, backs up the rest
herdr-app/install.sh --check    # drift report only
```

`herdr-app check` validates a mod but does not render it with real data: after changing a mod,
confirm in the live window (`herdr-app shot`). Details: [`../herdr-app/README.md`](../herdr-app/README.md).

## Working on this repo with the pilot

The main checkout holds the pilot's local registries. Executors work in
`../agent-workflow-worktrees/<slug>` and run their `bin/aw` against the main registries with
`AW_ROOT=<main checkout>`.
