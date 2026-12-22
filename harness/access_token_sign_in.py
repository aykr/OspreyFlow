"""ADR-159: access-token sign-in rendered into the deployment.

`osprey.yaml`'s `sign_in.access_token` becomes two sets of variables, one place each:

- **the Conduit's** (and every service that reads `deployment.env`, so the worker's resolver
  agrees): the issuer, the provider's key set, the audience when one is set, the pinned
  algorithms, the claim mapping (`principal_auth.ClaimMapping`, validated here, so a malformed
  setting refuses the render in words rather than the Conduit's start) and the first
  administrators by user ID with their access. They sit in each service's own `environment`, which
  Compose puts above `deployment.env`, so the realm's key set and issuer written there are not the
  ones read;
- **the page service's**: the provider in place of the realm, this deployment's client, and the
  client secret by reference to `OSPREY_ACCESS_TOKEN_CLIENT_SECRET` in `deployment.env`.

The client secret is the installer's (`OSPREY_ACCESS_TOKEN_CLIENT_SECRET` in their terminal, as
every secret given at install is), written only into `deployment.env`, never into `osprey.yaml`, a
rendered file or a log. Nothing here names any organisation: every value is the deployment's.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any

from schemas.deployment import AccessTokenSignInConfig, OspreyConfig

#: The installer's variable, and `deployment.env`'s name, for the provider's client secret.
CLIENT_SECRET_VARIABLE = "OSPREY_ACCESS_TOKEN_CLIENT_SECRET"
#: The page service's reference to it (the env file's name, never a value).
SECRET_REFERENCE = f"${{{CLIENT_SECRET_VARIABLE}:?set in the deployment env file}}"


def settings(config: OspreyConfig) -> AccessTokenSignInConfig | None:
    return None if config.sign_in is None else config.sign_in.access_token


def claim_mapping(config: OspreyConfig) -> dict[str, Any]:
    """The Conduit's `OSPREY_CLAIM_MAPPING`, checked by `principal_auth` as the Conduit will."""
    from principal_auth import ClaimMapping

    held = settings(config)
    assert held is not None
    data = {
        "access_token": {
            "client_claim": held.client_claim,
            "client_id": held.client_id,
            "user_id_claim": held.user_id_claim,
            "display_name_claim": held.display_name_claim,
            "roles_claim": held.roles_claim,
            "required_role": held.required_role,
            "role_prefix": held.role_prefix,
        }
    }
    try:
        ClaimMapping.model_validate(data)
    except ValueError as error:
        raise ValueError(f"sign_in.access_token: {error}") from None
    return data


def api_environment(config: OspreyConfig) -> dict[str, str]:
    """What every service reading `deployment.env` is given above it; empty with no such sign-in."""
    from principal_auth import access_token_person_id

    held = settings(config)
    if held is None:
        return {}
    try:
        for user in held.first_administrators:
            access_token_person_id(user)
    except ValueError:
        raise ValueError("sign_in.access_token.first_administrators: an entry is not a user ID")
    access = held.first_administrator_access
    compact = {"separators": (",", ":"), "sort_keys": True}
    return {
        **initial_people_environment(config),
        "OIDC_ISSUER": held.issuer,
        "OIDC_JWKS_URL": held.jwks_uri,
        # Empty is none (`ApiConfig`: `or None`): the audience is checked only when set.
        "OIDC_AUDIENCE": held.audience or "",
        "OIDC_ALGORITHMS": ",".join(held.algorithms),
        "OSPREY_CLAIM_MAPPING": json.dumps(claim_mapping(config), **compact),  # type: ignore[arg-type]
        # By user ID here; the Conduit keys each as the type's person (`at:<user ID>`).
        "OSPREY_FIRST_ADMINISTRATORS": ",".join(held.first_administrators),
        "OSPREY_FIRST_ADMINISTRATOR_ACCESS": ""
        if access is None
        else json.dumps(
            {
                "clearance": access.clearance,
                "org_unit": access.org_unit,
                "handling_codes": list(access.handling_codes),
            },
            **compact,  # type: ignore[arg-type]
        ),  # fmt: skip
    }


