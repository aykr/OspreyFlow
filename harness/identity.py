"""A realm's people, carried from one deployment to another **with their
ids** (`06_DECISIONS.md` ADR-114 Amendment 3). Every case grant, every `created_by` and every audit
row names a person by the identity provider's subject id, so a restore that re-created people under
new ids would lock them out of their own cases.

What a real Keycloak 26.0 does, measured on 12 October 2026 before this was written:

- A user's or client's id is unique across the whole server. A partial import naming an id or a
  username that already exists is refused 409, "Duplicate resource error".
- An imported user keeps its given id, attributes and role mappings.
- An imported client keeps its secret but gets a new internal id — which nothing outside Keycloak
  names, so it does not matter.

So the export takes every person (with any link to the organisation's identity provider, ADR-114
Amendment 33); the import first removes what a fresh install made under the same names (the
install's own demo accounts, which hold nothing yet) and then imports. **Dashboard accounts were
removed in 0.7.7** (item 8.3): the export carries no client and no secret, and an identity item from
before 0.7.7, which carries each `osprey-dashboard-*` client with its secret and its service
account, brings none of them back; the import removes any the realm holds and counts what it left
behind. Passwords never travel: Keycloak does not give them out, and the install's own
registration sets the demo accounts' again. The install's own clients (the Glass, the token
exchange) are never carried: the new deployment's are the ones its secrets match.

The export holds people's attributes, so whoever writes it to disk writes it readable by its
owner only.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from harness.keycloak_admin import _call

#: The clients the Admin area registers for business dashboards (ADR-111 Amendment 3, ADR-112).
DASHBOARD_PREFIX = "osprey-dashboard-"
#: What Keycloak answers a client's `DELETE` with when it is gone (`IdentityAdmin`'s own three).
_CLIENT_GONE = (200, 204, 404)
FORMAT = 1
#: Fields Keycloak reports but will not take back, or that describe the old server only.
_NOT_IMPORTED = ("access", "createdTimestamp", "notBefore", "disableableCredentialTypes", "totp")

Call = Callable[..., tuple[int, Any]]


class IdentityFailed(RuntimeError):
    """Keycloak refused or could not be read; the message says which call, never a secret."""


def _get(call: Call, url: str, token: str, what: str) -> Any:
    status, body = call(url, token=token)
    if status != 200:
        raise IdentityFailed(f"reading {what} was refused by Keycloak ({status})")
    return body


def _person(call: Call, admin: str, token: str, record: dict[str, Any]) -> dict[str, Any]:
    person = {k: v for k, v in record.items() if k not in _NOT_IMPORTED}
    mappings = _get(call, f"{admin}/users/{record['id']}/role-mappings", token, "role mappings")
    person["realmRoles"] = sorted(r["name"] for r in mappings.get("realmMappings") or [])
    client_roles = {
        client: sorted(r["name"] for r in mapped.get("mappings") or [])
        for client, mapped in (mappings.get("clientMappings") or {}).items()
    }
    if client_roles:
        person["clientRoles"] = client_roles
    groups = _get(call, f"{admin}/users/{record['id']}/groups", token, "groups")
    if groups:
        person["groups"] = [g["path"] for g in groups]
    # ADR-114 Amendment 33 (drop 2): a person who arrived through the organisation's identity
    # provider keeps the link to it. Without it, measured on Keycloak 26.0, their next sign-in
    # stops at "an account with this email already exists".
    linked = _get(
        call, f"{admin}/users/{record['id']}/federated-identity", token, "a person's links"
    )
    if linked:
        person["federatedIdentities"] = [
            {k: link[k] for k in ("identityProvider", "userId", "userName") if k in link}
            for link in linked
        ]
    return person


def export_identity(*, issuer: str, realm: str, token: str, call: Call = _call) -> dict[str, Any]:
    """Every person in `realm`, with ids and roles. No client and no secret: dashboard accounts were
    removed in 0.7.7 (item 8.3), so `dashboards` is always empty, kept so the format stays one."""
    admin = f"{issuer}/admin/realms/{realm}"
    users = _get(call, f"{admin}/users?briefRepresentation=false&max=100000", token, "the people")
    people = [_person(call, admin, token, u) for u in users if not u.get("serviceAccountClientId")]
    return {"format": FORMAT, "realm": realm, "people": people, "dashboards": []}


def import_identity(
    *, issuer: str, realm: str, token: str, identity: dict[str, Any], call: Call = _call
) -> dict[str, int]:
    """Bring `identity` into `realm`, replacing what a fresh install made under the same names."""
    if identity.get("format") != FORMAT:
        raise IdentityFailed(
            f"this identity file is format {identity.get('format')!r}, not {FORMAT}"
        )
    if identity.get("realm") != realm:
        raise IdentityFailed(
            f"this identity is the realm {identity.get('realm')!r}'s, not {realm!r}'s"
        )
    admin = f"{issuer}/admin/realms/{realm}"
    # Item 8.3, step 5: a backup taken before 0.7.7 carries dashboard clients, their secrets and
    # their service accounts. None comes back, and any the realm holds goes, as at the Conduit's
    # start (`IdentityAdmin.remove_dashboard_clients`), so a restored dashboard never asks for a
    # token again. Only Keycloak's own "done" counts as removed (200, 204, or 404: already gone),
    # as at the start; a refused delete is not counted and stops nothing: the Conduit's next start
    # removes it again, and says so if it cannot.
    left_behind = len(identity.get("dashboards") or [])
    people = [p for p in identity["people"] if not p.get("serviceAccountClientId")]
    removed = 0
    for client in _get(call, f"{admin}/clients?max=100000", token, "the clients"):
        if str(client.get("clientId", "")).startswith(DASHBOARD_PREFIX):
            status, _body = call(f"{admin}/clients/{client['id']}", token=token, method="DELETE")
            if status in _CLIENT_GONE:
                removed += 1
    replaced = 0
    for person in people:
        existing = _get(
            call, f"{admin}/users?username={person['username']}&exact=true", token, "a person"
        )
        for other in existing:
            if other["id"] != person["id"]:
                call(f"{admin}/users/{other['id']}", token=token, method="DELETE")
                replaced += 1
    status, body = call(
        f"{admin}/partialImport",
        token=token,
        data={
            "ifResourceExists": "FAIL",
            "users": people,
        },
    )
    if status != 200:
        said = body.get("errorMessage") if isinstance(body, dict) else ""
        raise IdentityFailed(f"Keycloak refused the import ({status}): {said or 'no reason given'}")
    return {
        "people": len(people),
        "replaced": replaced,
        "dashboards_not_restored": left_behind,
        "dashboard_clients_removed": removed,
    }
