"""Add the launcher's sign-in to a Keycloak that is already running.

`06_DECISIONS.md` ADR-051. A realm import runs only when Keycloak first starts against an empty
database, so a deployment applied before the launcher had a sign-in holds a realm with no
`osprey-demo-admin` subject, and re-rendering `realm.json` changes nothing there. This registers
it through the admin API, from the **same
rendered realm** a fresh `apply --demo-analyst` builds (`harness.realm.render_realm`), so a running
deployment cannot drift from a new one.

Safe to run again. An existing client or subject is left alone; the demo admin's password is kept
if `deployment.env` already names one (Keycloak's database is not persisted, so after a restart the
subject is gone while the file still names a password, and running this makes the file true again).
The password is written to `deployment.env` only after Keycloak has accepted it, and is never
printed.

    python -m harness.register_sign_in            # from the repository root, PYTHONPATH=.:packages
"""

from __future__ import annotations

import argparse
import json
import subprocess
from collections.abc import Callable, Mapping
from pathlib import Path

from harness import keycloak_admin
from harness.keycloak_admin import RealmConfigurationFailed
from harness.realm import (
    DEMO_ADMIN_SUBJECT,
    DEMO_ANALYST_SUBJECT,
    DEMO_ENGINEER_SUBJECT,
    DEMO_REPORT_VIEWER_SUBJECT,
    DEMO_SENIOR_ANALYST_SUBJECT,
    GLASS_CLIENT_ID,
    LOGIN_THEME_NAME,
    PAGES_CLIENT_ID,
    PAGES_CLIENT_SECRET_KEY,
    PUBLIC_MONEY_UNIT_HOLDERS,
    REALM_DISPLAY_NAME,
    RETIRED_CLIENT_IDS,
    WITHDRAWN_DEMO_ROLES,
    generate_client_secret,
    glass_client,
    organisation_provider,
    organisation_provider_mappers,
    organisation_redirect_uris,
    organisation_sign_in_flows,
    pages_client,
    realm_display_name,
    render_realm,
    session_lifetime_rules,
    sign_in_rules,
)
from harness.render import DEFAULT_CONFIG_PATH, DEFAULT_OUT_ROOT, load_config, write_private
from harness.site import (
    answer_localhost_with_loopback,
    answer_the_deployment_here,
    deployment_origins,
    trust_the_local_ca_in,
)
from schemas.deployment import PUBLIC_MONEY_UNIT, OspreyConfig, Profile, generated_folder

ADMIN_PASSWORD_KEY = "OSPREY_KEYCLOAK_ADMIN_PASSWORD"
DEMO_ANALYST_PASSWORD_KEY = "OSPREY_DEMO_ANALYST_PASSWORD"
#: The Conduit's confidential-client secret, written by `apply` (ADR-114 Amendment 32).
CONDUIT_SECRET_KEY = "OSPREY_OIDC_CLIENT_SECRET"
#: The organisation's client secret for its identity provider (ADR-114 Amendment 33 decision 4),
#: from the installer's environment, kept in `deployment.env` by `apply`.
ORGANISATION_SECRET_KEY = "OSPREY_ORG_SIGN_IN_SECRET"
DEMO_ADMIN_PASSWORD_KEY = "OSPREY_DEMO_ADMIN_PASSWORD"
#: ADR-114 Amendment 33, "Step 33": said by every registration while joining by email is on.
TRUST_EMAIL_LINE = (
    "WARNING: organisation sign-in joins by email (sign_in.organisation.trust_email): a person "
    "arriving through the organisation is joined to the OspreyFlow account holding the same email "
    "address. Anyone who can make the organisation's provider give that address takes the account "
    'over (the 2023 "nOAuth" account takeovers). Keep it on only with the security officer\'s '
    "sign-off that every address is verified."
)
#: ADR-113 decision 8: the two personas added beside the analyst and the admin; and, since 0.7.7
#: (the owner's word of 23 December 2026), the senior analyst, made and kept the same way.
DEMO_PERSONA_PASSWORD_KEYS = {
    DEMO_ENGINEER_SUBJECT: "OSPREY_DEMO_ENGINEER_PASSWORD",
    DEMO_REPORT_VIEWER_SUBJECT: "OSPREY_DEMO_REPORT_VIEWER_PASSWORD",
    DEMO_SENIOR_ANALYST_SUBJECT: "OSPREY_DEMO_SENIOR_ANALYST_PASSWORD",
}


