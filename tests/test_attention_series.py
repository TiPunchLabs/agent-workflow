"""Weekly attention series for the Statistics charts (mission 2026-12-18-attention-charts)."""

from __future__ import annotations

import importlib.machinery
import importlib.util
import re
import subprocess
import sys
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

AW = Path(__file__).resolve().parent.parent / "bin" / "aw"

# Eight projects so that the series folds two of them into « autres ».
PROJECTS = ["alpha", "beta", "gamma", "delta", "eps", "zeta", "eta", "theta"]

# (at, mission, kind, minutes, observed)
ENTRIES: list[tuple[str, str, str, float, bool]] = [
    # alpha/2026-12-01-a: baseline 100 → budget 20; 30 min used → drift (30 %).
    ("2026-11-30T10:00-04:00", "alpha/2026-12-01-a", "decision", 20.0, False),
    ("2026-12-14T10:00Z", "alpha/2026-12-01-a", "review", 6.0, False),
    ("2026-12-14T11:00Z", "alpha/2026-12-01-a", "review", 4.0, True),
    # alpha/2026-11-20-closed: done, baseline 50 → still in alpha's ratio.
    ("2026-11-30T15:00Z", "alpha/2026-11-20-closed", "decision", 2.0, False),
    # alpha/2026-12-02-b: open, no baseline.
    ("2026-12-15T09:00Z", "alpha/2026-12-02-b", "exchange", 5.0, False),
    # beta/2026-12-01-c: baseline 200 → budget 40; 10 min → within (5 %).
    ("2026-11-30T12:00Z", "beta/2026-12-01-c", "framing", 10.0, False),
    # Outside the registry.
    ("2026-12-15T12:00Z", "install", "install", 2.0, False),
    # A hand-edited kind outside ATTENTION_KINDS.
    ("2026-12-15T13:00Z", "gamma/2026-11-01-g", "pairing", 1.0, False),
    # No time: counted in totals, not in any week.
    ("2026-12-15", "beta/2026-12-01-c", "decision", 4.0, False),
    *[
        (f"2026-12-15T14:0{i}Z", f"{p}/2026-11-01-{p}", "decision", 1.0 + i, False)
        for i, p in enumerate(PROJECTS[2:])
    ],
]
BASELINES = [
    ("alpha/2026-12-01-a", 50),  # superseded: the last baseline of a mission wins
    ("alpha/2026-12-01-a", 100),
    ("beta/2026-12-01-c", 200),
    ("alpha/2026-11-20-closed", 50),
    ("done/2026-12-01-x", 80),  # unknown project: ignored
]


def toml_value(v: Any) -> str:
    """TOML literal of a fixture value."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    return '"' + str(v) + '"'


def build(root: Path) -> None:
    """Write a registry with the fixture projects, missions and attention ledger."""
    projects = [f'schema = 1\n[pilot]\nfolder = "{root}"\n']
    for p in PROJECTS:
        (root / p / "missions").mkdir(parents=True)
        projects.append(
            f'[[projects]]\nid = "{p}"\npath = "{root / p}"\nmissions_dir = "missions"\n'
        )
    (root / "projects.local.toml").write_text("\n".join(projects))
    missions = ["schema = 1"]
    mids = {e[1] for e in ENTRIES if "/" in e[1]} | {"beta/2026-12-20-new"}
    for mid in sorted(mids):
        project, name = mid.split("/")
        (root / project / "missions" / name).mkdir()
        status = "done" if project not in ("alpha", "beta") or "closed" in name else "in_progress"
        missions.append(
            f'[[missions]]\nid = "{mid}"\nproject = "{project}"\ndir = "missions/{name}"\n'
            f'title = "{name}"\nstatus = "{status}"\nnext_action = "x"\n'
        )
    (root / "missions.local.toml").write_text("\n".join(missions))
    ledger = ["schema = 1"]
    for mid, minutes in BASELINES:
        ledger.append(f'[[baselines]]\nmission = "{mid}"\nminutes = {minutes}\nestimated = true\n')
    for at, mid, kind, minutes, observed in ENTRIES:
        fields = {"at": at, "mission": mid, "kind": kind, "minutes": minutes, "observed": observed}
        ledger.append(
            "[[entries]]\n" + "".join(f"{k} = {toml_value(v)}\n" for k, v in fields.items())
        )
    (root / "state").mkdir()
    (root / "state" / "attention.local.toml").write_text("\n".join(ledger))


@pytest.fixture
def registry(tmp_path: Path) -> Path:
    """The fixture registry."""
    build(tmp_path)
    return tmp_path


def load_aw(root: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Import bin/aw as a module against a temp registry."""
    monkeypatch.setenv("AW_ROOT", str(root))
    loader = importlib.machinery.SourceFileLoader("aw_series_test", str(AW))
    spec = importlib.util.spec_from_loader("aw_series_test", loader)
    assert spec
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


