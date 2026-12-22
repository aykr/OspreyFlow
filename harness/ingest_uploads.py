"""The Ingest Studio's upload folder made writable by the Conduit before the stack starts (ADR-114
Amendment 33, "as found on the first server, 4 November 2026").

    PYTHONPATH=.:packages python -m harness.ingest_uploads <deployment>/compose.yaml

The renderer bind-mounts `<components.storage.ingest>/uploaded` into the Conduit, writable, over
the read-only ingest root (ADR-067). Nothing made that folder, so Docker made it at the first `up`,
owned by root and `755`; the Conduit runs as `osprey` (`CONDUIT_USER`), so on Linux every upload,
and every demo pack that writes its files there, was refused (`PermissionError: [Errno 13]`). Docker
Desktop on a Mac or Windows lets a container's user write a shared folder whoever owns it, which is
why it never showed there.

So before every `up` (`harness.apply` for install and `ospreyflow apply`, `scripts.refresh` for
`start --build`, `harness.update`, and the `ospreyflow` command's `start` and `switch`), this makes
the folder and, when the Conduit cannot write it, gives it to the Conduit's user: a one-off
container of the Conduit's own image, as root — the way `harness.restore` hands a restored file back
to the Conduit, so there is no further image to pin or trust. Ownership is changed only when the
Conduit cannot write the folder, so an operator's own arrangement (a group of the Conduit's, say)
stays. The folder is never made writable by every account.

**Rootless Docker** (0.7.6 hand-off 019; found in PT 032's trial install, rootless Docker as a
separate account): a container's 0 is the daemon's own account and every other id N is that
account's subordinate range's `base + N - 1` on the host, so the Conduit's 10001 is not host uid
10001. Each decision here is made with the Conduit's ids **as the host sees them**
(`conduit_host_ids`), so a folder handed to host 10001 is given over again, from inside a container
as root there, which Docker maps. **And the ingest root the upload folder is mounted beneath must
let the Conduit pass**: a root at `700` stops it reaching the folder whoever owns that, so it is
checked and refused in words, never changed here.
"""

from __future__ import annotations

import os
import stat
import subprocess
import sys
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import yaml

from harness.render import INGEST_CONTAINER_PATH, INGEST_UPLOAD_SUBDIR, TILES_BUILT_SUBDIR
from schemas.deployment import TILES_CONTAINER_PATH

#: **The Conduit's user, as `services/api/Dockerfile` makes it**: `useradd --create-home --uid 10001
#: osprey`, which also makes the group `osprey`, 10001 (checked with `docker exec … id` on the first
#: server, 4 November 2026). `test_ingest_uploads.py` fails if the Dockerfile's uid moves.
CONDUIT_USER = (10001, 10001)

#: Where the Conduit sees the upload folder.
UPLOAD_CONTAINER_PATH = f"{INGEST_CONTAINER_PATH}/{INGEST_UPLOAD_SUBDIR}"
#: ADR-147 decision 3: where a basemap built in the Conduit is written, the tiles folder's one
#: writable door, the same case as the upload folder.
BUILT_CONTAINER_PATH = f"{TILES_CONTAINER_PATH}/{TILES_BUILT_SUBDIR}"
#: Every writable folder the Conduit mounts over a read-only one, with what goes in it.
WRITABLE_DOORS = {
    UPLOAD_CONTAINER_PATH: "the Ingest Studio's uploads and the demo packs' files",
    BUILT_CONTAINER_PATH: "a basemap built in the Conduit",
}

#: Docker Engine on Linux enforces the host folder's owner and mode on a container's user; Docker
#: Desktop's file sharing (macOS, Windows) does not, so there nothing is done, as before.
DOCKER_ENFORCES_OWNERSHIP = sys.platform.startswith("linux")

#: The filesystem, as this module reads and writes it (a test stands in a Linux one).
_stat: Callable[[Path], os.stat_result] = os.stat


def _ask_docker_rootless() -> bool:
    from harness.local_ca import docker_is_rootless

    return docker_is_rootless()


#: Whether the Docker in use is rootless (`docker info`); a test stands one in.
_docker_rootless: Callable[[], bool] = _ask_docker_rootless