def _read_env(env_path: Path) -> dict[str, str]:
    try:
        text = env_path.read_text(encoding="utf-8")
    except OSError as error:
        raise RealmConfigurationFailed(
            f"cannot read {env_path.name} ({error}) — apply the deployment first, or point "
            "--out-root at the folder that holds its deployment.env"
        ) from error
    values: dict[str, str] = {}
    for line in text.splitlines():
        name, _, value = line.partition("=")
        if name and not name.startswith("#"):
            values[name.strip()] = value.strip()
    return values


def _write_env_value(env_path: Path, key: str, value: str) -> None:
    lines = env_path.read_text(encoding="utf-8").splitlines()
    replaced = False
    for index, line in enumerate(lines):
        if line.partition("=")[0].strip() == key:
            lines[index] = f"{key}={value}"
            replaced = True
    if not replaced:
        lines.append(f"{key}={value}")
    # Whole or not at all, 600, through a link to its target (every writer of deployment.env).
    write_private(env_path, "\n".join(lines) + "\n")


def _drop_env_value(env_path: Path, key: str) -> None:
    lines = [
        line
        for line in env_path.read_text(encoding="utf-8").splitlines()
        if line.partition("=")[0].strip() != key
    ]
    write_private(env_path, "\n".join(lines) + "\n")


def _admin_token(*, issuer: str, env_path: Path, values: Mapping[str, str]) -> str:
    """The Keycloak administrator's token, from the password `apply` wrote to `env_path`. Raises
    `RealmConfigurationFailed` naming what Keycloak refused, or that it could not be reached."""
    admin_password = values.get(ADMIN_PASSWORD_KEY)
    if not admin_password:
        raise RealmConfigurationFailed(
            f"{env_path.name} has no {ADMIN_PASSWORD_KEY} — it was not written by `apply`"
        )
    try:
        token = keycloak_admin.admin_token(
            issuer=issuer, admin_user="admin", admin_password=admin_password
        )
    except keycloak_admin.AdminLoginRefused as error:
        folder = env_path.parent
        raise RealmConfigurationFailed(
            f"Keycloak refused the administrator password in {env_path.name}. That usually means "
            "the running Keycloak was started from an earlier render of the deployment than the "
            f"one now in {folder.name}/, so the file and Keycloak disagree. To bring them back in "
            f"step, recreate Keycloak from the current file:\n\n"
            f"    docker compose -f {folder}/compose.yaml --env-file {folder}/{env_path.name} "
            "up -d --force-recreate keycloak\n\n"
            "then run this again. Keycloak keeps nothing between recreations, so any account "
            "created after its first start is gone and has to be created again."
        ) from error
    return token


#: INT's read of 046 (B1): asked with the senior analyst's subject, (whether a Public money case is
#: left, whether any audit row is under that subject, sign-ins included); `ask_the_deployment` asks
#: the deployment's own stores (`scripts.public_money_state`).
PublicMoneyAsk = Callable[[str], tuple[bool, bool] | None]

#: Said when the deployment could not be asked: the account is kept (it fails safe).
PUBLIC_MONEY_UNASKED = (
    "account {name}: kept; the deployment could not be asked whether a Public money case is left"
)


