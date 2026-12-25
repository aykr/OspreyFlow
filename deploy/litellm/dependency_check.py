"""The gateway's installed set, checked at build (005 B5-3): `uv pip check`, with the publisher's
own overrides allowed.

The install takes the hash lock with `--no-deps`, so nothing resolves the dependencies there; this
step fails the build for a dependency missing from the lock, or one at a version another package
refuses. The one exception is what the publisher's own resolution overrides on purpose
(`publisher-resolution.txt`: langfuse caps `packaging` below the 24.0 a2a-sdk needs, and the
publisher holds cryptography to its 50 series): a package that requires a *different version* of
one of those named packages, which is installed, is said and allowed. A missing package is never
allowed, overridden or not, but for one named stand-in (below), and anything `uv pip check` says
that
this does not recognise fails the build.

**The one stand-in (0.7.7 item 0.15, the owner's word of 22 December 2026).** orjson has published
faults its author has not fixed, so it is never installed (`overrides.txt`). LiteLLM still requires
it;
meteorjson-orjson's start-up file answers its `import orjson` with meteorjson, Trail of Bits'
patched
copy. So "requires `orjson…`, but it's not installed" is allowed, and only while the build's own
venv
shows the stand-in at work (`PROBE`): `import orjson` gives meteorjson's module, meteorjson-orjson
is
installed, and no `orjson` distribution is. Nothing else missing is ever allowed.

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
#: "The package `litellm` requires `orjson>=3.11.6,<4.0`, but it's not installed"
_MISSING = re.compile(
    r"^The package `([^`]+)` requires `([A-Za-z0-9_.\-]+)[^`]*`, but it's not installed$"
)
_SUMMARY = ("Checked ", "Found ", "Using ", "All installed packages are compatible")

#: The one distribution allowed missing, and the module its import must give instead (item 0.15).
STAND_INS: dict[str, str] = {"orjson": "meteorjson"}

#: Run by the venv's own Python: prints each name of `STAND_INS` whose stand-in is at work there.
PROBE = """
import importlib, importlib.metadata as md
for name, module, shim in [("orjson", "meteorjson", "meteorjson-orjson")]:
    try:
        md.distribution(name)
        continue  # a real distribution of that name: no stand-in
    except md.PackageNotFoundError:
        pass
    try:
        md.distribution(shim)
        given = importlib.import_module(name)
    except Exception:
        continue
    if given.__name__ == module:
        print(name)
"""


def stand_ins_shown(probe_output: str) -> set[str]:
    """The names of `STAND_INS` the probe says are at work; nothing else, whatever it printed."""
    return {line.strip() for line in probe_output.splitlines() if line.strip() in STAND_INS}


def stood_in(python: str) -> set[str]:
    """`PROBE`, run by the venv's own Python."""
    done = subprocess.run(  # noqa: S603 - a fixed argv, never a shell string
        [python, "-c", PROBE], capture_output=True, text=True, check=False
    )
    return stand_ins_shown(done.stdout) if done.returncode == 0 else set()


def overridden(resolution: str) -> set[str]:
    """The package names the publisher's overrides name, lower case."""
    names = set()
    for line in resolution.splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            names.add(re.split(r"[<>=!~; \[]", line, maxsplit=1)[0].lower())
    return names


def problems(
    output: str, allowed: set[str], stood_in: set[str] | frozenset[str] = frozenset()
) -> tuple[list[str], list[str]]:
    """(the lines that fail the build, the lines allowed: the publisher's overrides, and a missing
    package of `STAND_INS` whose stand-in the venv shows at work, `stood_in`)."""
    failing, said = [], []
    for raw in output.splitlines():
        line = raw.strip()
        if not line or line.startswith(_SUMMARY):
            continue
        match = _INCOMPATIBLE.match(line)
        missing = _MISSING.match(line)
        if match and match.group(2).lower() in allowed:
            said.append(line)
        elif (missing and missing.group(2).lower() in STAND_INS
              and missing.group(2).lower() in stood_in):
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
    failing, said = problems(done.stdout + done.stderr, allowed, stood_in(python))
    for line in said:
        print(f"allowed, the publisher's own override or the named stand-in (STAND_INS): {line}")
    for line in failing:
        print(f"refused: {line}", file=sys.stderr)
    if failing or (done.returncode != 0 and not said):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