def subordinate_bases_from(subuid: Path, subgid: Path, *, name: str, uid: int) -> tuple[int, int]:
    """The first id of the account's subordinate uid and gid ranges (`/etc/subuid`, `/etc/subgid`,
    each line `account:first:count`, the account by name or uid); 0 where none is listed."""

    def first(path: Path) -> int:
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return 0
        for line in lines:
            parts = line.strip().split(":")
            if len(parts) == 3 and parts[0] in (name, str(uid)) and parts[1].isdigit():
                return int(parts[1])
        return 0

    return first(subuid), first(subgid)


def _read_subordinate_bases() -> tuple[int, int]:
    import pwd

    uid = os.getuid()
    name = pwd.getpwuid(uid).pw_name
    return subordinate_bases_from(Path("/etc/subuid"), Path("/etc/subgid"), name=name, uid=uid)


#: The installer's subordinate ranges' first ids; a test stands them in.
_subordinate_bases: Callable[[], tuple[int, int]] = _read_subordinate_bases


def conduit_host_ids() -> tuple[int, int]:
    """The Conduit's uid and gid as the host sees them: its own on rootful Docker; under rootless
    Docker, the subordinate ranges' `base + id - 1`, which is what the kernel checks."""
    uid, gid = CONDUIT_USER
    if not _docker_rootless():
        return uid, gid
    base_uid, base_gid = _subordinate_bases()
    if not base_uid or not base_gid:
        raise UploadFolderRefused(
            "Docker here is rootless, but this account has no subordinate ids in /etc/subuid and "
            "/etc/subgid, so the Conduit's own account cannot be known. Nothing was started. Give "
            "the account a range (usermod --add-subuids and --add-subgids) and run this again."
        )
    return base_uid + uid - 1, base_gid + gid - 1


def _make(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)


#: `(exit code, what it said)` for a command.
Run = Callable[[Sequence[str]], tuple[int, str]]


class UploadFolderRefused(Exception):
    """The Conduit cannot write the upload folder and it could not be given to it."""


def _compose_argv(compose_file: Path) -> list[str]:
    return [
        "docker", "compose", "--env-file", str(compose_file.parent / "deployment.env"),
        "-f", str(compose_file),
    ]  # fmt: skip


def upload_folder(compose_file: Path, target: str = UPLOAD_CONTAINER_PATH) -> Path | None:
    """The host folder the rendered Conduit mounts at `UPLOAD_CONTAINER_PATH`, read as Compose reads
    a bind source (a relative one from the compose file's folder); `None` when it mounts none, or
    when there is no compose file (the `up` after this then says so by name)."""
    if not compose_file.is_file():
        return None
    document = yaml.safe_load(compose_file.read_text(encoding="utf-8")) or {}
    api = (document.get("services") or {}).get("api")
    if not isinstance(api, dict):
        return None
    for volume in api.get("volumes") or []:
        source, mounted = _bind(volume)
        if mounted == target and source:
            return Path(os.path.normpath(compose_file.parent / source))
    return None


def _bind(volume: Any) -> tuple[str, str]:
    if isinstance(volume, dict):
        return str(volume.get("source", "")), str(volume.get("target", ""))
    parts = str(volume).split(":")
    return (parts[0], parts[1]) if len(parts) >= 2 else ("", "")


def _bits(found: os.stat_result, ids: tuple[int, int], user: int, group: int, other: int) -> bool:
    uid, gid = ids
    wanted = user if found.st_uid == uid else group if found.st_gid == gid else other
    return found.st_mode & wanted == wanted


def conduit_can_write(found: os.stat_result, ids: tuple[int, int] = CONDUIT_USER) -> bool:
    """Whether the Conduit's user may make files in a folder, as Linux decides it: the owner's bits
    if it owns the folder, else the group's if the folder is its group's, else everyone's. `ids`
    are the Conduit's as the host sees them (`conduit_host_ids`)."""
    if not stat.S_ISDIR(found.st_mode):
        return False
    return _bits(found, ids, stat.S_IWUSR | stat.S_IXUSR, stat.S_IWGRP | stat.S_IXGRP,
                 stat.S_IWOTH | stat.S_IXOTH)  # fmt: skip


