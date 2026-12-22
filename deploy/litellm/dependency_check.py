"""The gateway's installed set, checked at build (005 B5-3): `uv pip check`, with the publisher's
own overrides allowed.

The install takes the hash lock with `--no-deps`, so nothing resolves the dependencies there; this
step fails the build for a dependency missing from the lock, or one at a version another package
refuses. The one exception is what the publisher's own resolution overrides on purpose
(`publisher-resolution.txt`: langfuse caps `packaging` below the 24.0 a2a-sdk needs, and the
publisher holds cryptography to its 50 series): a package that requires a *different version* of
one of those named packages, which is installed, is said and allowed. A missing package is never
allowed, overridden or not, and anything `uv pip check` says that this does not recognise fails the
build.

Usage (in the builder stage): python dependency_check.py <the venv's python> <publisher-resolution>
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

#: "The package `langfuse` requires `packaging>=23.2,<25.0`, but `26.2` is installed"
_INCOMPATIBLE = re.compile(
    r"^The package `([^`]+)` requires `([A-Za-z0-9_.\-]+)[^`]*`, but `([^`]+)` is installed$"
)
_SUMMARY = ("Checked ", "Found ", "Using ", "All installed packages are compatible")


def overridden(resolution: str) -> set[str]:
    """The package names the publisher's overrides name, lower case."""
    names = set()
    for line in resolution.splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            names.add(re.split(r"[<>=!~; \[]", line, maxsplit=1)[0].lower())
    return names


def problems(output: str, allowed: set[str]) -> tuple[list[str], list[str]]:
    """(the lines that fail the build, the lines allowed as the publisher's overrides)."""
    failing, said = [], []
    for raw in output.splitlines():
        line = raw.strip()
        if not line or line.startswith(_SUMMARY):
            continue
        match = _INCOMPATIBLE.match(line)
        if match and match.group(2).lower() in allowed:
            said.append(line)
        else:
            failing.append(line)
    return failing, said


def main(argv: list[str]) -> int:
    python, resolution = argv[1], Path(argv[2])
    done = subprocess.run(  # noqa: S603 - a fixed argv, never a shell string
        ["uv", "pip", "check", "--python", python], capture_output=True, text=True, check=False
    )
    allowed = overridden(resolution.read_text(encoding="utf-8"))
    failing, said = problems(done.stdout + done.stderr, allowed)
    for line in said:
        print(f"allowed, the publisher's own override: {line}")
    for line in failing:
        print(f"refused: {line}", file=sys.stderr)
    if failing or (done.returncode != 0 and not said):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
