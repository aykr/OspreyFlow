"""The install's people on the deployment's own Keycloak (D-222, hand-off 063; ADR-159 Amendment 2).

`sign_in.initial_people`, keyed by username here, replaces the single first administrator: each
account is made with Keycloak's own admin tool inside its container, as `harness.first_admin` makes
that one, with its roles, unit and display name, no password of its own, a one-time code and the
update-password step at the first sign-in.

**What each holds.** An administrator (the `osprey-admin` role) holds what the first administrator
holds beside their roles: the scheme's highest clearance, every handling code, and the single grant
of Manage the organisation (only its holder gives it, so without it nobody could ever be given it).
Anyone else holds the scheme's lowest clearance and no handling code, as D-216's people do (least
privilege; an administrator raises either in Admin › People). A single-marking deployment's people
are all at its one marking (`--clearance`, D-219 question 2 (a)).

**The codes.** Shown once, here, on the operator's terminal, one line per person, also when the
install is not interactive; never written to a file or a log, never on a command line (each account
goes to the admin tool in its environment, `OSPREY_KEYCLOAK_ACCOUNT`, as the first administrator's
does). The people come in this step's environment (`OSPREY_INITIAL_PEOPLE`), never its arguments.

**Once.** The list is applied once ever: the Conduit's store keeps that it was
(`scripts.keycloak_people_given`, the table D-216's people use, keyed `keycloak`), so a second
install, a re-install or a start makes and changes nobody. An account already in the realm (a
person invited before) is left as it is and gets no code. The audit says how many people were added
(`people_added_at_install`), never who; no username is logged.

    python -m harness.keycloak_people --deployment deploy/generated/small [--clearance OFFICIAL]
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

from harness.first_admin import FIRST_ADMIN_ROLES, one_time_code
from harness.realm import ADMIN_ROLE
from ontology.handling import HandlingScheme, load_uk_le_scheme

#: The people, as `osprey.yaml`'s `sign_in.initial_people` holds them (JSON), in this step's
#: environment.
PEOPLE_VARIABLE = "OSPREY_INITIAL_PEOPLE"
#: One account, as `kcadm.sh create users -f -` takes it, in the admin tool's environment.
ACCOUNT_VARIABLE = "OSPREY_KEYCLOAK_ACCOUNT"
#: The first administrator's single grant (`harness.first_admin`), which every administrator here
#: holds.
ORGANISATION_GRANT = FIRST_ADMIN_ROLES[-1]

#: As `harness.first_admin.KCADM_CREATE`, the account from `OSPREY_KEYCLOAK_ACCOUNT`.
KCADM_CREATE = (
    'KC_CLI_PASSWORD="$KC_BOOTSTRAP_ADMIN_PASSWORD" '
    "/opt/keycloak/bin/kcadm.sh config credentials --server http://localhost:8080 "
    '--realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" '
    "--config /tmp/kcadm.config >/dev/null "
    f'&& printf %s "${ACCOUNT_VARIABLE}" | /opt/keycloak/bin/kcadm.sh create users '
    '-r "$OSPREY_REALM" -f - --config /tmp/kcadm.config'
)


class PeopleRefused(RuntimeError):
    """The step stopped; the message says why, naming nobody."""


def account(
    person: Mapping[str, Any], *, code: str, scheme: HandlingScheme, clearance: str | None
) -> dict[str, Any]:
    """One person's Keycloak account, as `harness.first_admin.first_administrator` makes one."""
    roles = list(person["roles"])
    administrator = ADMIN_ROLE in roles
    if administrator and ORGANISATION_GRANT not in roles:
        roles.append(ORGANISATION_GRANT)
    held = scheme.classification[-1] if administrator else scheme.classification[0]
    user: dict[str, Any] = {
        "username": person["user_id"],
        "enabled": True,
        "emailVerified": False,
        "attributes": {
            "clearance": [clearance or held],
            "org_unit": [person["unit"]],
            "receivable_handling_codes": list(scheme.handling_codes) if administrator else [],
            "roles": roles,
        },
        "requiredActions": ["UPDATE_PASSWORD"],
        "credentials": [{"type": "password", "value": code, "temporary": True}],
    }
    name = (person.get("display_name") or "").strip()
    if name:
        first, _, last = name.rpartition(" ")
        user["firstName"], user["lastName"] = (first, last) if first else (name, "")
    return user