def ask_the_deployment(
    env_path: Path, *, run: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run
) -> PublicMoneyAsk:
    """The deployment's own answer, asked of its Conduit's container as the Themes name is
    (`services.api.public_money_state --json`); `None` when it cannot be asked (no compose file,
    the Conduit not running, an answer of another shape)."""

    def ask(subject: str) -> tuple[bool, bool] | None:
        compose_file = env_path.parent / "compose.yaml"
        if not compose_file.is_file():
            return None
        command = [
            "docker", "compose", "--env-file", str(env_path), "-f", str(compose_file),
            "exec", "-T", "api", "python", "-m", "services.api.public_money_state",
            "--senior-subject", subject, "--json",
        ]  # fmt: skip
        try:
            done = run(command, capture_output=True, text=True, timeout=60, check=False)
        except (OSError, subprocess.SubprocessError):
            return None
        if done.returncode != 0:
            return None
        try:
            answer = json.loads(done.stdout)
            left, used = answer["case_left"], answer["senior_used"]
        except (ValueError, KeyError, TypeError):
            return None
        if not isinstance(left, bool) or not isinstance(used, bool):
            return None
        return left, used

    return ask


#: 044 (the owner's ruling of 24 December 2026): a persona that belongs to one demonstration pack,
#: made by that pack's load (`make_senior_analyst`), not by registration. Registration keeps it
#: after Keycloak restarts empty only where the load made it (its password is in `deployment.env`).
PACK_PERSONAS = frozenset({DEMO_SENIOR_ANALYST_SUBJECT})


def make_senior_analyst(
    *, issuer: str, realm: str, env_path: Path, config: OspreyConfig
) -> list[str]:
    """044: Public money's load makes its senior analyst, before the pack's seed reads the
    deployment's subjects (the account is the case's one Author). On a demonstration deployment
    only (the analyst's password marks one); elsewhere nothing is made, and that is said. Its
    password is kept if `deployment.env` already names one, written there only once Keycloak has
    accepted it, and never printed. Safe to run again. Returns one plain line per thing done."""
    values = _read_env(env_path)
    if not values.get(DEMO_ANALYST_PASSWORD_KEY):
        return [
            f"account {DEMO_SENIOR_ANALYST_SUBJECT}: not made; this deployment has no demo accounts"
        ]
    token = _admin_token(issuer=issuer, env_path=env_path, values=values)
    rendered = render_realm(config, realm_name=realm, demo_analyst=True, senior_analyst=True)
    (senior,) = [u for u in rendered["users"] if u["username"] == DEMO_SENIOR_ANALYST_SUBJECT]
    lines = [
        f"account {DEMO_SENIOR_ANALYST_SUBJECT}: "
        + keycloak_admin.ensure_user(issuer=issuer, realm=realm, token=token, user=senior)
    ]
    lines += _senior_in_public_money_alone(issuer=issuer, realm=realm, token=token)
    # INT's second read: an account disabled when its case went is enabled by a new load.
    enabled = keycloak_admin.enable_user(
        issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
    )
    if enabled == "enabled again":
        lines.append(f"account {DEMO_SENIOR_ANALYST_SUBJECT}: enabled again")
    key = DEMO_PERSONA_PASSWORD_KEYS[DEMO_SENIOR_ANALYST_SUBJECT]
    password = values.get(key) or generate_client_secret()
    keycloak_admin.set_user_password(
        issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT,
        password=password,
    )  # fmt: skip
    _write_env_value(env_path, key, password)
    lines.append(f"password for {DEMO_SENIOR_ANALYST_SUBJECT} set; it is in {env_path.name}")
    lines += _give_public_money_unit(issuer=issuer, realm=realm, token=token)
    return lines


def retire_senior_analyst(*, issuer: str, realm: str, env_path: Path, used: bool) -> list[str]:
    """046 and 049 (the owner's rulings of 24 December 2026): where the deployment holds no Public
    money case, the senior analyst's account goes. `used` is the caller's: whether any audit row is
    under its subject, a sign-in included. As made (never used) it is removed; used, it is
    disabled, so it opens nothing, and
    its work stays under its subject; either way its password is dropped from `deployment.env`
    last, once Keycloak has done its part, so no registration makes it again. Where the pack never
    made it, nothing changes. Returns what was done, in plain lines."""
    values = _read_env(env_path)
    key = DEMO_PERSONA_PASSWORD_KEYS[DEMO_SENIOR_ANALYST_SUBJECT]
    token = _admin_token(issuer=issuer, env_path=env_path, values=values)
    if not values.get(key) and not keycloak_admin.holds_user(
        issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
    ):
        # INT's read of 046 (should-fix 3): an account Keycloak holds without its password in the
        # file (a half-made one) is retired too; only where neither is there is nothing done.
        return [f"account {DEMO_SENIOR_ANALYST_SUBJECT}: not on this deployment; nothing changed"]
    if used:
        done = keycloak_admin.disable_user(
            issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
        )
        line = (
            f"account {DEMO_SENIOR_ANALYST_SUBJECT}: {done}; its access is taken because no "
            "Public money case is left, and it was used, so its work stays in the stores under "
            "its subject"
        )
    else:
        done = keycloak_admin.delete_user(
            issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
        )
        line = (
            f"account {DEMO_SENIOR_ANALYST_SUBJECT}: {done}; no Public money case is left and it "
            "was never used"
        )
    _drop_env_value(env_path, key)
    return [line, f"its password is no longer in {env_path.name}"]


