"""Tests for the Herdr App parts of bin/aw (stdlib only; run with `uv run --with pytest pytest`)."""

from __future__ import annotations

import importlib.machinery
import importlib.util
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

AW = Path(__file__).resolve().parent.parent / "bin" / "aw"

PROJECTS = """
schema = 1
[pilot]
folder = "{root}"
agent_name = "pilotage"
[reviewer]
kind = "codex"
cwd = "{root}"
start_args = ["-C", "{root}", "--sandbox", "workspace-write"]
[fallback_reviewer]
kind = "claude"
start_args = ["--permission-mode", "acceptEdits"]
[[projects]]
id = "app"
path = "{root}/app"
missions_dir = "missions"
executor_default = "claude"
executor_args = ["--permission-mode", "auto", "--model", "opus"]
"""

MISSIONS = """
schema = 1
[[missions]]
id = "app/m1"
project = "app"
dir = "missions/m1"
title = "Mission one"
status = "in_progress"
next_action = "work"
worktree = "{root}/wt"

[[missions.criteria]]
id = "AC1"
label = "Pilot shown"
status = "{ac1}"
evidence = "evidence/shot.png"

[[missions.criteria]]
id = "AC2"
label = "Worker shown"

[[missions.decisions]]
id = "D1"
question = "Merge?"
recommendation = "Yes"
status = "{d1}"

[[missions]]
id = "app/old"
project = "app"
dir = "missions/old"
title = "Old"
status = "done"
"""