def conduit_can_pass(found: os.stat_result, ids: tuple[int, int]) -> bool:
    """Whether the Conduit's user may pass through a folder to one mounted beneath it (search)."""
    return _bits(found, ids, stat.S_IXUSR, stat.S_IXGRP, stat.S_IXOTH)


def give_to_conduit_argv(compose_file: Path, target: str = UPLOAD_CONTAINER_PATH) -> list[str]:
    """A one-off container of the deployment's own Conduit image, as root, with the Conduit's own
    mounts, changing the upload folder's owner and nothing else. `--no-deps` starts nothing more."""
    uid, gid = CONDUIT_USER
    return _compose_argv(compose_file) + [
        "run", "--rm", "--no-deps", "--user", "0", "--entrypoint", "chown", "api",
        f"{uid}:{gid}", target,
    ]  # fmt: skip


def prepare(compose_file: Path, *, run: Run) -> str:
    """Make each writable door the Conduit mounts (`WRITABLE_DOORS`) writable by it, or raise
    `UploadFolderRefused` saying why and what to do. Returns what was done, for the caller's
    record."""
    done = [
        _prepare_one(compose_file, folder, target, run=run)
        for target in WRITABLE_DOORS
        if (folder := upload_folder(compose_file, target)) is not None
    ]
    return "; ".join(done) if done else "the Conduit mounts no upload folder"


def _mounted_above(compose_file: Path, target: str) -> Path | None:
    """The host folder mounted at the container folder above `target` (the read-only ingest or
    tiles root), which the Conduit passes through to reach it."""
    return upload_folder(compose_file, target.rsplit("/", 1)[0])


def _prepare_one(compose_file: Path, folder: Path, target: str, *, run: Run) -> str:
    if not DOCKER_ENFORCES_OWNERSHIP:
        return f"{folder}: Docker here lets the Conduit write it whoever owns it"
    ids = conduit_host_ids()
    root = _mounted_above(compose_file, target)
    if root is not None:
        try:
            above: os.stat_result | None = _stat(root)
        except OSError:
            above = None
        if above is not None and not conduit_can_pass(above, ids):
            raise UploadFolderRefused(
                f"the Conduit (uid {ids[0]} on this host) cannot pass through {root} to reach "
                f"{folder}, where {WRITABLE_DOORS[target]} go: {root} lets only its owner in. "
                f"Nothing was started. Let others pass through it, without reading or writing it "
                f"(chmod o+x {root}), or give it the Conduit's group (gid {ids[1]}) with g+rx, and "
                "run this again."
            )
    try:
        _make(folder)
    except OSError:
        # The folder's parent is not this account's to write. The one-off container below mounts
        # it, so Docker makes it (as root, as `up` would have) and the container gives it over.
        pass
    try:
        found: os.stat_result | None = _stat(folder)
    except OSError:  # not there yet, or behind a folder this account may not enter
        found = None
    if found is not None and conduit_can_write(found, ids):
        return f"{folder}: the Conduit can already write it"
    code, said = run(give_to_conduit_argv(compose_file, target))
    if code != 0:
        uid, gid = ids
        raise UploadFolderRefused(
            f"the Conduit (uid {uid}) cannot write {folder}, where {WRITABLE_DOORS[target]} "
            f"go, and giving it to the Conduit failed: "
            f"{said.strip() or f'exit {code}'}. Nothing was started. Give it to the Conduit "
            f"yourself (sudo mkdir -p {folder} && sudo chown {uid}:{gid} {folder}) and run this "
            "again."
        )
    return f"{folder}: given to the Conduit (uid {CONDUIT_USER[0]})"


def _subprocess(argv: Sequence[str]) -> tuple[int, str]:
    done = subprocess.run(list(argv), capture_output=True, text=True, check=False)
    return done.returncode, (done.stderr or done.stdout)


def main(argv: Sequence[str] | None = None, *, run: Run = _subprocess) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 1:
        print("usage: python -m harness.ingest_uploads <deployment>/compose.yaml", file=sys.stderr)
        return 2
    try:
        prepare(Path(args[0]), run=run)
    except UploadFolderRefused as refused:
        print(f"ospreyflow: {refused}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