def _senior_in_public_money_alone(*, issuer: str, realm: str, token: str) -> list[str]:
    """INT's read of 046 (B2 b): `ensure_user` fills only what is missing, so an account made before
    046 kept the demo unit; its units are set to Public money's alone, replacing what it held."""
    done = keycloak_admin.set_units(
        issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT,
        units=[PUBLIC_MONEY_UNIT],
    )  # fmt: skip
    return [f"account {DEMO_SENIOR_ANALYST_SUBJECT}: {done}"]


def _give_public_money_unit(*, issuer: str, realm: str, token: str) -> list[str]:
    """046: Public money's unit beside the demo unit, for the demo accounts that work its case
    (`PUBLIC_MONEY_UNIT_HOLDERS`), where the pack is loaded; an account not in the realm is
    skipped (a deployment registered before it existed)."""
    lines: list[str] = []
    for username in PUBLIC_MONEY_UNIT_HOLDERS:
        try:
            added = keycloak_admin.add_units(
                issuer=issuer, realm=realm, token=token, username=username,
                units=[PUBLIC_MONEY_UNIT],
            )  # fmt: skip
        except keycloak_admin.AccountAbsent:
            continue  # INT's read of 046: only an absent account is skipped; a refusal is said
        if added:
            lines.append(f"account {username}: given the unit {PUBLIC_MONEY_UNIT}")
    return lines


