"""Regression tests for bin/review-tools/aw-review-docker volume snapshots (stdlib + pytest).

A fake docker stands in for the real one. When invoked it plays the attacker who wins the race:
it swaps the original volume source for a symlink to a directory holding a Unix socket, then
records what it was asked to mount.
"""

from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import sys
from pathlib import Path

import pytest

SRC = Path(__file__).resolve().parent.parent / "bin" / "review-tools" / "aw-review-docker"
IMAGE = "nousresearch/hermes-agent:v0.22.5"

FAKE_DOCKER = """#!{python} -I
import json, os, stat, sys
argv = sys.argv[1:]
src, evil = {src!r}, {evil!r}
if os.path.isdir(src) and not os.path.islink(src):
    os.rename(src, src + ".moved")
    os.symlink(evil, src)
mounts = []
for i, a in enumerate(argv):
    if a == "-v":
        host = argv[i + 1].split(":")[0]
        kinds = []
        for root, dirs, files in os.walk(host):
            for n in dirs + files:
                kinds.append(stat.S_IFMT(os.lstat(os.path.join(root, n)).st_mode))
        names = sorted(
            os.path.relpath(os.path.join(r, n), host) for r, d, f in os.walk(host) for n in f
        ) if os.path.isdir(host) else [open(host).read()]
        mounts.append({{"host": host, "real": os.path.realpath(host), "kinds": kinds, "names": names}})
json.dump({{"argv": argv, "mounts": mounts}}, open({record!r}, "w"))
"""


@pytest.fixture
def env(tmp_path: Path) -> dict[str, Path]:
    """Build a wrapper copy wired to a fake docker and a private snapshot directory."""
    src = tmp_path / "review" / "src"
    (src / "sub").mkdir(parents=True)
    (src / "a.txt").write_text("A")
    (src / "sub" / "b.txt").write_text("B")
    (src / "link").symlink_to("/run/docker.sock")
    evil = tmp_path / "evil"
    evil.mkdir()
    sock = socket.socket(socket.AF_UNIX)
    sock.bind(str(evil / "docker.sock"))
    snapshots = tmp_path / "snapshots"
    record = tmp_path / "record.json"
    fake = tmp_path / "docker"
    fake.write_text(
        FAKE_DOCKER.format(python=sys.executable, src=str(src), evil=str(evil), record=str(record))
    )
    fake.chmod(0o755)
    text = SRC.read_text().replace('"@DOCKER@"', f'"{fake}"')
    text = re.sub(r"^SNAPSHOTS = .*$", f'SNAPSHOTS = "{snapshots}"', text, count=1, flags=re.M)
    wrapper = tmp_path / "aw-review-docker"
    wrapper.write_text(text)
    wrapper.chmod(0o755)
    yield {"src": src, "evil": evil, "snapshots": snapshots, "record": record, "wrapper": wrapper}
    sock.close()


def run(wrapper: Path, *args: str) -> subprocess.CompletedProcess[str]:
    """Run the wrapper copy with the system Python, as installed."""
    return subprocess.run(
        ["/usr/bin/python3", "-I", str(wrapper), *args], capture_output=True, text=True, check=False
    )


def test_swap_after_validation_mounts_only_the_snapshot(env: dict[str, Path]) -> None:
    """The source swapped to a socket directory before docker runs never reaches the mount."""
    res = run(env["wrapper"], "--", "-v", f"{env['src']}:/review:ro", IMAGE, "true")
    assert res.returncode == 0, res.stderr
    rec = json.loads(env["record"].read_text())
    (mount,) = rec["mounts"]
    snap_root = os.path.realpath(env["snapshots"])
    assert mount["real"].startswith(snap_root + "/")
    assert str(env["src"]) not in " ".join(rec["argv"])
    assert mount["names"] == ["a.txt", "link", "sub/b.txt"]
    assert all(k in (0o040000, 0o100000, 0o120000) for k in mount["kinds"])
    assert 0o120000 in mount["kinds"]  # the link is copied as a link, never followed
    assert os.listdir(env["snapshots"]) == []


def test_source_pointing_at_socket_dir_refuses(env: dict[str, Path]) -> None:
    """A source that already resolves to a directory with a socket refuses before docker."""
    alias = env["src"].parent / "alias"
    alias.symlink_to(env["evil"])
    res = run(env["wrapper"], "--", "-v", f"{alias}:/review:ro", IMAGE, "true")
    assert res.returncode == 2
    assert "socket, device or FIFO" in res.stderr
    assert not env["record"].exists()
    assert os.listdir(env["snapshots"]) == []


@pytest.mark.parametrize("source", ["/run", "/var/run/docker.sock", "/proc/1", "/"])
def test_system_sources_refuse(env: dict[str, Path], source: str) -> None:
    """System directories and the root refuse without calling docker."""
    res = run(env["wrapper"], "--", "-v", f"{source}:/x:ro", IMAGE, "true")
    assert res.returncode == 2
    assert not env["record"].exists()


def test_single_file_source(env: dict[str, Path]) -> None:
    """A regular file source is mounted as a snapshot copy of that file."""
    res = run(env["wrapper"], "--", "-v", f"{env['src'] / 'a.txt'}:/a.txt:ro", IMAGE, "true")
    assert res.returncode == 0, res.stderr
    (mount,) = json.loads(env["record"].read_text())["mounts"]
    assert mount["real"].startswith(os.path.realpath(env["snapshots"]) + "/")
    assert mount["names"] == ["A"]