def run_aw(root: Path, *argv: str) -> subprocess.CompletedProcess[str]:
    """Run bin/aw against a temp registry."""
    return subprocess.run(
        [sys.executable, str(AW), *argv],
        capture_output=True,
        text=True,
        env={"AW_ROOT": str(root), "PATH": "/usr/bin:/bin"},
        check=False,
    )


def series(root: Path, monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """The published attention block."""
    aw = load_aw(root, monkeypatch)
    return aw.stats_block(aw.missions(), aw.projects_by_id())["attention"]


def test_weeks_cover_the_whole_history_without_gaps(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    att = series(registry, monkeypatch)
    weeks = [w["week"] for w in att["series"]["weekly"]]
    assert weeks == ["2026-W49", "2026-W50", "2026-W51"], "W50 has no entry but stays on the axis"
    w50 = att["series"]["weekly"][1]
    assert (w50["estimated_minutes"], w50["observed_minutes"], w50["project_shares"]) == (0, 0, {})
    assert w50["leader"] is None and w50["objective"] is None


def test_weekly_totals_match_by_week_and_keep_estimated_apart(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    att = series(registry, monkeypatch)
    by_week = {w["week"]: w for w in att["by_week"]}
    for w in att["series"]["weekly"]:
        old = by_week.get(w["week"], {"estimated_minutes": 0, "observed_minutes": 0})
        assert w["estimated_minutes"] == old["estimated_minutes"]
        assert w["observed_minutes"] == old["observed_minutes"]
        for buckets in (w["projects"], w["kinds"]):
            est = sum(b["estimated_minutes"] for b in buckets.values())
            obs = sum(b["observed_minutes"] for b in buckets.values())
            assert est == pytest.approx(w["estimated_minutes"])
            assert obs == pytest.approx(w["observed_minutes"])
    w51 = att["series"]["weekly"][2]
    assert w51["projects"]["alpha"] == {"estimated_minutes": 11.0, "observed_minutes": 4.0}
    assert w51["kinds"]["review"] == {"estimated_minutes": 6.0, "observed_minutes": 4.0}


def test_project_shares_sum_to_100_and_fold_into_autres(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    se = series(registry, monkeypatch)["series"]
    assert len(se["project_keys"]) == 8
    assert se["project_keys"][-2:] == ["autres", "hors registre"]
    assert se["folded_projects"] == ["delta", "gamma"], "the two smallest projects fold"
    for w in se["weekly"]:
        if w["project_shares"]:
            assert sum(w["project_shares"].values()) == pytest.approx(100.0, abs=1e-9)
            assert set(w["project_shares"]) == set(se["project_keys"])
    w51 = se["weekly"][2]
    assert w51["project_shares"]["hors registre"] > 0
    assert w51["leader"] == {"project": "alpha", "share": w51["leader"]["share"]}


def test_shares_largest_remainder(monkeypatch: pytest.MonkeyPatch, registry: Path) -> None:
    aw = load_aw(registry, monkeypatch)
    out = aw.shares({"a": 1.0, "b": 1.0, "c": 1.0})
    assert sum(out.values()) == pytest.approx(100.0) and sorted(out.values()) == [33.3, 33.3, 33.4]
    assert aw.shares({"a": 0.0}) == {}


def test_unknown_kind_folds_into_other(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    se = series(registry, monkeypatch)["series"]
    assert se["kind_keys"][-1] == "other"
    assert "pairing" not in se["kind_keys"]
    assert se["weekly"][2]["kinds"]["other"]["estimated_minutes"] == 1.0


def test_objective_line_only_where_a_baselined_mission_got_attention(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    w49, w50, w51 = series(registry, monkeypatch)["series"]["weekly"]
    # W49: alpha-a (budget 20 over its 2 weeks → 10) + beta-c (40 over 1 week) + alpha-closed (10).
    assert w49["objective"] == {
        "missions": 3,
        "estimated_minutes": 32.0,
        "observed_minutes": 0.0,
        "budget": 60.0,
    }
    assert w50["objective"] is None
    assert w51["objective"] == {
        "missions": 1,
        "estimated_minutes": 6.0,
        "observed_minutes": 4.0,
        "budget": 10.0,
    }


def test_mixed_baselined_week_keeps_estimated_and_observed_apart(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Review 1 F1: 60 estimated + 60 observed minutes of one baselined mission in one week."""
    aw = load_aw(registry, monkeypatch)
    mid = "alpha/2026-12-01-a"
    rows = [
        ("2026-W51", mid, "alpha", "decision", "estimated", 60.0),
        ("2026-W51", mid, "alpha", "review", "observed", 60.0),
    ]
    pop = [{"id": mid, "project": "alpha", "status": "in_progress"}]
    se = aw.attention_series(
        rows, {mid: 100.0}, pop, {mid: {"estimated_minutes": 60.0, "observed_minutes": 60.0}}
    )
    (w,) = se["weekly"]
    assert w["objective"] == {
        "missions": 1,
        "estimated_minutes": 60.0,
        "observed_minutes": 60.0,
        "budget": 20.0,
    }
    assert w["projects"]["alpha"] == {"estimated_minutes": 60.0, "observed_minutes": 60.0}
    assert w["kinds"]["decision"] == {"estimated_minutes": 60.0, "observed_minutes": 0.0}
    assert w["kinds"]["review"] == {"estimated_minutes": 0.0, "observed_minutes": 60.0}


def test_projects_vs_objective_with_and_without_baseline(
    registry: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    rows = {p["project"]: p for p in series(registry, monkeypatch)["series"]["projects"]}
    assert set(rows) == {"alpha", "beta"}, "only projects with an open mission"
    a = rows["alpha"]
    # alpha-a (100, 30 min) and the closed alpha mission (50, 2 min) both count: 32 / 150.
    assert a["with_baseline"] == {
        "missions": 2,
        "baseline": 150.0,
        "estimated_minutes": 28.0,
        "observed_minutes": 4.0,
        "budget": 30.0,
        "ratio": 0.213,
        "drift": True,
    }
    assert a["active_missions"] == 2, "the closed mission is not an open one"
    assert a["without_baseline"] == {
        "missions": 1,
        "estimated_minutes": 5.0,
        "observed_minutes": 0.0,
    }
    b = rows["beta"]
    # The untimed entry (4 min) counts in the ratio, as in `attention summary`.
    assert (b["with_baseline"]["ratio"], b["with_baseline"]["drift"]) == (0.07, False)
    assert b["without_baseline"]["missions"] == 1  # beta/2026-12-20-new
    assert "ratio" not in b["without_baseline"]


def test_numbers_match_attention_summary(registry: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    att = series(registry, monkeypatch)
    out = run_aw(registry, "attention", "summary")
    assert out.returncode == 0, out.stderr
    summary = {
        m.group(1): (float(m.group(2)), m.group(3))
        for m in re.finditer(r"^(\S+): ([\d.]+) min.*ratio (\S+)$", out.stdout, re.MULTILINE)
    }
    ratios = {r["mission"]: r for r in att["ratio"]}
    assert set(ratios) == {
        "alpha/2026-12-01-a",
        "alpha/2026-11-20-closed",
        "beta/2026-12-01-c",
    }, "one row per mission"
    for mid, r in ratios.items():
        assert summary[mid][0] == pytest.approx(r["minutes"])
        assert summary[mid][1] == f"{r['ratio']:.0%}"
    total = sum(float(m) for m, _ in summary.values())
    assert total == pytest.approx(att["estimated"]["minutes"] + att["observed"]["minutes"])
    rows = {p["project"]: p for p in att["series"]["projects"]}
    used = rows["alpha"]["with_baseline"]
    alpha = summary["alpha/2026-12-01-a"][0] + summary["alpha/2026-11-20-closed"][0]
    assert used["estimated_minutes"] + used["observed_minutes"] == alpha


def test_baseline_command_records_once(registry: Path) -> None:
    ok = run_aw(
        registry, "attention", "baseline", "beta/2026-12-20-new", "60", "--basis", "estimate"
    )
    assert (ok.returncode, ok.stdout.splitlines()[0]) == (0, "RECORDED")
    text = (registry / "state" / "attention.local.toml").read_text()
    assert (
        'mission = "beta/2026-12-20-new"\nminutes = 60.0\nestimated = true\nbasis = "estimate"'
        in text
    )
    again = run_aw(registry, "attention", "baseline", "beta/2026-12-20-new", "70", "--basis", "x")
    assert again.returncode == 2 and "already has a baseline" in again.stderr
    for argv in (
        ["beta/x", "0", "--basis", "x"],
        ["beta/x", "nan", "--basis", "x"],
        ["beta/x", "5"],
    ):
        assert run_aw(registry, "attention", "baseline", *argv).returncode == 2
    assert (registry / "state" / "attention.local.toml").read_text() == text


def test_check_warns_on_new_mission_without_baseline(registry: Path) -> None:
    out = run_aw(registry, "check")
    assert out.returncode == 0, out.stdout
    warns = [line for line in out.stdout.splitlines() if "no attention baseline" in line]
    expected = (
        "WARN mission beta/2026-12-20-new: no attention baseline "
        "(bin/aw attention baseline beta/2026-12-20-new <minutes>)"
    )
    assert warns == [expected], "only open missions framed from the rule day on"
    run_aw(registry, "attention", "baseline", "beta/2026-12-20-new", "60", "--basis", "x")
    assert "no attention baseline" not in run_aw(registry, "check").stdout