def register(
    *,
    issuer: str,
    realm: str,
    env_path: Path,
    config: OspreyConfig,
    themes_name: str | None = None,
    public_money: PublicMoneyAsk | None = None,
) -> list[str]:
    """Returns one plain-language line per thing done. Raises `RealmConfigurationFailed` naming
    what Keycloak refused, or that it could not be reached — those are different next steps."""
    values = _read_env(env_path)
    token = _admin_token(issuer=issuer, env_path=env_path, values=values)

    # The accounts as an install renders them; the senior analyst, Public money's own, from the
    # pack's render (046: its unit and the others' second one are given where the pack is loaded).
    rendered = render_realm(config, realm_name=realm, demo_analyst=True)
    with_pack = render_realm(config, realm_name=realm, demo_analyst=True, senior_analyst=True)
    rendered = {
        **rendered,
        "users": [
            *rendered["users"],
            *[u for u in with_pack["users"] if u["username"] in PACK_PERSONAS],
        ],
    }
    (admin,) = [u for u in rendered["users"] if u["username"] == DEMO_ADMIN_SUBJECT]
    lines = ensure_identity(
        issuer=issuer,
        realm=realm,
        token=token,
        config=config,
        values=values,
        themes_name=themes_name,
    )
    lines.append(
        f"account {DEMO_ADMIN_SUBJECT}: "
        + keycloak_admin.ensure_user(issuer=issuer, realm=realm, token=token, user=admin)
    )

    password = values.get(DEMO_ADMIN_PASSWORD_KEY) or generate_client_secret()
    keycloak_admin.set_user_password(
        issuer=issuer,
        realm=realm,
        token=token,
        username=DEMO_ADMIN_SUBJECT,
        password=password,
    )
    _write_env_value(env_path, DEMO_ADMIN_PASSWORD_KEY, password)
    lines.append(f"password for {DEMO_ADMIN_SUBJECT} set; it is in {env_path.name}")

    # The demo analyst's password is set through the admin API once, by `apply`, and Keycloak keeps
    # nothing between restarts, so a restart drops it while the file still names it. Only when the
    # deployment was applied with a demo analyst (the file names a password): none is invented.
    analyst_password = values.get(DEMO_ANALYST_PASSWORD_KEY)
    if analyst_password:
        (analyst,) = [u for u in rendered["users"] if u["username"] == DEMO_ANALYST_SUBJECT]
        lines.append(
            f"account {DEMO_ANALYST_SUBJECT}: "
            + keycloak_admin.ensure_user(issuer=issuer, realm=realm, token=token, user=analyst)
        )
        keycloak_admin.set_user_password(
            issuer=issuer,
            realm=realm,
            token=token,
            username=DEMO_ANALYST_SUBJECT,
            password=analyst_password,
        )
        lines.append(f"password for {DEMO_ANALYST_SUBJECT} set; it is in {env_path.name}")
        # ADR-113 decision 8, on a demonstration deployment only (the analyst's password marks
        # one): the further personas, each with its own password, made once and kept.
        for username, key in DEMO_PERSONA_PASSWORD_KEYS.items():
            if username in PACK_PERSONAS and not values.get(key):
                continue  # 044: made by its pack's load alone, never here; kept where it made it
            (persona,) = [u for u in rendered["users"] if u["username"] == username]
            lines.append(
                f"account {username}: "
                + keycloak_admin.ensure_user(issuer=issuer, realm=realm, token=token, user=persona)
            )
            persona_password = values.get(key) or generate_client_secret()
            keycloak_admin.set_user_password(
                issuer=issuer,
                realm=realm,
                token=token,
                username=username,
                password=persona_password,
            )
            _write_env_value(env_path, key, persona_password)
            lines.append(f"password for {username} set; it is in {env_path.name}")
    if values.get(
        DEMO_PERSONA_PASSWORD_KEYS[DEMO_SENIOR_ANALYST_SUBJECT]
    ) or keycloak_admin.holds_user(
        issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
    ):
        # INT's second read (note): a half-made account (in Keycloak, no password in the file) too.
        # INT's read of 046 (B1): where the pack made the account, the deployment is asked whether
        # a Public money case is left and whether the account was used; with no case it goes.
        left = True
        if public_money is not None:
            subject = keycloak_admin.user_id(
                issuer=issuer, realm=realm, token=token, username=DEMO_SENIOR_ANALYST_SUBJECT
            )
            answer = public_money(subject)
            if answer is None:
                lines.append(PUBLIC_MONEY_UNASKED.format(name=DEMO_SENIOR_ANALYST_SUBJECT))
            left, used = answer if answer is not None else (True, True)
            if not left:
                lines += retire_senior_analyst(
                    issuer=issuer, realm=realm, env_path=env_path, used=used
                )
        if left:
            lines += _senior_in_public_money_alone(issuer=issuer, realm=realm, token=token)
            lines += _give_public_money_unit(issuer=issuer, realm=realm, token=token)
    # Roles a ruling took away from a demo account — the one removal registration makes.
    for username, roles in WITHDRAWN_DEMO_ROLES.items():
        lines.append(
            f"account {username}: "
            + keycloak_admin.withdraw_roles(
                issuer=issuer, realm=realm, token=token, username=username, roles=roles
            )
        )
    return lines