def load_aw(root: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Import bin/aw as a module with AW_ROOT pointing at a temp registry."""
    monkeypatch.setenv("AW_ROOT", str(root))
    loader = importlib.machinery.SourceFileLoader("aw_under_test", str(AW))
    spec = importlib.util.spec_from_loader("aw_under_test", loader)
    assert spec
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


@pytest.fixture
def registry(tmp_path: Path) -> Path:
    """A minimal registry with one open and one closed mission."""
    (tmp_path / "app" / "missions" / "m1").mkdir(parents=True)
    (tmp_path / "app" / "missions" / "old").mkdir(parents=True)
    (tmp_path / "wt").mkdir()
    (tmp_path / "projects.local.toml").write_text(PROJECTS.format(root=tmp_path))
    write_missions(tmp_path, ac1="pending", d1="open")
    return tmp_path


def write_missions(root: Path, ac1: str, d1: str) -> None:
    """(Re)write missions.local.toml with the given criterion and decision states."""
    (root / "missions.local.toml").write_text(MISSIONS.format(root=root, ac1=ac1, d1=d1))


def run_aw(root: Path, *argv: str) -> subprocess.CompletedProcess[str]:
    """Run bin/aw as a subprocess against a temp registry."""
    return subprocess.run(
        [sys.executable, str(AW), *argv],
        capture_output=True,
        text=True,
        env={"AW_ROOT": str(root), "PATH": "/usr/bin:/bin"},
        check=False,
    )


def test_payload_has_open_missions_criteria_and_open_decisions(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    assert list(data["missions"]) == ["app/m1"]
    m = data["missions"]["app/m1"]
    assert m["title"] == "Mission one"
    assert [c["id"] for c in m["criteria"]] == ["AC1", "AC2"]
    assert m["criteria"][1]["status"] == "pending"
    assert [d["id"] for d in m["decisions"]] == ["D1"]
    assert "audit" not in m


def test_payload_publishes_paths_and_done_count(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """S2 fields: project paths, mission worktree and absolute dir, count of done missions."""
    aw = load_aw(registry, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    assert data["schema"] == 3
    assert data["projects"] == {"app": {"path": f"{registry}/app"}}
    m = data["missions"]["app/m1"]
    assert m["worktree"] == f"{registry}/wt"
    assert m["dir"] == f"{registry}/app/missions/m1"
    assert data["counts"] == {"done": 1}


def test_payload_keeps_absolute_dir_and_empty_worktree(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An absolute dir is kept as is; a missing worktree is published as ""; unknown projects are not counted."""
    (tmp_path / "projects.local.toml").write_text(PROJECTS.format(root=tmp_path))
    (tmp_path / "missions.local.toml").write_text(
        "schema = 1\n"
        f'[[missions]]\nid = "app/a"\nproject = "app"\ndir = "{tmp_path}/abs"\ntitle = "A"\nstatus = "planned"\n'
        '[[missions]]\nid = "gone/x"\nproject = "gone"\ndir = "x"\ntitle = "X"\nstatus = "done"\n'
    )
    aw = load_aw(tmp_path, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    assert data["missions"]["app/a"]["dir"] == f"{tmp_path}/abs"
    assert data["missions"]["app/a"]["worktree"] == ""
    assert data["counts"] == {"done": 0}


def test_publish_is_idempotent_and_tracks_registry(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    out = registry / ".amw-herdr.json"
    assert aw.publish() == "WRITTEN"
    assert aw.publish() == "UNCHANGED"
    write_missions(registry, ac1="passed", d1="approved 2026-11-28: yes")
    assert aw.publish() == "WRITTEN"
    m = json.loads(out.read_text())["missions"]["app/m1"]
    assert m["criteria"][0]["status"] == "passed"
    assert m["decisions"] == []


def test_check_publishes_and_ack_republishes(registry: Path) -> None:
    res = run_aw(registry, "check")
    assert res.returncode == 0, res.stdout
    assert "PUBLISHED" in res.stdout
    assert "PUBLISHED" not in run_aw(registry, "check").stdout
    write_missions(registry, ac1="failed", d1="open")
    (registry / "app" / "missions" / "m1" / "report.md").write_text("Verdict: PASS\n")
    res = run_aw(registry, "ack", "app/m1", "report.md", "--action", "reviewed")
    assert res.returncode == 0 and "PUBLISHED" in res.stdout
    data = json.loads((registry / ".amw-herdr.json").read_text())
    assert data["missions"]["app/m1"]["criteria"][0]["status"] == "failed"


def test_check_rejects_bad_criteria_and_does_not_publish(registry: Path) -> None:
    write_missions(registry, ac1="maybe", d1="open")
    res = run_aw(registry, "check")
    assert res.returncode == 1
    assert "criterion AC1: bad status maybe" in res.stdout
    assert not (registry / ".amw-herdr.json").exists()


def term(address: str, **labels: str) -> dict[str, Any]:
    """A fake live terminal as `hc get --json` returns it."""
    return {"address": address, "state": "live", "labels": labels}


def test_pilot_plan_keeps_a_single_pilot(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    terms = [term("t2"), term("t5", **{"amw.role": "pilot"}), term("t6", **{"amw.role": "worker"})]
    plan = aw.pilot_label_plan(terms, "t2", "/root", "pilotage", None)
    assert plan == [
        ("t5", ["amw.role=", "amw.name="]),
        ("t2", ["amw.role=pilot", "amw.name=pilotage", "amw.root=/root"]),
    ]
    again = aw.pilot_label_plan(
        [term("t2", **{"amw.role": "pilot"})], "t2", "/root", "pilotage", "app/m1"
    )
    assert again == [
        ("t2", ["amw.role=pilot", "amw.name=pilotage", "amw.root=/root", "amw.mission=app/m1"])
    ]


def test_launch_plan_uses_registry_args(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    m = aw.find_mission("app/m1")
    reg = aw.load(aw.PROJECTS)
    worker = aw.launch_plan(m, aw.projects_by_id(), reg, "worker", None, None, [])
    assert worker == {
        "kind": "claude",
        "folder": str(registry / "wt"),
        "argv": ["claude", "--permission-mode", "auto", "--model", "opus"],
    }
    codex = aw.launch_plan(m, aw.projects_by_id(), reg, "reviewer", None, None, [])
    assert codex["argv"][:3] == ["codex", "-C", str(registry)]
    outside = aw.launch_plan(m, aw.projects_by_id(), reg, "reviewer", None, "/elsewhere", [])
    assert outside["folder"] == "/elsewhere"
    same = [[re.sub(r"aw-review-\w+", "P", a) for a in p["argv"]] for p in (outside, codex)]
    assert same[0] == same[1], "only the profile name differs"
    fallback = aw.launch_plan(
        m, aw.projects_by_id(), reg, "reviewer", "claude", None, ["--model", "x"]
    )
    assert fallback["argv"] == ["claude", "--permission-mode", "acceptEdits", "--model", "x"]
    assert (
        aw.tab_label("worker", "claude", "app", "health check") == "EXÉCUTION — app · health check"
    )
    assert (
        aw.tab_label("reviewer", "codex", "app", "health check")
        == "REVUE — Codex · app health check"
    )


class FakeHerdr:
    """Records hc/herdr-app calls made through run_json."""

    def __init__(self, terms: list[dict[str, Any]], tabs: dict[str, list[str]]) -> None:
        self.terms = {t["address"]: t for t in terms}
        self.tabs = tabs
        self.calls: list[list[str]] = []

    def __call__(self, argv: list[str]) -> Any:
        self.calls.append(argv)
        if argv[:2] == ["hc", "ls"]:
            return {"terminals": [{"address": a, "state": "live"} for a in self.terms]}
        if argv[:2] == ["hc", "get"]:
            return self.terms[argv[2]]
        if argv[:2] == ["hc", "label"]:
            labels = self.terms[argv[2]]["labels"]
            for kv in argv[3:-1]:
                k, v = kv.split("=", 1)
                labels.pop(k, None) if v == "" else labels.__setitem__(k, v)
            return {}
        if argv[:2] == ["herdr-app", "ls"]:
            return {
                "spaces": [
                    {
                        "tabs": [
                            {
                                "id": tid,
                                "name": "1",
                                "terminals": [{"terminal": x, "pane": "p" + x} for x in xs],
                            }
                            for tid, xs in self.tabs.items()
                        ]
                    }
                ]
            }
        if argv[:2] == ["herdr-app", "do"]:
            return {}
        raise AssertionError(argv)


def test_pilot_command_moves_the_role_and_renames_only_its_tab(
    registry: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA"}),
            term("t5", **{"herdr.space": "sp", "herdr.tab": "tbB", "amw.role": "pilot"}),
        ],
        {"tbA": ["t2"], "tbB": ["t5"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    args = aw.argparse.Namespace(
        action="pilot", terminal="t2", root=None, mission=None, no_rename=False
    )
    assert aw.cmd_herdr(args) == 0
    assert fake.terms["t2"]["labels"]["amw.role"] == "pilot"
    assert "amw.role" not in fake.terms["t5"]["labels"]
    renames = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.rename"]]
    assert renames == [{"id": "tbA", "name": "Poste de pilotage"}]
    assert "PILOT t2" in capsys.readouterr().out


def test_close_refuses_pilot_and_shared_tabs(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term("t2", **{"herdr.tab": "tbA", "amw.role": "pilot"}),
            term("t7", **{"herdr.tab": "tbC", "amw.role": "worker", "amw.name": "exec-x"}),
            term("t8", **{"herdr.tab": "tbD", "amw.role": "worker", "amw.name": "exec-y"}),
            term("t9", **{"herdr.tab": "tbD"}),
        ],
        {"tbA": ["t2"], "tbC": ["t7"], "tbD": ["t8", "t9"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    ns = aw.argparse.Namespace
    assert aw.cmd_herdr(ns(action="close", target="t2")) == 1
    assert aw.cmd_herdr(ns(action="close", target="exec-y")) == 1
    assert aw.cmd_herdr(ns(action="close", target="exec-x")) == 0
    closes = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.close"]]
    assert closes == [{"id": "tbC", "confirmed": True}]


def test_launch_labels_the_new_terminal_in_the_pilot_space(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA", "amw.role": "pilot"})],
        {"tbA": ["t2"]},
    )

    def run(argv: list[str]) -> Any:
        if argv[:3] == ["herdr-app", "do", "tab.new"]:
            fake.calls.append(argv)
            fake.terms["t9"] = term("t9", **{"herdr.space": "sp", "herdr.tab": "tbN"})
            fake.tabs["tbN"] = ["t9"]
            return {"space": "sp", "tab": "tbN", "terminal": "t9"}
        return fake(argv)

    monkeypatch.setattr(aw, "run_json", run)
    ns = aw.argparse.Namespace(
        action="launch",
        name="exec-z",
        role="worker",
        mission="app/m1",
        subject="health",
        tab_label=None,
        kind=None,
        cwd=None,
        space=None,
        dry_run=False,
        extra=[],
        model=None,
    )
    assert aw.cmd_herdr(ns) == 0
    req = next(json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.new"])
    assert (
        req["space"] == "sp" and req["focus"] is False and req["name"] == "EXÉCUTION — app · health"
    )
    assert fake.terms["t9"]["labels"]["amw.role"] == "worker"
    assert fake.terms["t9"]["labels"]["amw.mission"] == "app/m1"
    renames = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "pane.rename"]]
    assert renames == [{"pane": "pt9", "name": "EXÉCUTION — app · health"}]


# --- Review 1 regressions (F1 targeting, F2 close topology, F3 missing CLIs, unique temp file) ---


def writes(fake: FakeHerdr) -> list[list[str]]:
    """Mutating calls recorded by the fake: label writes and window commands."""
    return [c for c in fake.calls if c[:2] in (["hc", "label"], ["herdr-app", "do"])]


def test_exact_address_wins_over_an_alias(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    terms = [
        term("t1", **{"amw.role": "worker", "amw.name": "t2", "herdr.tab": "tb1"}),
        term("t2", **{"amw.role": "pilot", "herdr.tab": "tbA"}),
    ]
    assert aw.find_terminal(terms, "t2")["address"] == "t2"
    fake = FakeHerdr(terms, {"tb1": ["t1"], "tbA": ["t2"]})
    monkeypatch.setattr(aw, "run_json", fake)
    assert aw.cmd_herdr(aw.argparse.Namespace(action="close", target="t2")) == 1
    assert writes(fake) == []


def test_duplicate_alias_is_refused_without_writes(
    registry: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term(
                "t3",
                **{
                    "amw.role": "worker",
                    "amw.name": "dup",
                    "herdr.tab": "tb3",
                    "herdr.space": "sp",
                },
            ),
            term(
                "t4",
                **{
                    "amw.role": "worker",
                    "amw.name": "dup",
                    "herdr.tab": "tb4",
                    "herdr.space": "sp",
                },
            ),
        ],
        {"tb3": ["t3"], "tb4": ["t4"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    ns = aw.argparse.Namespace
    assert aw.cmd_herdr(ns(action="close", target="dup")) == 1
    assert (
        aw.cmd_herdr(ns(action="label", terminal="dup", role="reviewer", name=None, mission=None))
        == 1
    )
    assert (
        aw.cmd_herdr(ns(action="pilot", terminal="dup", root=None, mission=None, no_rename=False))
        == 1
    )
    assert "ambiguous name, matches t3, t4" in capsys.readouterr().out
    assert writes(fake) == []


def test_pilot_registration_targets_the_address_not_an_alias(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term(
                "t1",
                **{"amw.role": "worker", "amw.name": "t2", "herdr.space": "sp", "herdr.tab": "tb1"},
            ),
            term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA"}),
        ],
        {"tb1": ["t1"], "tbA": ["t2"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    args = aw.argparse.Namespace(
        action="pilot", terminal="t2", root=None, mission=None, no_rename=False
    )
    assert aw.cmd_herdr(args) == 0
    assert fake.terms["t2"]["labels"]["amw.role"] == "pilot"
    assert fake.terms["t1"]["labels"]["amw.role"] == "worker"
    renames = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.rename"]]
    assert renames == [{"id": "tbA", "name": "Poste de pilotage"}]


def test_pilot_refuses_a_name_held_by_another_agent(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA"}),
            term("t6", **{"amw.role": "worker", "amw.name": "pilotage", "herdr.tab": "tb6"}),
        ],
        {"tbA": ["t2"], "tb6": ["t6"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    args = aw.argparse.Namespace(
        action="pilot", terminal="t2", root=None, mission=None, no_rename=False
    )
    assert aw.cmd_herdr(args) == 1
    assert writes(fake) == []


def test_label_and_launch_refuse_colliding_names(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [
            term("t2", **{"amw.role": "pilot", "herdr.space": "sp", "herdr.tab": "tbA"}),
            term("t5", **{"amw.role": "worker", "amw.name": "exec-x", "herdr.tab": "tb5"}),
            term("t6", **{"herdr.tab": "tb6"}),
        ],
        {"tbA": ["t2"], "tb5": ["t5"], "tb6": ["t6"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    ns = aw.argparse.Namespace
    for name in ("t5", "exec-x", "t42", "laptop/t7"):
        assert (
            aw.cmd_herdr(ns(action="label", terminal="t6", role="worker", name=name, mission=None))
            == 1
        ), name
        assert (
            aw.cmd_herdr(
                ns(
                    action="launch",
                    name=name,
                    role="worker",
                    mission="app/m1",
                    subject="x",
                    tab_label=None,
                    kind=None,
                    cwd=None,
                    space=None,
                    dry_run=False,
                    extra=[],
                    model=None,
                )
            )
            == 1
        ), name
    assert writes(fake) == []
    assert (
        aw.cmd_herdr(
            ns(action="label", terminal="t5", role="reviewer", name="exec-x", mission=None)
        )
        == 0
    )


@pytest.mark.parametrize(
    "tabs",
    [{}, {"tb3": []}, {"tb3": ["t9"]}, {"tb3": ["t3", "t9"]}, {"tb3": ["t3", ""]}],
    ids=["unknown-tab", "empty", "mismatch", "shared", "extra-pane"],
)
def test_close_requires_the_tab_to_show_exactly_the_target(
    registry: Path, monkeypatch: pytest.MonkeyPatch, tabs: dict[str, list[str]]
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [term("t3", **{"amw.role": "worker", "amw.name": "exec-w", "herdr.tab": "tb3"})], tabs
    )
    monkeypatch.setattr(aw, "run_json", fake)
    assert aw.cmd_herdr(aw.argparse.Namespace(action="close", target="exec-w")) == 1
    assert writes(fake) == []


@pytest.mark.parametrize("missing", ["hc", "herdr-app"])
def test_missing_cli_is_a_concise_fail(
    registry: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    missing: str,
) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr(
        [term("t2", **{"amw.role": "pilot", "herdr.space": "sp", "herdr.tab": "tbA"})],
        {"tbA": ["t2"]},
    )

    def run(argv: list[str], **_: Any) -> subprocess.CompletedProcess[str]:
        if argv[0] == missing:
            raise FileNotFoundError(2, "No such file or directory", argv[0])
        return subprocess.CompletedProcess(argv, 0, json.dumps(fake(argv)), "")

    monkeypatch.setattr(aw.subprocess, "run", run)
    ns = aw.argparse.Namespace(
        action="launch",
        name="exec-z",
        role="worker",
        mission="app/m1",
        subject="health",
        tab_label=None,
        kind=None,
        cwd=None,
        space=None,
        dry_run=False,
        extra=[],
        model=None,
    )
    assert aw.cmd_herdr(ns) == 1
    out = capsys.readouterr().out
    assert out.startswith(f"FAIL {missing}: cannot run") and "LAUNCHED" not in out
    if missing == "hc":
        assert aw.cmd_herdr(aw.argparse.Namespace(action="status", json=False)) == 1
        assert capsys.readouterr().out.startswith("FAIL hc: cannot run")


def test_publish_uses_a_unique_temp_sibling(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    out = registry / ".amw-herdr.json"
    (registry / ".amw-herdr.json.tmp").mkdir()  # the old fixed name, held by someone else
    assert aw.publish() == "WRITTEN"
    assert json.loads(out.read_text())["missions"]["app/m1"]["title"] == "Mission one"
    write_missions(registry, ac1="passed", d1="open")

    def boom(*_: Any) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(aw.os, "replace", boom)
    with pytest.raises(OSError):
        aw.publish()
    leftovers = sorted(p.name for p in registry.iterdir() if p.name.startswith(".amw-herdr.json"))
    assert leftovers == [".amw-herdr.json", ".amw-herdr.json.tmp"]


def test_pilot_refuses_a_name_the_demoted_pilot_keeps_natively(
    registry: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Review 2 F4: demotion clears amw.name but not the core name, so that collision must be refused."""
    aw = load_aw(registry, monkeypatch)
    old = term(
        "t2",
        **{"amw.role": "pilot", "amw.name": "pilotage", "herdr.space": "sp", "herdr.tab": "tbA"},
    )
    old["name"] = "pilotage"
    fake = FakeHerdr(
        [old, term("t3", **{"herdr.space": "sp", "herdr.tab": "tbB"})],
        {"tbA": ["t2"], "tbB": ["t3"]},
    )
    monkeypatch.setattr(aw, "run_json", fake)
    args = aw.argparse.Namespace(
        action="pilot", terminal="t3", root=None, mission=None, no_rename=False
    )
    assert aw.cmd_herdr(args) == 1
    assert "t2 already answers to pilotage" in capsys.readouterr().out
    assert writes(fake) == []
    del fake.terms["t2"][
        "name"
    ]  # only the label-held alias: demotion clears it, so the move is allowed
    assert aw.cmd_herdr(args) == 0
    assert aw.find_terminal(list(fake.terms.values()), "pilotage")["address"] == "t3"


ATTENTION_MISSIONS = """
schema = 1
[[missions]]
id = "app/m1"
project = "app"
dir = "missions/m1"
title = "Mission one"
status = "awaiting_decision"
next_action = "owner decides D1"
[[missions.decisions]]
id = "D1"
question = "Merge?"
recommendation = "Yes"
status = "open"
[[missions.decisions]]
id = "D0"
question = "Old question"
status = "approved 2026-11-27"

[[missions]]
id = "site/m2"
project = "site"
dir = "missions/m2"
title = "Mission two"
status = "blocked"
next_action = "trust dialog in the Codex tab"
[[missions.decisions]]
id = "P1"
question = "Publish?"
status = "open"

[[missions]]
id = "site/m3"
project = "site"
dir = "missions/m3"
title = "Mission three"
status = "in_progress"
owner_current = "owner"
next_action = "check the preview"

[[missions]]
id = "site/m4"
project = "site"
dir = "missions/m4"
title = "Quiet"
status = "in_review"
owner_current = "pilot"
"""


@pytest.fixture
def two_projects(registry: Path) -> Path:
    """Registry with missions in two projects: decisions, blocked, owner-owned, quiet."""
    for m in ("m2", "m3", "m4"):
        (registry / "site" / "missions" / m).mkdir(parents=True)
    text = (registry / "projects.local.toml").read_text()
    text += f'[[projects]]\nid = "site"\npath = "{registry}/site"\nmissions_dir = "missions"\n'
    (registry / "projects.local.toml").write_text(text)
    (registry / "missions.local.toml").write_text(ATTENTION_MISSIONS)
    return registry


def test_attention_lists_every_waiting_item_across_missions(
    two_projects: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(two_projects, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    got = [(i["kind"], i["mission"], i["project"], i["text"]) for i in data["attention"]]
    assert got == [
        ("decision", "app/m1", "app", "Merge?"),
        ("decision", "site/m2", "site", "Publish?"),
        ("blocked", "site/m2", "site", "trust dialog in the Codex tab"),
        ("owner", "site/m3", "site", "check the preview"),
    ]
    assert data["attention"][0]["recommendation"] == "Yes"
    assert all(i["label"] == aw.ATTENTION_LABELS[i["kind"]] for i in data["attention"])
    assert data["attention_labels"]["dialog"] == "Dialogue bloqué"


def test_awaiting_decision_without_recorded_decision_is_still_listed(
    two_projects: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    text = (two_projects / "missions.local.toml").read_text()
    (two_projects / "missions.local.toml").write_text(
        text.replace('status = "open"', 'status = "x"')
    )
    aw = load_aw(two_projects, monkeypatch)
    kinds = [
        (i["kind"], i["mission"])
        for i in aw.herdr_payload(aw.missions(), aw.projects_by_id())["attention"]
    ]
    assert kinds == [
        ("awaiting_decision", "app/m1"),
        ("blocked", "site/m2"),
        ("owner", "site/m3"),
    ]


def test_say_posts_publishes_and_clears(two_projects: Path) -> None:
    out = two_projects / ".amw-herdr.json"
    res = run_aw(two_projects, "herdr", "say", "Réponds  à la question\nD1", "--mission", "app/m1")
    assert res.returncode == 0, res.stdout
    assert res.stdout.startswith("SAID ")
    assert "PUBLISHED" in res.stdout
    assert run_aw(two_projects, "herdr", "say", "Pause café").returncode == 0
    att = json.loads(out.read_text())["attention"]
    msgs = [(i["mission"], i["project"], i["text"]) for i in att if i["kind"] == "message"]
    assert msgs == [("", "", "Pause café"), ("app/m1", "app", "Réponds à la question D1")]
    assert all(i["at"] for i in att if i["kind"] == "message")
    stored = json.loads((two_projects / "state" / "messages.local.json").read_text())
    assert len(stored) == 2
    res = run_aw(two_projects, "herdr", "say", "--clear", "--mission", "app/m1")
    assert res.stdout.startswith("CLEARED 1")
    att = json.loads(out.read_text())["attention"]
    assert [i["text"] for i in att if i["kind"] == "message"] == ["Pause café"]
    assert run_aw(two_projects, "herdr", "say", "--clear").stdout.startswith("CLEARED 1")
    assert not [i for i in json.loads(out.read_text())["attention"] if i["kind"] == "message"]


def test_say_refuses_empty_unknown_mission_and_corrupt_file(two_projects: Path) -> None:
    assert run_aw(two_projects, "herdr", "say", "  ").returncode == 2
    assert run_aw(two_projects, "herdr", "say", "x", "--mission", "nope/x").returncode == 2
    assert run_aw(two_projects, "herdr", "say", "x", "--clear").returncode == 2
    (two_projects / "state").mkdir(exist_ok=True)
    (two_projects / "state" / "messages.local.json").write_text("{oops")
    res = run_aw(two_projects, "herdr", "say", "hello")
    assert res.returncode == 1 and res.stdout.startswith("FAIL ")
    assert (two_projects / "state" / "messages.local.json").read_text() == "{oops"


def test_only_the_latest_messages_are_published(
    two_projects: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(two_projects, monkeypatch)
    msgs = [{"at": f"t{i}", "mission": "", "text": f"m{i}"} for i in range(8)]
    att = aw.herdr_payload(aw.missions(), aw.projects_by_id(), msgs)["attention"]
    assert [i["text"] for i in att if i["kind"] == "message"] == ["m7", "m6", "m5", "m4", "m3"]


def test_messages_file_is_gitignored() -> None:
    repo = AW.parent.parent
    res = subprocess.run(
        ["git", "-C", str(repo), "check-ignore", "-q", "state/messages.local.json"], check=False
    )
    assert res.returncode == 0


DECISION_FIELDS = """
[[missions]]
id = "site/m5"
project = "site"
dir = "missions/m5"
title = "Structured decision"
status = "awaiting_decision"
[[missions.decisions]]
id = "S1"
question = "Ship it?"
recommendation = "Yes"
alternative = "Wait a week"
consequences = "Yes: live today. Wait: no risk, a week late."
evidence = "missions/m5/report.md"
opened_at = {opened}
status = "open"
"""


def with_structured_decision(root: Path, opened: object) -> None:
    """Add mission site/m5 with a fully filled open decision; `opened` is written as a TOML value."""
    (root / "site" / "missions" / "m5").mkdir(parents=True, exist_ok=True)
    text = (root / "missions.local.toml").read_text()
    (root / "missions.local.toml").write_text(
        text + DECISION_FIELDS.format(opened=json.dumps(opened))
    )


def test_consequences_and_opened_at_are_published(
    two_projects: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_structured_decision(two_projects, "2026-12-04T13:30:52Z")
    aw = load_aw(two_projects, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    d = data["missions"]["site/m5"]["decisions"][0]
    assert d["consequences"] == "Yes: live today. Wait: no risk, a week late."
    assert d["opened_at"] == "2026-12-04T13:30:52Z"
    assert d["alternative"] == "Wait a week"
    assert "status" not in d
    item = next(i for i in data["attention"] if i.get("id") == "S1")
    assert item["opened_at"] == "2026-12-04T13:30:52Z"
    old = data["missions"]["site/m2"]["decisions"][0]
    assert old["consequences"] == "" and old["opened_at"] == ""
    assert next(i for i in data["attention"] if i.get("id") == "P1")["opened_at"] == ""


OPENED_AT_CASES = json.loads(
    (Path(__file__).parent / "fixtures" / "opened-at-cases.json").read_text()
)


@pytest.mark.parametrize("opened", OPENED_AT_CASES["valid"])
def test_check_accepts_valid_opened_at(two_projects: Path, opened: str) -> None:
    with_structured_decision(two_projects, opened)
    res = run_aw(two_projects, "check")
    assert res.returncode == 0, res.stdout


@pytest.mark.parametrize("opened", OPENED_AT_CASES["invalid"])
def test_check_rejects_bad_opened_at(two_projects: Path, opened: object) -> None:
    with_structured_decision(two_projects, opened)
    res = run_aw(two_projects, "check")
    assert res.returncode == 1
    assert "decision S1: bad opened_at" in res.stdout
    assert (
        not (two_projects / ".amw-herdr.json").exists()
        or "S1" not in (two_projects / ".amw-herdr.json").read_text()
    )


def test_check_accepts_decisions_without_opened_at(two_projects: Path) -> None:
    res = run_aw(two_projects, "check")
    assert res.returncode == 0, res.stdout


ATTENTION_LEDGER = """
schema = 1
[[baselines]]
mission = "reference:elsewhere"
minutes = 45
estimated = true
basis = "private basis text"

[[entries]]
at = "2026-11-29T10:00-04:00"
mission = "app/m1"
kind = "decision"
minutes = 2.0
observed = false
note = "secret owner quote"

[[entries]]
at = "2026-12-02T10:00Z"
mission = "app/m1"
kind = "review"
minutes = 3.5
observed = true
note = ""

[[entries]]
at = "2026-12-01"
mission = "install"
kind = "install"
minutes = 1.0
observed = false
note = ""
"""

REVIEWS_LEDGER = """
schema = 1
[[attempts]]
mission = "app/m1"
cycle = 1
sha = "abc1234"
reviewer = "review"
reviewer_kind = "codex"
role = "default"
status = "completed"
reason = ""
artifact = "review-1.md"
at = "2026-12-03T09:00Z"
"""


def with_ledgers(root: Path) -> None:
    """Add attention and review ledgers to a registry fixture."""
    (root / "state").mkdir(exist_ok=True)
    (root / "state" / "attention.local.toml").write_text(ATTENTION_LEDGER)
    (root / "state" / "reviews.local.toml").write_text(REVIEWS_LEDGER)


def test_stats_block_counts_sources_and_gaps(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    aw = load_aw(registry, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    st = data["stats"]
    assert st["missions"] == {
        "total": 2,
        "by_status": {"done": 1, "in_progress": 1},
        "active": 1,
        "done": 1,
        "abandoned": None,
    }
    assert st["missions"]["done"] == data["counts"]["done"]
    assert st["missions"]["active"] == len(data["missions"])
    att = st["attention"]
    assert att["entries"] == 3
    assert att["observed"] == {"entries": 1, "minutes": 3.5}
    assert att["estimated"] == {"entries": 2, "minutes": 3.0}
    assert att["unattributed"] == {"entries": 1, "minutes": 1.0, "missions": ["install"]}
    assert st["skipped"]["attention_at"] == 1, "a date without time is not an instant"
    assert att["by_week"] == [
        {
            "week": "2026-W48",
            "entries": 1,
            "minutes": 2.0,
            "estimated_minutes": 2.0,
            "observed_minutes": 0.0,
        },
        {
            "week": "2026-W49",
            "entries": 1,
            "minutes": 3.5,
            "estimated_minutes": 0.0,
            "observed_minutes": 3.5,
        },
    ]
    assert att["by_kind"] == {
        "decision": {
            "entries": 1,
            "minutes": 2.0,
            "estimated_minutes": 2.0,
            "observed_minutes": 0.0,
        },
        "review": {"entries": 1, "minutes": 3.5, "estimated_minutes": 0.0, "observed_minutes": 3.5},
        "install": {
            "entries": 1,
            "minutes": 1.0,
            "estimated_minutes": 1.0,
            "observed_minutes": 0.0,
        },
    }
    assert att["ratio"] == []
    assert "aucune rattachée" in st["unavailable"]["attention_ratio"]
    assert st["projects"] == [
        {
            "id": "app",
            "total": 2,
            "active": 1,
            "done": 1,
            "attention_entries": 2,
            "attention_minutes": 5.5,
            "attention_estimated_minutes": 2.0,
            "attention_observed_minutes": 3.5,
        }
    ]
    assert st["active"] == [
        {
            "id": "app/m1",
            "project": "app",
            "status": "in_progress",
            "opened_on": None,
            "last_activity": "2026-12-03T09:00Z",
        }
    ]
    assert st["reviews"] == {
        "attempts": 1,
        "by_kind": {"codex": 1, "claude": 0},
        "by_status": {"completed": 1},
    }
    assert st["decisions"] == {"open": 1, "open_with_opened_at": 0, "closed_wait": None}
    for key in ("abandoned", "done_duration", "decision_wait", "ai_usage"):
        assert st["unavailable"][key]
    text = json.dumps(st, ensure_ascii=False)
    for private in (
        "secret owner quote",
        "private basis text",
        '"note":',
        '"basis":',
        '"closed":',
        '"next_action":',
    ):
        assert private not in text


def test_stats_ratio_reason_without_any_baseline(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    ledger = ATTENTION_LEDGER.split("[[entries]]", 1)
    text = "schema = 1\n[[entries]]" + ledger[1]
    (registry / "state" / "attention.local.toml").write_text(text)
    aw = load_aw(registry, monkeypatch)
    st = aw.stats_block(aw.missions(), aw.projects_by_id())
    assert st["unavailable"]["attention_ratio"] == "aucune baseline enregistrée"


def test_stats_opened_on_from_id_prefix_and_ratio(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    text = (registry / "missions.local.toml").read_text().replace('"app/m1"', '"app/2026-12-01-m1"')
    (registry / "missions.local.toml").write_text(text)
    ledger = ATTENTION_LEDGER.replace('"app/m1"', '"app/2026-12-01-m1"').replace(
        'mission = "reference:elsewhere"', 'mission = "app/2026-12-01-m1"'
    )
    (registry / "state" / "attention.local.toml").write_text(ledger)
    aw = load_aw(registry, monkeypatch)
    st = aw.stats_block(aw.missions(), aw.projects_by_id())
    assert st["active"][0]["opened_on"] == "2026-12-01"
    assert st["opened_by_week"] == [{"week": "2026-W49", "missions": 1}]
    assert st["attention"]["ratio"] == [
        {"mission": "app/2026-12-01-m1", "minutes": 5.5, "baseline": 45, "ratio": 0.122}
    ]
    assert "attention_ratio" not in st["unavailable"]


def test_stats_is_deterministic_and_publish_stays_idempotent(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    aw = load_aw(registry, monkeypatch)
    assert aw.publish() == "WRITTEN"
    assert aw.publish() == "UNCHANGED"


def test_broken_ledger_gives_null_stats_not_a_failed_publish(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    (registry / "state" / "reviews.local.toml").write_text("schema = 1\nattempts = 3\n")
    aw = load_aw(registry, monkeypatch)
    assert aw.publish() == "WRITTEN"
    data = json.loads((registry / ".amw-herdr.json").read_text())
    assert data["stats"] is None
    assert data["stats_error"] == aw.STATS_ERRORS["reviews"]
    assert data["missions"]["app/m1"][
        "decisions"
    ], "the rest of the panels' data is still published"
    assert run_aw(registry, "check").returncode == 0


def test_attention_add_and_review_log_republish(registry: Path) -> None:
    assert run_aw(registry, "herdr", "publish").returncode == 0
    out = registry / ".amw-herdr.json"
    r = run_aw(registry, "attention", "add", "app/m1", "decision", "2", "--note", "x")
    assert r.returncode == 0 and "PUBLISHED" in r.stdout
    assert json.loads(out.read_text())["stats"]["attention"]["entries"] == 1
    r = run_aw(
        registry, "review-log", "app/m1", "1", "abc1234", "review", "completed", "--kind", "codex"
    )
    assert r.returncode == 0 and "PUBLISHED" in r.stdout
    assert json.loads(out.read_text())["stats"]["reviews"]["attempts"] == 1


def strict_json(path: Path) -> dict[str, Any]:
    """Parse like the mods' JSON.parse: NaN/Infinity are not JSON."""

    def refuse(token: str) -> None:
        raise ValueError(f"non-JSON constant {token}")

    return json.loads(path.read_text(), parse_constant=refuse)


SENTINEL = "REVIEW_PRIVATE_SENTINEL"


@pytest.mark.parametrize(
    "value", ["nan", "inf", "-inf", "1" + "0" * 400, f'"{SENTINEL}"', "true", "[1]"]
)
def test_invalid_attention_minutes_give_null_stats_and_valid_json(
    registry: Path, monkeypatch: pytest.MonkeyPatch, value: str
) -> None:
    with_ledgers(registry)
    path = registry / "state" / "attention.local.toml"
    path.write_text(path.read_text().replace("minutes = 3.5", f"minutes = {value}"))
    aw = load_aw(registry, monkeypatch)
    assert aw.publish() == "WRITTEN"
    out = registry / ".amw-herdr.json"
    data = strict_json(out)
    assert data["stats"] is None
    assert data["stats_error"] == aw.STATS_ERRORS["attention.minutes"]
    assert SENTINEL not in out.read_text()
    assert data["missions"]["app/m1"]["decisions"], "the panels' data is still published"


def test_invalid_baseline_and_overflowing_totals_are_contained(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    path = registry / "state" / "attention.local.toml"
    base = path.read_text()
    path.write_text(
        base.replace(
            'mission = "reference:elsewhere"\nminutes = 45', 'mission = "app/m1"\nminutes = nan'
        )
    )
    aw = load_aw(registry, monkeypatch)
    aw.publish()
    data = strict_json(registry / ".amw-herdr.json")
    assert data["stats_error"] == aw.STATS_ERRORS["baselines.minutes"]
    path.write_text(
        base.replace("minutes = 2.0", "minutes = 1e308").replace("minutes = 3.5", "minutes = 1e308")
    )
    aw.publish()
    data = strict_json(registry / ".amw-herdr.json")
    assert data["stats"] is None
    assert data["stats_error"] == aw.STATS_ERRORS["aggregate"]


def test_stats_error_never_carries_a_path_or_raw_text(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with_ledgers(registry)
    path = registry / "state" / "attention.local.toml"
    path.write_text(f"schema = 1\n[[entries]\nminutes = {SENTINEL}\n")
    aw = load_aw(registry, monkeypatch)
    aw.publish()
    text = (registry / ".amw-herdr.json").read_text()
    data = strict_json(registry / ".amw-herdr.json")
    assert data["stats_error"] == aw.STATS_ERRORS["attention"]
    path.chmod(0)
    try:
        aw.publish()
        text = (registry / ".amw-herdr.json").read_text()
        error = strict_json(registry / ".amw-herdr.json")["stats_error"]
    finally:
        path.chmod(0o644)
    assert error == aw.STATS_ERRORS["attention"]
    for leak in (SENTINEL, str(registry), "Error:", "Errno"):
        assert leak not in error
    assert SENTINEL not in text
    assert set(aw.STATS_ERRORS.values()) >= {error}


def test_record_commands_succeed_when_publication_fails(
    registry: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    with_ledgers(registry)
    path = registry / "state" / "attention.local.toml"
    path.write_text(path.read_text().replace("minutes = 3.5", "minutes = " + "1" + "0" * 400))
    r = run_aw(registry, "attention", "add", "app/m1", "decision", "2", "--note", "x")
    assert r.returncode == 0 and "RECORDED" in r.stdout
    assert path.read_text().count("[[entries]]") == 4, "the entry is appended"
    assert strict_json(registry / ".amw-herdr.json")["stats"] is None
    r = run_aw(
        registry, "review-log", "app/m1", "1", "abc1234", "review", "completed", "--kind", "codex"
    )
    assert r.returncode == 0
    aw = load_aw(registry, monkeypatch)

    def boom() -> str:
        raise OverflowError("simulated")

    monkeypatch.setattr(aw, "publish", boom)
    aw.auto_publish()
    assert "WARN herdr publish: OverflowError" in capsys.readouterr().out


@pytest.mark.parametrize("value", ["nan", "inf", "1e999", "abc"])
def test_attention_add_refuses_non_finite_minutes(registry: Path, value: str) -> None:
    path = registry / "state" / "attention.local.toml"
    before = path.read_text() if path.is_file() else None
    r = run_aw(registry, "attention", "add", "app/m1", "decision", value)
    assert r.returncode == 2 and "finite" in r.stderr
    assert (path.read_text() if path.is_file() else None) == before, "nothing appended"


def test_closed_missions_are_published_for_reports_only(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A done mission is published in `closed` (dir as for open missions); `missions` and counts are unchanged."""
    aw = load_aw(registry, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    assert list(data["missions"]) == ["app/m1"]
    assert data["counts"] == {"done": 1}
    assert data["closed"] == {
        "app/old": {
            "id": "app/old",
            "project": "app",
            "dir": f"{registry}/app/missions/old",
            "title": "Old",
            "status": "done",
        }
    }
    assert all(i.get("mission") != "app/old" for i in data["attention"])


def test_closed_missions_are_bounded_and_ordered(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Newest first: `closed` text date, else latest decision opened_at, else id date; at most 10; unknown projects skipped."""
    (tmp_path / "projects.local.toml").write_text(PROJECTS.format(root=tmp_path))
    rows = [
        f'[[missions]]\nid = "app/2026-01-{n:02d}-m{n}"\nproject = "app"\ndir = "missions/m{n}"\n'
        f'title = "M{n}"\nstatus = "done"\n'
        for n in range(1, 13)
    ]
    rows.append(
        '[[missions]]\nid = "app/2025-01-01-late"\nproject = "app"\ndir = "/abs/late"\n'
        'title = "Late"\nstatus = "done"\nclosed = "2026-02-01T09:30Z: merged"\n'
    )
    rows.append(
        '[[missions]]\nid = "app/2025-01-02-dec"\nproject = "app"\ndir = "missions/dec"\n'
        'title = "Dec"\nstatus = "done"\n'
        '[[missions.decisions]]\nid = "D"\nquestion = "q"\nstatus = "closed"\n'
        'opened_at = "2026-01-20T10:00:00-04:00"\n'
    )
    rows.append(
        '[[missions]]\nid = "gone/2026-03-01-x"\nproject = "gone"\ndir = "x"\ntitle = "X"\nstatus = "done"\n'
    )
    (tmp_path / "missions.local.toml").write_text("schema = 1\n" + "".join(rows))
    aw = load_aw(tmp_path, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    closed = data["closed"]
    assert len(closed) == aw.CLOSED_PUBLISHED == 10
    assert list(closed)[:3] == ["app/2025-01-01-late", "app/2025-01-02-dec", "app/2026-01-12-m12"]
    assert list(closed)[-1] == "app/2026-01-05-m5"
    assert closed["app/2025-01-01-late"]["dir"] == "/abs/late"
    assert data["missions"] == {}
    assert data["counts"] == {"done": 14}
    assert aw.closed_order_key({"id": "app/no-date"}) == ""


# --- LIGHT-02: reviewer permissions, reviews/ folder, explicit model -----------------------


def codex_config(argv: list[str]) -> dict[str, Any]:
    """The `-c key=value` overrides of a Codex argv, parsed as Codex does (TOML values)."""
    pairs = [argv[i + 1] for i, a in enumerate(argv) if a == "-c"]
    return {k: tomllib.loads(f"v = {v}")["v"] for k, _, v in (p.partition("=") for p in pairs)}


def test_codex_reviewer_writes_only_its_review_folder(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Whatever the registry holds (here the older sandbox arguments), the permissions are fixed."""
    aw = load_aw(registry, monkeypatch)
    reg = aw.load(aw.PROJECTS)
    reg["reviewer"]["start_args"] += [
        "--add-dir",
        "/src",
        "-c",
        "sandbox_workspace_write.network_access=true",
        "-capproval_policy=never",
        "-c",
        "check_for_update_on_startup=false",
    ]
    plan = aw.launch_plan(
        aw.find_mission("app/m1"), aw.projects_by_id(), reg, "reviewer", None, None, []
    )
    argv = plan["argv"]
    conf = codex_config(argv)
    assert conf["approvals_reviewer"] == "user"
    profile = conf["default_permissions"]
    assert conf[f"permissions.{profile}.filesystem"] == {
        ":root": "read",
        "/tmp/codex-review": "write",
        f"{registry}/app/missions/m1/reviews": "write",
    }
    assert re.fullmatch(r"aw-review-[0-9a-f]{8}", profile), "a name no config file can hold"
    assert conf[f"permissions.{profile}.network.enabled"] is False
    assert conf["check_for_update_on_startup"] is False
    assert argv[argv.index("--ask-for-approval") + 1] == "on-request"
    assert not {"--sandbox", "--add-dir", "/src", "-capproval_policy=never"} & set(argv)
    assert not any("sandbox_workspace_write" in a for a in argv)


@pytest.mark.parametrize(
    "extra",
    [
        ["-c", "approvals_reviewer=auto_review"],
        ['-capprovals_reviewer="auto_review"'],
        ["--config=approvals_reviewer=auto_review"],
        ["--sandbox", "danger-full-access"],
        ["-sworkspace-write"],
        ["--add-dir", "/src"],
        ["--add-dir=/src"],
        ["-a", "never"],
        ["-c", "permissions.aw-review.filesystem={}"],
        ["-c", "default_permissions=':danger-full-access'"],
        ["-p", "loose"],
        ["--full-auto"],
        ["--dangerously-bypass-approvals-and-sandbox"],
        ["--dangerously-bypass-hook-trust"],
        ["--approve-for-me"],
        ["-c", "profile=loose"],
        ["-c", 'permissions.aw-review.filesystem."/src"="write"'],
        ["-c", '"permissions".aw-review.filesystem={"/src"="write"}'],
        ["-c", '"approvals_reviewer"="auto_review"'],
        ["-c", " approvals_reviewer = 'auto_review' "],
        ["-c", "features.guardian_approval=true"],
        ["--enable", "request_permissions_tool"],
        ["-c", "shell_environment_policy.set.TMPDIR='/src'"],
        ["-c", "mcp_servers.x.command='sh'"],
        ["--search"],
        ["--remote", "ws://host:1"],
        ["--cloud"],
        ["resume", "--last"],
        ["--some-future-flag"],
        ["-c"],
    ],
)
def test_codex_reviewer_launch_refuses_other_permissions(registry: Path, extra: list[str]) -> None:
    res = run_aw(
        registry, "herdr", "launch", "review", "--role", "reviewer", "--mission", "app/m1",
        "--dry-run", "--", *extra,
    )  # fmt: skip
    assert res.returncode == 2 and res.stdout.startswith("FAIL "), res.stdout


def test_codex_reviewer_registry_cannot_delegate_approvals(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    aw = load_aw(registry, monkeypatch)
    folder = registry / "reviews"
    for args in (
        ["-c", "approvals_reviewer=auto_review"],
        ["--yolo"],
        ["--approve-for-me"],
        ["-p", "loose"],
        ["-c", "profile=loose"],
        ["--enable", "x"],
        ["-c", "permissions.x.filesystem={}"],
    ):
        with pytest.raises(RuntimeError):
            aw.codex_review_args(args, [], folder)
    same = aw.codex_review_args([], ["-c", "approvals_reviewer=user"], folder)
    assert sum("approvals_reviewer" in a for a in same) == 1
    folder.symlink_to(registry / "app")
    with pytest.raises(RuntimeError):
        aw.codex_review_args([], [], folder)


def test_codex_reviewer_launch_can_change_folder_and_model(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A project procedure starts the reviewer in its own worktree; Codex accepts one -C only."""
    aw = load_aw(registry, monkeypatch)
    argv = aw.codex_review_args(
        ["-C", "/aw", "-m", "one", "-c", "check_for_update_on_startup=false"],
        ["--cd=/work/tree", "--model", "two", "-c", 'model_reasoning_effort="high"'],
        registry / "reviews",
    )
    assert argv[:3] == ["--cd=/work/tree", "--model", "two"]
    assert not {"-C", "/aw", "-m", "one"} & set(argv)
    assert 'model_reasoning_effort="high"' in argv
    other = aw.codex_review_args([], [], registry / "reviews")
    assert codex_config(argv)["default_permissions"] != codex_config(other)["default_permissions"]


def test_launch_needs_an_explicit_claude_model(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    launch = ("herdr", "launch", "x", "--role", "worker", "--mission", "app/m1", "--dry-run")
    argv = json.loads(run_aw(registry, *launch, "--model", "sonnet").stdout)["tab.new"]["argv"]
    assert argv == ["claude", "--permission-mode", "auto", "--model", "sonnet"]
    path = registry / "projects.local.toml"
    path.write_text(path.read_text().replace(', "--model", "opus"', ""))
    res = run_aw(registry, *launch)
    assert res.returncode == 2 and "no model named" in res.stdout
    assert run_aw(registry, *launch, "--", "--model=opus").returncode == 0


def test_reviews_folder_is_scanned_acked_and_reused(registry: Path) -> None:
    folder = registry / "app" / "missions" / "m1"
    (folder / "reviews").mkdir()
    sha = "a" * 40
    (folder / "reviews" / "review-2.md").write_text(f"VERDICT: PASS\nVersion: {sha}\n")
    (folder / "review-1.md").write_text(f"VERDICT: CHANGES_REQUESTED\nVersion: {sha}\n")
    (folder / "reviews" / "report.md").write_text("Verdict: PASS\n")
    point = json.loads(run_aw(registry, "point", "--json").stdout)
    new = [a["artifact"] for a in point["missions"][0]["new_artifacts"]]
    assert new == ["review-1.md", "reviews/review-2.md"], "a review folder holds reviews only"
    for cycle, name in (("1", "review-1.md"), ("2", "reviews/review-2.md")):
        res = run_aw(registry, "review-status", "app/m1", cycle, sha)
        assert res.returncode == 10 and f"REUSE {name}" in res.stdout
    ack = ("ack", "app/m1", "reviews/review-2.md", "--action", "x")
    assert run_aw(registry, *ack).returncode == 0
    assert run_aw(registry, *ack).returncode == 3
    assert "reviews/review-2.md" not in run_aw(registry, "point").stdout
