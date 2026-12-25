"""Take the Prison Intelligence walkthrough's pictures again, and its chapters' clips.

The owner, 13 December 2026 (DEMO_GUIDE.md part 1): one command regenerates every picture, and a
check fails when a callout's element is not found.

    python scripts/capture_walkthrough.py \\
        --deployment-env ~/.ospreyflow/deployments/sweep/deployment.env \\
        --origin https://sweep.localhost:8090 \\
        --case <Fenwick Moor's id> --home <the dataset's case id> --dataset prison-intelligence

It reads `docs/walkthrough/shots.yaml`, groups the shots into the video's chapters, and runs the
Playwright capture (`apps/pages/test/walkthroughs/capture.spec.ts`) as the three demo personas.
The pictures go to `docs/images/walkthrough/` (or `--out`), with `clips/` and `clips/clips.json`.

**Secrets (the owner's word, option B):** of the deployment's `deployment.env`, only the three
demo personas' passwords are read, in memory, and handed to the Playwright process through its
environment. They are never printed, logged or written. The browser sessions are kept in a folder
of this process's own (mode 700), each file mode 600, never copied, and deleted when the capture
ends, whether it passed or not.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import yaml

CORE = Path(__file__).resolve().parents[1]
SHOTS = CORE / "docs" / "walkthrough" / "shots.yaml"
OUT = CORE / "docs" / "images" / "walkthrough"
CONFIG = CORE / "apps" / "pages" / "test" / "walkthroughs" / "playwright.config.ts"

#: The demo personas: the account each signs in as, and the one `deployment.env` key read for it.
PERSONAS = {
    "admin": ("osprey-demo-admin", "OSPREY_DEMO_ADMIN_PASSWORD"),
    "analyst": ("osprey-demo-analyst", "OSPREY_DEMO_ANALYST_PASSWORD"),
    "engineer": ("osprey-demo-engineer", "OSPREY_DEMO_ENGINEER_PASSWORD"),
}

#: Personas only some packs make (adviser 049, the short demo guides): given to the capture when
#: the deployment's `deployment.env` holds them, never required. Public money's load makes the
#: senior analyst.
OPTIONAL_PERSONAS = {
    "senior": ("osprey-demo-senior-analyst", "OSPREY_DEMO_SENIOR_ANALYST_PASSWORD"),
    "reportviewer": ("osprey-demo-report-viewer", "OSPREY_DEMO_REPORT_VIEWER_PASSWORD"),
}


#: The one deployment `--settings` may change: the owner's demo, `sweep` (cowork 013).
SETTINGS_HOST = "sweep.localhost"


def passwords(env_file: Path) -> dict[str, str]:
    """The three personas' passwords from `env_file`, and nothing else of it."""
    wanted = {key for _user, key in PERSONAS.values()}
    optional = {key for _user, key in OPTIONAL_PERSONAS.values()}
    found: dict[str, str] = {}
    for line in env_file.read_text().splitlines():
        name, sep, value = line.partition("=")
        if sep and name.strip() in wanted | optional:
            found[name.strip()] = value.strip().strip('"').strip("'")
    missing = sorted(wanted - set(found))
    if missing:
        names = ", ".join(missing)
        raise SystemExit(f"the deployment has no {names}: install it with its demo accounts")
    return found


def plan(shots_file: Path, ids: dict[str, str]) -> dict[str, Any]:
    """The shot list as the capture reads it: the shots in the storyline's chapters, captioned."""
    data = yaml.safe_load(shots_file.read_text())
    chapters = []
    for ch in data["chapters"]:
        parts = {str(p) for p in ch["parts"]}
        shots = [s for s in data["shots"] if s["step"].split(".")[0] in parts]
        for s in shots:
            s["caption"] = f"Chapter {ch['n']} · {s['step']} {s['title']}"
        chapters.append({"n": ch["n"], "title": ch["title"], "shots": shots})
    return {
        "viewport": data["viewport"],
        "callout_colour": data["callout_colour"],
        "ids": ids,
        "chapters": chapters,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--deployment-env", type=Path, required=True)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--case", required=True, help="Fenwick Moor throw-overs' id")
    parser.add_argument("--home", required=True, help="the id of the dataset's case")
    parser.add_argument("--dataset", default="prison-intelligence")
    parser.add_argument(
        "--empty-case", default="", help="a case with an empty graph, for Where to start (4.2)"
    )
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument(
        "--shots", type=Path, default=SHOTS, help="a shot list (default: Part 1's walkthrough)"
    )
    parser.add_argument(
        "--settings",
        action="store_true",
        help="make the demo's settings through its pages (cowork 013), not a capture; sweep only",
    )
    args = parser.parse_args(argv)
    if args.settings and urlparse(args.origin).hostname != SETTINGS_HOST:
        # The settings change a deployment: only the owner's demo deployment, never another host.
        refused = urlparse(args.origin).hostname
        print(f"--settings is for {SETTINGS_HOST} alone; refused for {refused}", file=sys.stderr)
        return 2

    secrets = passwords(args.deployment_env)
    sessions = Path(tempfile.mkdtemp(prefix="ospreyflow-capture-"))
    os.chmod(sessions, 0o700)
    try:
        plan_file = sessions / "plan.json"
        ids = {"case": args.case, "home": args.home, "ds": args.dataset, "empty": args.empty_case}
        plan_file.write_text(json.dumps(plan(args.shots, ids)))
        child = dict(os.environ)
        child.update(
            {
                "OSPREY_WALK_ORIGIN": args.origin,
                "OSPREY_CAPTURE_SHOTS": str(plan_file),
                "OSPREY_CAPTURE_OUT": str(args.out.resolve()),
            }
        )
        given = {**PERSONAS, **{p: v for p, v in OPTIONAL_PERSONAS.items() if v[1] in secrets}}
        for persona, (user, key) in given.items():
            name = persona.upper()
            child[f"OSPREY_CAPTURE_USER_{name}"] = user
            child[f"OSPREY_CAPTURE_PASSWORD_{name}"] = secrets[key]
            child[f"OSPREY_CAPTURE_STATE_{name}"] = str(sessions / f"{persona}.json")
        project = "settings" if args.settings else "capture"
        command = ["npx", "playwright", "test", "--config", str(CONFIG), "--project", project]
        return subprocess.run(command, cwd=CORE, env=child, check=False).returncode
    finally:
        # The sessions and the plan go whatever happened; the passwords lived only in this process
        # and its child.
        shutil.rmtree(sessions, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
