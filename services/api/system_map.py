"""Admin › System map's data (0.7.6 item WM-1; the owner's ruling D-185): the map of the code a
release shipped.

The release step (`tools/wiremap/ship.py`, run once as a release is cut, as the
guides' PDFs are made) reads the release's own code and writes one file into
`services/api/system_map/`, which the Conduit's image carries with the rest of `services/`:
`wiremap_<release>.json` (and, beside it, the diff against the release before). This module reads
that file, and nothing else: no store, no setting, no deployment file. The file is a map of the
code (routes, pages, ports, stores and adapters by name, and where in the code each call is); the
release step refuses to write one holding a web address, a network address or any value of its
environment, and its words test refuses a client's or a competitor's name.

A build with no file (a developer's checkout, or a release cut before D-185) has no map, and says
so: `shipped` is false, and the page says "There is no map in this build" in words. The two routes
behind `administer_system` are the only way to the file; the page service never serves it.
"""

from __future__ import annotations

import functools
import json
import re
from pathlib import Path
from typing import Any, Literal

from schemas.admin import (
    SystemMapLink,
    SystemMapLinks,
    SystemMapStory,
    SystemMapSummary,
    SystemMapTable,
)

#: Where the release step writes the map; `services/` is copied whole into the Conduit's image.
SHIPPED = Path(__file__).resolve().parent / "system_map"
_MAP_FILE = re.compile(r"^wiremap_(v\d+\.\d+\.\d+)\.json$")
#: The file's own format; a file of another is no map this Conduit can read, and is said as none.
FORMAT = 1
#: The links table's page.
PAGE = 100


def _version_key(release: str) -> tuple[int, ...]:
    return tuple(int(x) for x in release[1:].split("."))


def shipped_file(folder: Path | None = None) -> Path | None:
    """The newest release's map in `folder`, or None when none shipped. The release step leaves
    one; a second is read as the newer, never the two merged."""
    folder = SHIPPED if folder is None else folder
    if not folder.is_dir():
        return None
    found = [(m.group(1), p) for p in folder.iterdir() if (m := _MAP_FILE.match(p.name))]
    if not found:
        return None
    return max(found, key=lambda x: _version_key(x[0]))[1]


@functools.lru_cache(maxsize=2)
def _read(path: str, stamp: int) -> dict[str, Any] | None:
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        return None
    return data


def read_map(folder: Path | None = None) -> dict[str, Any] | None:
    """The shipped map, parsed once and kept while the file is unchanged; None when none shipped
    or it cannot be read."""
    path = shipped_file(folder)
    if path is None:
        return None
    try:
        stamp = path.stat().st_mtime_ns
    except OSError:
        return None
    return _read(str(path), stamp)


def _pairs(view: dict[str, Any]) -> SystemMapTable:
    names = [n["name"] for n in view.get("nodes", [])]
    rows = sorted(
        ([names[x["source"]], names[x["target"]], int(x["value"])] for x in view.get("links", [])),
        key=lambda r: (-int(r[2]), str(r[0]), str(r[1])),
    )
    return SystemMapTable(columns=["From", "To", "Calls"], rows=[list(r) for r in rows])


def story_table(panel: dict[str, Any]) -> SystemMapTable:
    """A story's default view as a table: the words and counts its drawing shows."""
    views = panel.get("views", {})
    name = panel.get("default", "")
    view = views.get(name)
    if name in ("tier", "sankey") and isinstance(view, dict):
        return _pairs(view)
    if name == "matrix" and isinstance(view, dict):
        return SystemMapTable(
            columns=["", *view["cols"]],
            rows=[[r, *cells] for r, cells in zip(view["rows"], view["cells"], strict=True)],
        )
    if name == "checkpoint" and isinstance(view, dict):
        return SystemMapTable(
            columns=["Store", "Where access is checked", "Calls"],
            rows=[[s["name"], s["where"], int(s["value"])] for s in view["stores"]],
        )
    if name == "bars" and isinstance(view, list):
        return SystemMapTable(
            columns=["Where", "Calls added", "Calls removed"],
            rows=[[b["area"], int(b["added"]), int(b["removed"])] for b in view],
        )
    return SystemMapTable(columns=[], rows=[])


def summary(build_version: str | None, folder: Path | None = None) -> SystemMapSummary:
    data = read_map(folder)
    if data is None:
        return SystemMapSummary(shipped=False, build_version=build_version)
    counts = data.get("counts", {})
    return SystemMapSummary(
        shipped=True,
        release=data.get("release"),
        commit=data.get("commit"),
        generated=data.get("generated"),
        build_version=build_version,
        previous=data.get("previous"),
        routes=int(counts.get("routes", 0)),
        pages=int(counts.get("pages", 0)),
        links=int(counts.get("links", 0)),
        stories=[
            SystemMapStory(id=p["id"], title=p["title"], message=p["message"], table=story_table(p))
            for p in data.get("stories", [])
        ],
    )


def links(
    level: int, profile: Literal["lite", "cluster"], offset: int, folder: Path | None = None
) -> SystemMapLinks:
    """One page of the links at `level` for `profile`, the most calls first; `total` is all of
    them at that level."""
    data = read_map(folder)
    if data is None:
        return SystemMapLinks(shipped=False, level=level, profile=profile, offset=offset, total=0)
    shown = data["levels"][profile][level]
    boxes = shown["boxes"]
    rows = shown["links"]
    return SystemMapLinks(
        shipped=True,
        level=level,
        profile=profile,
        offset=offset,
        total=len(rows),
        links=[
            SystemMapLink(
                source=boxes[s][1],
                source_kind=boxes[s][2],
                target=boxes[t][1],
                target_kind=boxes[t][2],
                kind=kind,
                count=count,
            )
            for s, t, kind, count in rows[offset : offset + PAGE]
        ],
    )