#: D-216: the people the install adds once, for the Conduit
#: (`entra_people.initial_people_from_env`).
INITIAL_PEOPLE_VARIABLE = "OSPREY_INITIAL_PEOPLE"


def initial_people_environment(config: OspreyConfig) -> dict[str, str]:
    """`sign_in.initial_people` as the Conduit reads it, in the order given; empty with none. The
    user
    IDs go only where the answers file put them (`deployment.env`, the operator's own file)."""
    people = [] if config.sign_in is None else config.sign_in.initial_people
    if not people:
        return {}
    return {
        INITIAL_PEOPLE_VARIABLE: json.dumps(
            [p.model_dump(mode="json") for p in people], separators=(",", ":")
        )
    }


def pages_environment(config: OspreyConfig) -> dict[str, str]:
    """The page service's sign-in variables for this type, over the realm's; empty without it."""
    held = settings(config)
    if held is None:
        return {}
    environment = {
        "OSPREY_PAGES_SIGN_IN": "access_token",
        "OSPREY_PAGES_OIDC_ISSUER": held.issuer,
        "OSPREY_PAGES_CLIENT_ID": held.client_id,
        "OSPREY_PAGES_CLIENT_SECRET": SECRET_REFERENCE,
        "OSPREY_PAGES_OIDC_SCOPE": held.scope,
        "OSPREY_PAGES_OIDC_JWKS_URI": held.jwks_uri,
        "OSPREY_PAGES_OIDC_CLIENT_CLAIM": held.client_claim,
        "OSPREY_PAGES_OIDC_USER_ID_CLAIM": held.user_id_claim,
        "OSPREY_PAGES_OIDC_ROLES_CLAIM": held.roles_claim,
        "OSPREY_PAGES_OIDC_REQUIRED_ROLE": held.required_role,
        "OSPREY_PAGES_OIDC_ALGORITHMS": ",".join(held.algorithms),
    }
    optional = {
        "OSPREY_PAGES_OIDC_AUTHORIZATION_ENDPOINT": held.authorization_endpoint,
        "OSPREY_PAGES_OIDC_TOKEN_ENDPOINT": held.token_endpoint,
        "OSPREY_PAGES_OIDC_END_SESSION_ENDPOINT": held.end_session_endpoint,
        "OSPREY_PAGES_OIDC_DISPLAY_NAME_CLAIM": held.display_name_claim,
        "OSPREY_PAGES_OIDC_ROLE_PREFIX": held.role_prefix or None,
        "OSPREY_PAGES_OIDC_AUDIENCE": held.audience,
    }
    environment.update({k: v for k, v in optional.items() if v})
    return environment


def apply_to_services(config: OspreyConfig, services: dict[str, Any]) -> None:
    """Every service that reads `deployment.env` is given the Conduit's variables above it."""
    environment = api_environment(config)
    if not environment:
        return
    for service in services.values():
        if "env_file" in service:
            service["environment"] = {**dict(service.get("environment") or {}), **environment}


def secret_line(config: OspreyConfig, environ: Mapping[str, str]) -> str:
    """`deployment.env`'s line for the client secret, from the installer's terminal. A deployment
    naming this sign-in, installed without it, stops here, before anything starts. Never printed."""
    if settings(config) is None:
        return ""
    secret = environ.get(CLIENT_SECRET_VARIABLE, "")
    if not secret or any(c.isspace() for c in secret):
        raise ValueError(
            f"sign_in.access_token names a sign-in provider, and {CLIENT_SECRET_VARIABLE} is not "
            "set (or holds spaces). Set it in this terminal to the client secret the provider "
            "issued for this deployment (it is kept only in the deployment's own secrets file) "
            "and run the install again. Nothing was installed."
        )
    return f"{CLIENT_SECRET_VARIABLE}={secret}\n"


def with_installer_secret(text: str, config: OspreyConfig, environ: Mapping[str, str]) -> str:
    """After `keep_existing_secrets`: the installer's secret, not one kept from before, since the
    provider holds what the installer gave (a rotated secret takes at the next install)."""
    line = secret_line(config, environ)
    if not line:
        return text
    kept = [ln for ln in text.splitlines() if not ln.startswith(f"{CLIENT_SECRET_VARIABLE}=")]
    return "\n".join(kept) + "\n" + line