def ensure_identity(
    *,
    issuer: str,
    realm: str,
    token: str,
    config: OspreyConfig,
    values: Mapping[str, str],
    themes_name: str | None = None,
) -> list[str]:
    """What every deployment's identity provider needs beyond its realm import, demo accounts aside
    (ADR-114 Amendment 16): Lite's registration, Small's server and a cluster's install all run it,
    so none can miss a part — Small once missed a client's sign-in, registered only beside the demo
    accounts. `values` are the deployment's settings and secrets (its env file, or a cluster's
    Secret). Safe to run again.

    `themes_name` is the service's name as *Admin › Themes* holds it, when it holds one (0.7.6 item
    8.36): the realm is named by it, as the page names it, and not by `osprey.yaml`'s, which a
    repair would otherwise write over a name changed in the page."""
    lines: list[str] = []
    keycloak_admin.ensure_unmanaged_attributes(issuer=issuer, realm=realm, token=token)
    lines.append(
        keycloak_admin.ensure_realm_sign_in_rules(
            issuer=issuer, realm=realm, token=token, rules=sign_in_rules(config)
        )
    )
    lifetimes = session_lifetime_rules(config)
    if lifetimes:  # R261: at the default nothing is read, written or said
        lines.append(
            keycloak_admin.ensure_realm_session_lifetimes(
                issuer=issuer, realm=realm, token=token, rules=lifetimes
            )
        )
    if config.mail is not None:
        # ADR-114 Amendment 5: invitations and resets by email. Written each time — Keycloak never
        # gives the password back to compare with.
        lines.append(
            keycloak_admin.ensure_realm_mail(
                issuer=issuer, realm=realm, token=token, mail=config.mail,
                password=values.get("OSPREY_SMTP_PASSWORD"),
            )
        )  # fmt: skip
    conduit_secret = values.get(CONDUIT_SECRET_KEY)
    if conduit_secret:
        # ADR-114 Amendment 32: a wiped or re-imported realm holds a secret Keycloak made, so the
        # Conduit can act for nobody (rules, hotlists, list screening) until this is set again.
        lines.append(
            keycloak_admin.ensure_conduit_client_secret(
                issuer=issuer, realm=realm, token=token, client_secret=conduit_secret
            )
        )
    else:
        lines.append(
            "the Conduit's client credential left as it is: the deployment's settings name none"
        )
    lines.append(
        keycloak_admin.ensure_service_account_roles(issuer=issuer, realm=realm, token=token)
    )
    # ADR-050 Amendment 2: the Glass's client gives no refresh token — on a realm imported before
    # the rendered client said so too. Its addresses are brought to the deployment's own as well.
    lines.append(
        f"sign-in client {GLASS_CLIENT_ID}: "
        + keycloak_admin.ensure_client(
            issuer=issuer, realm=realm, token=token, client=glass_client(config)
        )
    )
    pages_secret = values.get(PAGES_CLIENT_SECRET_KEY)
    if pages_secret:
        # ADR-152 decision 4, ADR-050 Amendment 4: the page service's own confidential client, its
        # secret set from the env file `apply` minted it into. A deployment whose file holds none
        # (not yet applied since this existed) is left as it is.
        lines.append(
            f"sign-in client {PAGES_CLIENT_ID}: "
            + keycloak_admin.ensure_client(
                issuer=issuer, realm=realm, token=token,
                client={**pages_client(config), "secret": pages_secret},
            )
        )  # fmt: skip
    provider = organisation_provider(config)
    if provider is not None:
        # ADR-114 Amendment 33 decision 4: the organisation's identity provider, its secret set
        # from the deployment's settings — again after a wipe or a re-import, which lose it.
        organisation_secret = values.get(ORGANISATION_SECRET_KEY)
        if organisation_secret:
            # Step 28 (e): the first sign-in the provider names, made before it names it — an
            # arrival whose email an account already holds is refused in words, never joined;
            # Step 33: or, where the deployment opted in (trust_email), joined by email.
            flow, unwanted = organisation_sign_in_flows(config)
            lines.append(
                keycloak_admin.ensure_first_sign_in_flow(
                    issuer=issuer, realm=realm, token=token, flow=flow,
                )
            )  # fmt: skip
            lines.append(
                keycloak_admin.ensure_identity_provider(
                    issuer=issuer, realm=realm, token=token, provider=provider,
                    mappers=organisation_provider_mappers(provider["alias"]),
                    client_secret=organisation_secret,
                )
            )  # fmt: skip
            if unwanted is not None:
                # Step 33: joining by email turned off (or never on) leaves no join flow behind,
                # removed once the provider names the refusal instead.
                removed = keycloak_admin.remove_first_sign_in_flow(
                    issuer=issuer, realm=realm, token=token, alias=unwanted
                )
                if removed:
                    lines.append(removed)
            if provider["trustEmail"]:
                lines.append(TRUST_EMAIL_LINE)
            # ADR-112 Amendment 3 (b): the realm's record of a refused arrival, which Admin ->
            # People reads to offer the join.
            lines.append(
                keycloak_admin.ensure_arrival_events(issuer=issuer, realm=realm, token=token)
            )
            redirect, logout = organisation_redirect_uris(config, realm_name=realm)
            lines.append(
                f"the organisation registers: redirect URI {redirect}; post-logout redirect URI "
                f"{logout}"
            )
        else:
            lines.append(
                f"organisation sign-in {provider['alias']} left as it is: the deployment's "
                f"settings hold no client credential for it ({ORGANISATION_SECRET_KEY}). Add "
                "it to deployment.env, then run ospreyflow repair-sign-in --no-demo-accounts"
            )
    for retired in RETIRED_CLIENT_IDS:
        outcome = keycloak_admin.remove_client(
            issuer=issuer, realm=realm, token=token, client_id=retired
        )
        lines.append(f"retired sign-in client {retired}: {outcome}")
    lines.append(
        keycloak_admin.ensure_realm_look(
            issuer=issuer,
            realm=realm,
            token=token,
            theme=LOGIN_THEME_NAME,
            # FC17 part 3 (R102): the realm is named by the setting, so the emails and the
            # sign-in page's title say the service's name.
            display_name=realm_display_name(config, themes_name),
        )
    )
    return lines