def _compose(deployment: Path) -> list[str]:
    return ["docker", "compose", "--env-file", str(deployment / "deployment.env"),
            "-f", str(deployment / "compose.yaml")]  # fmt: skip


def _given(deployment: Path, *record: str) -> subprocess.CompletedProcess[str]:
    """`scripts.keycloak_people_given` in a one-shot of the Conduit's image: `--check` (0: given,
    3: not) or `--record <how many>`."""
    argv = [*_compose(deployment), "run", "--rm", "--no-deps", "--entrypoint", "python", "api",
            "-m", "scripts.keycloak_people_given", *record]  # fmt: skip
    return subprocess.run(argv, capture_output=True, text=True, check=False)  # noqa: S603


def add_people(
    deployment: Path,
    people: Sequence[Mapping[str, Any]],
    *,
    clearance: str | None = None,
    keycloak: str = "keycloak",
    realm: str = "osprey",
) -> list[tuple[str, str]] | None:
    """Makes each account not already in the realm; returns each made person's username and code,
    in the list's order. None when the list was given before (nothing is made or changed)."""
    checked = _given(deployment, "--check")
    if checked.returncode == 0:
        return None
    if checked.returncode != 3:
        raise PeopleRefused(
            "whether the install's people were added before could not be read, so nobody was "
            "added; run the install again once the deployment is running"
        )
    scheme = load_uk_le_scheme()
    made: list[tuple[str, str]] = []
    argv = [*_compose(deployment), "exec", "-T", "-e", ACCOUNT_VARIABLE, "-e", "OSPREY_REALM",
            keycloak, "sh", "-c", KCADM_CREATE]  # fmt: skip
    for person in people:
        code = one_time_code()
        user = account(person, code=code, scheme=scheme, clearance=clearance)
        env = {**os.environ, ACCOUNT_VARIABLE: json.dumps(user), "OSPREY_REALM": realm}
        done = subprocess.run(argv, env=env, capture_output=True, text=True, check=False)  # noqa: S603
        if done.returncode == 0:
            made.append((str(person["user_id"]), code))
            continue
        said = (done.stderr or done.stdout).strip()
        if "Conflict" in said or "exists" in said:
            continue  # already in the realm: left as it is, with no code
        raise PeopleRefused(
            f"an account could not be made ({len(made)} of {len(people)} were made before it); "
            "the rest were not tried"
        )
    recorded = _given(deployment, "--record", str(len(made)))
    if recorded.returncode != 0:
        raise PeopleRefused(
            "the accounts were made, but that the list was given could not be recorded; do not "
            "run the install's people step again until it is"
        )
    return made


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="harness.keycloak_people", description=__doc__)
    parser.add_argument("--deployment", type=Path, required=True, help="the deployment folder")
    parser.add_argument(
        "--clearance",
        help="a single-marking deployment's one marking (markings.mode off), every person's",
    )
    # INS-2 part 3: the install's own channel for the codes (see `harness.first_admin --code-fd`).
    parser.add_argument(
        "--codes-fd", type=int,
        help="write each made person's username and code, tab-separated, a line each, to this open "
        "descriptor and close it; the codes are then not printed",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        people = json.loads(os.environ.get(PEOPLE_VARIABLE) or "[]")
    except json.JSONDecodeError:
        print(f"{PEOPLE_VARIABLE} is not a list of people; nobody was added", file=sys.stderr)
        return 1
    if not isinstance(people, list) or not people:
        print("No people were given to add.", file=sys.stderr)
        return 1
    try:
        made = add_people(args.deployment, people, clearance=args.clearance)
    except PeopleRefused as refused:
        print(f"The install's people: {refused}", file=sys.stderr)
        return 1
    if made is None:
        if args.codes_fd is not None:
            os.close(args.codes_fd)
        print("The install's people were added already, so nobody was added or changed.")
        return 0
    if args.codes_fd is not None:
        with os.fdopen(args.codes_fd, "w", encoding="utf-8") as channel:
            channel.writelines(f"{username}\t{code}\n" for username, code in made)
        print(
            f"{len(made)} of the install's people were added. "
            "Each one-time code is shown once, at the end."
        )
        left = len(people) - len(made)
        if left:
            print(f"{left} of the people already had an account, which was left as it was.")
        return 0
    print(
        "Each person's one-time code, shown once and kept nowhere. They choose their own password "
        "at their first sign-in:"
    )
    for username, code in made:
        print(f"{username}: {code}")
    left = len(people) - len(made)
    if left:
        print(f"{left} of the people already had an account, which was left as it was.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
