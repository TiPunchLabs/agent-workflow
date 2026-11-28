"""Tests for the Herdr App parts of bin/aw (stdlib only; run with `uv run --with pytest pytest`)."""

from __future__ import annotations

import importlib.machinery
import importlib.util
import json
import subprocess
import sys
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
executor_args = ["--permission-mode", "auto"]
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
    return subprocess.run([sys.executable, str(AW), *argv], capture_output=True, text=True,
                          env={"AW_ROOT": str(root), "PATH": "/usr/bin:/bin"}, check=False)


def test_payload_has_open_missions_criteria_and_open_decisions(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    data = aw.herdr_payload(aw.missions(), aw.projects_by_id())
    assert list(data["missions"]) == ["app/m1"]
    m = data["missions"]["app/m1"]
    assert m["title"] == "Mission one"
    assert [c["id"] for c in m["criteria"]] == ["AC1", "AC2"]
    assert m["criteria"][1]["status"] == "pending"
    assert [d["id"] for d in m["decisions"]] == ["D1"]
    assert m["audit"] == str(registry / "app" / "missions" / "m1" / "AUDIT.md")


def test_publish_is_idempotent_and_tracks_registry(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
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
    assert plan == [("t5", ["amw.role="]), ("t2", ["amw.role=pilot", "amw.name=pilotage", "amw.root=/root"])]
    again = aw.pilot_label_plan([term("t2", **{"amw.role": "pilot"})], "t2", "/root", "pilotage", "app/m1")
    assert again == [("t2", ["amw.role=pilot", "amw.name=pilotage", "amw.root=/root", "amw.mission=app/m1"])]


def test_launch_plan_uses_registry_args(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    m = aw.find_mission("app/m1")
    reg = aw.load(aw.PROJECTS)
    worker = aw.launch_plan(m, aw.projects_by_id(), reg, "worker", None, None, [])
    assert worker == {"kind": "claude", "folder": str(registry / "wt"), "argv": ["claude", "--permission-mode", "auto"]}
    codex = aw.launch_plan(m, aw.projects_by_id(), reg, "reviewer", None, None, [])
    assert codex["argv"][:3] == ["codex", "-C", str(registry)]
    assert "--add-dir" not in codex["argv"]
    outside = aw.launch_plan(m, aw.projects_by_id(), reg, "reviewer", None, "/elsewhere", [])
    assert outside["argv"][-2:] == ["--add-dir", "/elsewhere"]
    fallback = aw.launch_plan(m, aw.projects_by_id(), reg, "reviewer", "claude", None, ["--model", "x"])
    assert fallback["argv"] == ["claude", "--permission-mode", "acceptEdits", "--model", "x"]
    assert aw.tab_label("worker", "claude", "app", "health check") == "EXÉCUTION — app · health check"
    assert aw.tab_label("reviewer", "codex", "app", "health check") == "REVUE — Codex · app health check"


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
            return {"spaces": [{"tabs": [{"id": tid, "name": "1", "terminals": [{"terminal": x, "pane": "p" + x} for x in xs]}
                                         for tid, xs in self.tabs.items()]}]}
        if argv[:2] == ["herdr-app", "do"]:
            return {}
        raise AssertionError(argv)


def test_pilot_command_moves_the_role_and_renames_only_its_tab(registry: Path, monkeypatch: pytest.MonkeyPatch,
                                                                capsys: pytest.CaptureFixture[str]) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr([term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA"}),
                      term("t5", **{"herdr.space": "sp", "herdr.tab": "tbB", "amw.role": "pilot"})],
                     {"tbA": ["t2"], "tbB": ["t5"]})
    monkeypatch.setattr(aw, "run_json", fake)
    args = aw.argparse.Namespace(action="pilot", terminal="t2", root=None, mission=None, no_rename=False)
    assert aw.cmd_herdr(args) == 0
    assert fake.terms["t2"]["labels"]["amw.role"] == "pilot"
    assert "amw.role" not in fake.terms["t5"]["labels"]
    renames = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.rename"]]
    assert renames == [{"id": "tbA", "name": "Poste de pilotage"}]
    assert "PILOT t2" in capsys.readouterr().out


def test_close_refuses_pilot_and_shared_tabs(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr([term("t2", **{"herdr.tab": "tbA", "amw.role": "pilot"}),
                      term("t7", **{"herdr.tab": "tbC", "amw.role": "worker", "amw.name": "exec-x"}),
                      term("t8", **{"herdr.tab": "tbD", "amw.role": "worker", "amw.name": "exec-y"}),
                      term("t9", **{"herdr.tab": "tbD"})],
                     {"tbA": ["t2"], "tbC": ["t7"], "tbD": ["t8", "t9"]})
    monkeypatch.setattr(aw, "run_json", fake)
    ns = aw.argparse.Namespace
    assert aw.cmd_herdr(ns(action="close", target="t2")) == 1
    assert aw.cmd_herdr(ns(action="close", target="exec-y")) == 1
    assert aw.cmd_herdr(ns(action="close", target="exec-x")) == 0
    closes = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.close"]]
    assert closes == [{"id": "tbC", "confirmed": True}]


def test_launch_labels_the_new_terminal_in_the_pilot_space(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    aw = load_aw(registry, monkeypatch)
    fake = FakeHerdr([term("t2", **{"herdr.space": "sp", "herdr.tab": "tbA", "amw.role": "pilot"})], {"tbA": ["t2"]})

    def run(argv: list[str]) -> Any:
        if argv[:3] == ["herdr-app", "do", "tab.new"]:
            fake.calls.append(argv)
            fake.terms["t9"] = term("t9", **{"herdr.space": "sp", "herdr.tab": "tbN"})
            fake.tabs["tbN"] = ["t9"]
            return {"space": "sp", "tab": "tbN", "terminal": "t9"}
        return fake(argv)

    monkeypatch.setattr(aw, "run_json", run)
    ns = aw.argparse.Namespace(action="launch", name="exec-z", role="worker", mission="app/m1", subject="health",
                               tab_label=None, kind=None, cwd=None, space=None, dry_run=False, extra=[])
    assert aw.cmd_herdr(ns) == 0
    req = next(json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "tab.new"])
    assert req["space"] == "sp" and req["focus"] is False and req["name"] == "EXÉCUTION — app · health"
    assert fake.terms["t9"]["labels"]["amw.role"] == "worker"
    assert fake.terms["t9"]["labels"]["amw.mission"] == "app/m1"
    renames = [json.loads(c[3]) for c in fake.calls if c[:3] == ["herdr-app", "do", "pane.rename"]]
    assert renames == [{"pane": "pt9", "name": "EXÉCUTION — app · health"}]