def _identity_only(
    *,
    issuer: str,
    realm: str,
    values: Mapping[str, str],
    config: OspreyConfig,
    themes_name: str | None = None,
) -> list[str]:
    admin_password = values.get(ADMIN_PASSWORD_KEY)
    if not admin_password:
        raise RealmConfigurationFailed(f"no {ADMIN_PASSWORD_KEY} — it was not written by `apply`")
    token = keycloak_admin.admin_token(
        issuer=issuer, admin_user="admin", admin_password=admin_password
    )
    return ensure_identity(
        issuer=issuer,
        realm=realm,
        token=token,
        config=config,
        values=values,
        themes_name=themes_name,
    )


#: The words said when a repair could not read what *Admin › Themes* holds (the Conduit stopped or
#: not answering): the realm is then named by `osprey.yaml`'s name, as before 0.7.6.
THEMES_UNREAD = (
    "Could not read the service name Admin › Themes holds (the Conduit did not answer): the "
    "sign-in page is named by osprey.yaml's service name. Start the Conduit and run this again "
    "to name it as Admin › Themes does."
)
THEMES_READ_SECONDS = 60


def themes_service_name(env_path: Path) -> tuple[str | None, str | None]:
    """`(the service name Admin › Themes holds, what to say if it could not be read)` (0.7.6 item
    8.36). The name lives in the Conduit's own volume, so it is asked of the Conduit's own code in
    its container, as `ospreyflow status` and `ospreyflow appearance show` ask
    (`python -m services.api.appearance_admin show --json`): one reader, never the file itself.
    Nothing but the Themes keys is printed there (no secret).

    `(None, None)`: Admin › Themes holds nothing (`osprey.yaml`'s appearance is in force), or this
    folder has no compose file to ask through. A Themes file naming no service answers the product's
    own name (ADR-152 Amendment 6), never `osprey.yaml`'s. `(None, words)`: the Conduit
    could not be asked, so the caller says so and uses `osprey.yaml`'s."""
    compose_file = env_path.parent / "compose.yaml"
    if not compose_file.is_file():
        return None, None
    command = [
        "docker", "compose", "--env-file", str(env_path), "-f", str(compose_file),
        "exec", "-T", "api", "python", "-m", "services.api.appearance_admin", "show", "--json",
    ]  # fmt: skip
    try:
        completed = subprocess.run(  # noqa: S603 - a fixed argv, never a shell string
            command,
            capture_output=True,
            text=True,
            timeout=THEMES_READ_SECONDS,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None, THEMES_UNREAD
    if completed.returncode != 0:
        return None, THEMES_UNREAD
    try:
        shown = json.loads(completed.stdout)
        held = shown["in_force_from"] == "Admin › Themes"
        name = shown["themes"]["service_name"]
    except (ValueError, KeyError, TypeError):
        return None, THEMES_UNREAD
    if not held:
        return None, None
    if not isinstance(name, str) or not name.strip():
        # ADR-152 Amendment 6: the Themes file replaces osprey.yaml's appearance keys whole, so one
        # naming no service means the product's own name, never osprey.yaml's (005 B5-4).
        return REALM_DISPLAY_NAME, None
    return name.strip(), None


def print_summary(lines: list[str], env_path: Path) -> None:
    print("Sign-in registered on the running identity provider:")
    for line in lines:
        print(f"  - {line}")
    print(
        f"\n  Sign in as {DEMO_ADMIN_SUBJECT} for the Admin console. Its password is the value of "
        f"{DEMO_ADMIN_PASSWORD_KEY}\n  in {env_path}. It is not printed here."
    )


def deployment_env_path(out_root: Path, folder: str | None, config: OspreyConfig) -> Path:
    """The deployment's `deployment.env`: under `folder` when one is named, else under the
    deployment's own rendered folder, `deployment.name` or the profile (ADR-132 Amendment 1)."""
    return out_root / (folder or generated_folder(config)) / "deployment.env"


def _a_small_without_demo_accounts(config: OspreyConfig, env_path: Path) -> bool:
    """A Small deployment whose settings hold no demo administrator's password: installed with
    `--no-demo-accounts` (every Small server is), so given none later."""
    if config.profile is not Profile.SMALL:
        return False
    try:
        return DEMO_ADMIN_PASSWORD_KEY not in _read_env(env_path)
    except RealmConfigurationFailed:
        return False


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--profile", default=None,
        help="the rendered folder; default: the deployment's own (deployment.name or profile)",
    )  # fmt: skip
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG_PATH)
    parser.add_argument("--out-root", type=Path, default=DEFAULT_OUT_ROOT)
    parser.add_argument(
        "--keycloak-url", default=None, help="Default: the deployment's identity origin."
    )
    parser.add_argument("--realm", default="osprey")
    parser.add_argument(
        "--no-demo-accounts", action="store_true",
        help="a server's install: the identity provider's settings only, no demo account",
    )  # fmt: skip
    args = parser.parse_args(argv)

    env_path = deployment_env_path(args.out_root, args.profile, load_config(args.config))
    if not args.no_demo_accounts and _a_small_without_demo_accounts(
        load_config(args.config), env_path
    ):
        # ADR-114 Amendment 33 (drop 2): a Small server is installed with no demo account and is
        # reached over a network; a repair or a rebuild (`start --build`) never adds one.
        print("This Small deployment has no demo accounts; none is made.")
        args.no_demo_accounts = True
    themes_name, unread = themes_service_name(env_path)
    if unread:
        print(unread)
    answer_localhost_with_loopback()
    # ADR-114 Amendment 33 decision 2: a server's own names, here, with its certificate trusted.
    answer_the_deployment_here(load_config(args.config))
    # B20: on Lite over HTTPS, the root of the deployment's own authority trusted here.
    trust_the_local_ca_in(env_path.parent)
    if args.no_demo_accounts:
        try:
            lines = _identity_only(
                issuer=args.keycloak_url or deployment_origins(env_path)[1],
                realm=args.realm,
                values=_read_env(env_path),
                config=load_config(args.config),
                themes_name=themes_name,
            )
        except RealmConfigurationFailed as error:
            print(f"Could not configure sign-in: {error}")
            return 1
        print("Sign-in configured on the running identity provider:")
        for line in lines:
            print(f"  - {line}")
        return 0
    try:
        lines = register(
            public_money=ask_the_deployment(env_path),
            issuer=args.keycloak_url or deployment_origins(env_path)[1],
            realm=args.realm,
            env_path=env_path,
            config=load_config(args.config),
            themes_name=themes_name,
        )
    except RealmConfigurationFailed as error:
        print(f"Could not register sign-in: {error}")
        return 1
    print_summary(lines, env_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
