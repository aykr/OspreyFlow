"""Imported first by the fork server a SQL step's child is started from
(`sql_transform._forkserver`, 0.7.7 item 0.16, hand-off 009): the fork server starts with the
Conduit's environment, passwords and keys among it, and every step's child is forked from it. So,
before anything else is imported there, the environment is cut to what a SQL step's DuckDB needs
(`KEPT`), and the block the process was started with is overwritten, so that neither `os.environ`
nor `/proc/<pid>/environ` of the fork server or of any child holds the rest. The fork server is
single-threaded here.

Only in the fork server: imported anywhere else (a test reading `KEPT`), it cuts nothing."""

from __future__ import annotations

import ctypes
import os
import sys
from types import FrameType

#: The variables a child keeps: where programs are, the locale, the time zone and temporary space.
KEPT = ("PATH", "LANG", "LC_ALL", "LC_CTYPE", "TZ", "TMPDIR", "HOME")


def _in_the_fork_server() -> bool:
    """Whether this import is the fork server's preload: `multiprocessing.forkserver.main` is on
    the stack."""
    from multiprocessing import forkserver

    frame: FrameType | None = sys._getframe()
    while frame is not None:
        if frame.f_code is forkserver.main.__code__:
            return True
        frame = frame.f_back
    return False


def _overwrite_the_started_block() -> None:
    """Zero the environment the process was started with, in its own memory (Linux: the span
    `/proc/self/stat` names, fields 50 and 51, env_start and env_end), once nothing points into
    it any more."""
    try:
        with open("/proc/self/stat", encoding="ascii") as stat:
            fields = stat.read().rsplit(")", 1)[1].split()
        # Fields after the command's closing parenthesis start at field 3.
        start, end = int(fields[50 - 3]), int(fields[51 - 3])
    except (OSError, IndexError, ValueError):
        return  # not Linux: `os.environ` alone is cut
    if 0 < start < end:
        ctypes.memset(start, 0, end - start)


def scrub() -> None:
    kept = {name: os.environ[name] for name in KEPT if name in os.environ}
    os.environ.clear()  # `unsetenv` for each: the C environment no longer points at the block
    os.environ.update(kept)  # `putenv`: new copies, outside the block
    _overwrite_the_started_block()


if _in_the_fork_server():
    scrub()
