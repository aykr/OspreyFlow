"""The install answers file, `install.yaml` (`06_DECISIONS.md` ADR-114 Amendment 3 decision 5): what
every question writes — the prompts, or a hand-written file passed to `ospreyflow install
--config` — and the `osprey.yaml` it becomes. One file, so a person at the prompts and CI install
the same way. (The guided page that wrote it too went in 0.7.5, R12.)

    mode: lite                     # lite | small | enterprise
    folders:                       # host folders; absolute, or under the home folder with ~
      ingest: ~/OspreyFlow/ingest  # what the Ingest Studio lists (read-only to the Conduit)
      tiles: ~/OspreyFlow/basemap  # where a built basemap lives
      backups: ~/OspreyFlow/backups  # where `ospreyflow backup` writes, outside the checkout:
                                   #   each deployment's sets in <this>/<deployment name>/
    models:
      local_only: true             # no case content leaves the deployment
    demo_packs: [operation-ledger, hmp]
    paysim_file: ~/Downloads/PS_20174392719_1491204439457_log.csv
    mail:                          # optional: invitations by email (ADR-114 Amendment 5)
      host: smtp.example.org       #   its password is never an answer: set OSPREY_SMTP_PASSWORD
      port: 587
      from: osprey@example.org
      starttls: true
      username: osprey-mailer      #   leave out for a relay that takes mail without signing in
    cloud:                         # small and enterprise only
      provider: aws                # aws | azure
      region: eu-west-2
      domain: osprey.example.org
      dns_zone: example.org        # optional: the Route 53 / Azure DNS zone to add the record to
      admin_email: ops@example.org # optional: the first administrator's email
      api_cidrs: [203.0.113.0/24]  # enterprise with --cloud: who reaches the cluster's API (05 §3b)
      operator_cidrs: [203.0.113.7/32]  # small on azure: the public IPv4 the install is run from
    external:                      # written by OpenTofu for the server's first boot: the managed
      postgres: {host: …}          #   services (`05_DEPLOYMENT.md` §3a), copied into osprey.yaml
    cluster:                       # enterprise only (05 §3b)
      namespace: ospreyflow        #   the Kubernetes namespace
      storage_class: gp3           #   each store's own volumes; the cluster's default when left out
      shared_storage_class: efs-sc #   the volume every Conduit shares: EFS on AWS, Azure Files
    server:                        # small only (ADR-114 Amendment 33): a server you provide,
      address: https://osprey.example.internal   # every store in a container; https:// only
      certificate: /etc/ospreyflow/tls/osprey.crt  # required; PEM, then intermediates
      key: /etc/ospreyflow/tls/osprey.key          # required. PEM, unencrypted, mode 600
      ca: /etc/ospreyflow/tls/org-root.pem         # optional: the organisation's root
      ingest: /srv/ospreyflow/ingest   # folders.ingest: where the CSV exports are put
      redirect_http: false         #   true also publishes 80, only to send people to 443
      listen_address: 192.0.2.10   #   optional: one interface of the server; default every one
      backups: /srv/ospreyflow/backups  # folders.backups, by its older name; give one, or
                                   #   both naming the same folder
      memory_gib: auto             #   or a number (GiB): what the stores are sized to
      gpu: nvidia                  #   optional: the local engine on the server's NVIDIA GPU; none
    sign_in:                       # small on a server, optional; without it, local accounts only
      organisation:                #   the organisation's OpenID Connect provider (Entra ID, ADFS…)
        alias: org                 #   in the address the organisation registers; default org
        label: Example Department account  # its name on the sign-in pages
        issuer: https://login.microsoftonline.com/<tenant>/v2.0
        client_id: 00000000-0000-0000-0000-000000000000
        trust_email: false         #   true joins by email: needs the security officer's sign-off
        # its client secret is never an answer: set OSPREY_ORG_SIGN_IN_SECRET for the install
    admin_email: ops@example.org   # small on a server: the first administrator's email
    config: ./osprey.yaml          # instead of the sections above: use this osprey.yaml as it is
    starter: govuk-crime           # ADR-138: a theme and a domain, pre-filling the answers below
    appearance:                    # the look (appearance.* in osprey.yaml)
      brand: govuk                 #   ospreyflow | govuk
      service_name: Analyse crime intelligence   # GOV.UK: required; names the whole service
      organisation: Example Department
      phase: beta                  #   alpha | beta | live | none
    demo_accounts: true            # false for no demo accounts (the blank starter's answer)
    grading:                       # ADR-143 decision 11 (grading.* in osprey.yaml)
      scheme: 5x5x5                #   5x5x5 | 3x5x2 | a scheme file (ospreyflow grading change)
    governance:                    # optional (governance.* in osprey.yaml)
      implementation_party: Example Partner Services Ltd  # who implements and supports this
                                   #   installation: a name on one line, no contact details
    markings:                      # optional (markings.* in osprey.yaml; ADR-157, D-175)
      profile: ospreyflow          #   ospreyflow (PUBLIC, OFFICIAL) | uk-law-enforcement |
                                   #   us-criminal-intelligence: the list a new install starts from

Unknown keys are refused by name, as `osprey.yaml`'s are, so a typo never silently means the
default. This module depends on nothing but PyYAML: the command is small, and the deployment's own
schema checks the result when it is rendered.
"""

from __future__ import annotations

import copy
import ipaddress
import re
import unicodedata
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import yaml

from ospreyflow import starters
from ospreyflow.home import LITE_ORIGIN

MODES = ("lite", "small", "enterprise")
CLOUDS = ("aws", "azure")
#: Each mode's `osprey.yaml` profile (`spec/05_DEPLOYMENT.md` §2).
PROFILES = {"lite": "local-lite", "small": "small", "enterprise": "cluster"}

_TOP = {
    "mode", "components", "folders", "models", "demo_packs", "paysim_file", "cloud", "config",
    "mail", "external", "cluster", "starter", "appearance", "demo_accounts", "server",
    "admin_email", "sign_in", "grading", "governance", "markings",
}  # fmt: skip
#: ADR-114 Amendment 33: `server:` (drop 1), with `backups` and `memory_gib` (drop 2, units 5–6),
#: and ADR-135 Amendment 1's `gpu`.
_SERVER = {
    "address", "certificate", "key", "ca", "ingest", "redirect_http", "listen_address",
    "backups", "memory_gib", "gpu",
}  # fmt: skip
#: ADR-135 Amendment 1 decision 1: the GPUs the local engine can be given.
GPUS = ("none", "nvidia")
#: Amendment 33 decision 6 and the owner's answer 16: a server is at least a nominal 32 GB one
#: (30 GiB as Docker reports it is `doctor`'s floor); the sizing rule's own floor is 16.
MIN_MEMORY_GIB = 16
#: Amendment 33 decision 4 (drop 2, unit 7): `sign_in.organisation`.
_SIGN_IN = {"organisation", "access_token", "initial_people"}
#: D-216: the roles an initial person may hold, the shipped ones (`schemas.rights.ROLE_RIGHTS`, held
#: equal by
#: `test_initial_people_flags.py`'s names test), and the administrator's.
INITIAL_ROLES = ("analyst", "data_engineer", "osprey-admin", "reports_viewer", "rule_author")
INITIAL_ADMIN_ROLE = "osprey-admin"
#: `--admin`'s unit: the install's own starting unit (`harness.realm.STARTING_UNITS`).
ADMIN_FLAG_UNIT = "administration"
_PERSON_KEYS = {"user_id", "display_name", "unit", "roles"}
_ORGANISATION = {"alias", "label", "issuer", "client_id", "trust_email"}
#: The provider's alias when none is given: part of the address the organisation registers.
DEFAULT_ORGANISATION_ALIAS = "org"
DEFAULT_ORGANISATION_LABEL = "Organisation account"
#: The organisation's client secret: from the installer's environment only (Amendment 33
#: decision 4).
ORGANISATION_SECRET_VARIABLE = "OSPREY_ORG_SIGN_IN_SECRET"
#: `components.dashboards` turned the report sync on until 0.7.7 (item 8.3; D-372, D-380): a saved
#: file that names it is read and the answer ignored, never refused.
_SECTIONS = {
    "components": {"dashboards"},
    "folders": {"ingest", "tiles", "backups"},
    "models": {"local_only"},
    "cloud": {
        "provider",
        "region",
        "domain",
        "size",
        "dns_zone",
        "admin_email",
        "api_cidrs",
        "operator_cidrs",
    },
    "mail": {"host", "port", "from", "starttls", "username"},
    "cluster": {"namespace", "storage_class", "shared_storage_class"},
    "appearance": {"brand", "service_name", "organisation", "phase"},
    "grading": {"scheme"},
    "governance": {"implementation_party"},
    "markings": {"profile", "mode", "label"},
}
#: The sections a named `config:` replaces; giving both is refused rather than one silently winning.
_CONFIG_SECTIONS = ("components", "folders", "models")


#: 0.7.6 item UX20 M7 (D-175): the starting markings profiles, as
#: `schemas.deployment.MARKINGS_PROFILES` names them (this command imports no schema;
#: `tests/cli/test_markings_profile_install.py` holds the two to one list). The installer offers
#: the first two; an answers file may name any.
MARKINGS_PROFILES = ("ospreyflow", "uk-law-enforcement", "us-criminal-intelligence")
#: The installer's default (D-049, D-175: PUBLIC and OFFICIAL). A demo pack adds the markings its
#: records need when it is seeded (`scripts.apply_markings_profile`), so this stands with packs too.
DEFAULT_MARKINGS_PROFILE = "ospreyflow"
#: D-217 (hand-off 060): `markings.mode`, `off` (the single-marking deployment, D-213 and D-214)
#: by default; `on` refused in 0.7.6. `markings.label`: the single marking's label.
MARKINGS_MODES = ("off", "on")
DEFAULT_MARKINGS_MODE = "off"
DEFAULT_MARKING_LABEL = "OFFICIAL"
MARKINGS_ON_REFUSED = "Data markings arrive in a later release (DM-1)"


def _markings_mode(section: Mapping[str, Any]) -> tuple[str, str]:
    """`markings.mode` and `markings.label`, refused in words: `on`, a label that is not one line of
    1 to 40 characters, or a starting profile beside a single marking."""
    mode = section.get("mode", DEFAULT_MARKINGS_MODE)
    if mode not in MARKINGS_MODES:
        raise AnswersRefused(f"markings.mode is off or on, not {mode!r}")
    if mode == "on":
        raise AnswersRefused(f"markings.mode on: {MARKINGS_ON_REFUSED}; nothing was installed")
    label = section.get("label", DEFAULT_MARKING_LABEL)
    if not isinstance(label, str) or not label.strip() or len(label.strip()) > 40 or "\n" in label:
        raise AnswersRefused(
            "markings.label is one line of 1 to 40 characters; nothing was installed"
        )
    if section.get("profile") is not None:
        raise AnswersRefused(
            "markings.profile is for data markings (markings.mode on), which arrive in a later "
            "release (DM-1): leave it out; nothing was installed"
        )
    return mode, label.strip()


def markings_into_answers(
    raw: Mapping[str, Any], *, mode: str | None, label: str | None
) -> dict[str, Any]:
    """D-217: `--markings` and `--marking-label` over the answers file's `markings.mode` and
    `markings.label` (a flag over the file's own, as the GOV.UK flags are). Without either, the
    answers are as they were."""
    if mode is None and label is None:
        return dict(raw)
    merged = dict(raw)
    markings = dict(merged.get("markings") or {})
    if mode is not None:
        markings["mode"] = mode
    if label is not None:
        markings["label"] = label
    merged["markings"] = markings
    return merged


def _markings_profile(value: object) -> str | None:
    """`markings.profile`: the list a new install's markings start from. None names none (the
    deployment's handling scheme stands, as it always did)."""
    if value is None:
        return None
    where = "markings.profile"
    if not isinstance(value, str) or value.strip() not in MARKINGS_PROFILES:
        raise AnswersRefused(f"{where} is one of {', '.join(MARKINGS_PROFILES)}, not {value!r}")
    return value.strip()


class AnswersRefused(Exception):
    """The answers cannot be installed from; the message says which key and why."""


#: The owner's word of 18 December 2026 (D-159): the longest implementation party, in characters.
#: The same number as `schemas.deployment.IMPLEMENTATION_PARTY_MAX` (this command imports no
#: schema); `tests/cli/test_implementation_party.py` holds the two to one limit.
IMPLEMENTATION_PARTY_MAX = 200


def _implementation_party(value: object) -> str | None:
    """`governance.implementation_party`: the party who implements and supports the installation,
    by name alone, on one line; blank is none. Refused in words as the deployment's schema
    refuses it, so the install stops before anything is written."""
    if value is None:
        return None
    where = "governance.implementation_party"
    if not isinstance(value, str):
        raise AnswersRefused(f"{where} is a name (text), not {value!r}")
    text = value.strip()
    if any(unicodedata.category(c) in ("Cc", "Cf", "Zl", "Zp") for c in text):
        raise AnswersRefused(
            f"{where} is a name on one line: it holds a line break, a tab or another control "
            "character; give the name alone, with no contact details. Nothing was installed"
        )
    if len(text) > IMPLEMENTATION_PARTY_MAX:
        raise AnswersRefused(
            f"{where} is at most {IMPLEMENTATION_PARTY_MAX} characters (a name, with no contact "
            f"details); {len(text)} were given. Nothing was installed"
        )
    return text or None


@dataclass(frozen=True)
class Answers:
    mode: str
    ingest: Path | None = None
    tiles: Path | None = None
    local_only: bool = True
    demo_packs: tuple[str, ...] = ()
    paysim_file: Path | None = None
    cloud: dict[str, str] = field(default_factory=dict)
    config: Path | None = None
    mail: dict[str, Any] = field(default_factory=dict)
    #: The managed services a cloud server runs on (05 §3a); checked by the deployment's schema.
    external: dict[str, Any] = field(default_factory=dict)
    #: Enterprise's namespace and storage classes (05 §3b).
    cluster: dict[str, str] = field(default_factory=dict)
    #: The addresses OpenTofu opens the cluster's API to (ADR-114 Amendment 19): an input to the
    #: build, not a setting of the deployment, so never in `osprey.yaml`.
    api_cidrs: tuple[str, ...] = ()
    #: The operator's own public IPv4 ranges, which the Small Azure template's media account and
    #: key vault take besides the server's subnet: an input to the build, never in `osprey.yaml`.
    operator_cidrs: tuple[str, ...] = ()
    #: ADR-138: the starter the answers were pre-filled from, if any (recorded as a comment only).
    starter: starters.Starter | None = None
    #: `appearance.*` as the answers set it (brand, service_name, organisation, phase); empty
    #: leaves the product's own.
    appearance: dict[str, str] = field(default_factory=dict)
    #: Whether the install makes the demo accounts (`--no-demo-accounts` also turns them off).
    demo_accounts: bool = True
    #: ADR-126 `domains` the demo cases are set to: the starter's domain's, else each seed's own.
    case_domains: tuple[str, ...] | None = None
    #: ADR-114 Amendment 33: Small on a server of your own — its address, certificate paths and
    #: options as `osprey.yaml`'s `network` takes them. Empty for every other install.
    server: dict[str, Any] = field(default_factory=dict)
    #: The first administrator's email, on a server of your own (a cloud's is `cloud.admin_email`).
    admin_email: str | None = None
    #: Where `ospreyflow backup` writes (ADR-114 Amendment 37 decision 1, every profile;
    #: Amendment 33 decision 5 first gave it to a server of your own). None leaves the base's.
    backups: Path | None = None
    #: Amendment 33 decision 6: `"auto"` (measured by the install), a number of GiB, or None.
    memory_gib: int | str | None = None
    #: ADR-135 Amendment 1: `nvidia` puts the local engine on the server's NVIDIA GPU.
    gpu: str = "none"
    #: Amendment 33 decision 4: the organisation's identity provider — alias, label, issuer and
    #: client id, as `governance` takes them. Empty without `sign_in.organisation`.
    organisation: dict[str, str] = field(default_factory=dict)
    #: ADR-159: `sign_in.access_token`, copied to `osprey.yaml`'s `sign_in.access_token`
    #: as given (the schema checks it); empty without it. Its client secret is never an answer.
    access_token: dict[str, Any] = field(default_factory=dict)
    #: D-216: `sign_in.initial_people` (with `--admin`, `--person` and `--people-file` merged in),
    #: copied to
    #: `osprey.yaml`'s `sign_in.initial_people`; empty without any.
    initial_people: tuple[dict[str, Any], ...] = ()
    #: ADR-143 decision 11: `grading.scheme`, when the answers choose one; None leaves the
    #: product's default.
    grading_scheme: str | None = None
    #: The owner's word of 18 December 2026 (D-159): `governance.implementation_party`, the party
    #: who implements and supports the installation; None records none.
    implementation_party: str | None = None
    #: 0.7.6 item UX20 M7 (D-175): `markings.profile`, the list a new install's markings start
    #: from; None names none, and the deployment's handling scheme stands.
    markings_profile: str | None = None
    #: D-217: `markings.mode` and `markings.label` (the single-marking deployment by default).
    markings_mode: str = DEFAULT_MARKINGS_MODE
    marking_label: str = DEFAULT_MARKING_LABEL
    #: Whether the answers (or a flag) named the mode or the label: a settings file given whole
    #: (`config`) takes them only then, and is otherwise used exactly as written.
    markings_given: bool = False


def _grading_scheme(section: Mapping[str, Any]) -> str | None:
    """`grading.scheme` as given: a built-in scheme's name or a scheme file's path. Which ones are
    schemes is the deployment schema's to say (`schemas.domain.GRADING_PARTS`, the one list), when
    the result is rendered, as for every other setting this module passes on."""
    scheme = section.get("scheme")
    if scheme in (None, ""):
        return None
    if not isinstance(scheme, str):
        raise AnswersRefused(f"grading.scheme is a scheme's name or a scheme file, not {scheme!r}")
    return scheme


def _appearance(section: Mapping[str, Any], starter: starters.Starter | None) -> dict[str, str]:
    """The answers' `appearance`, with the starter's theme as the brand when none is given; a GOV.UK
    service refused in words without its name (ADR-138 decision 1)."""
    chosen = {k: str(v) for k, v in section.items() if v not in (None, "")}
    if starter is not None:
        chosen.setdefault("brand", starter.theme)
        if starter.govuk and chosen["brand"] == "govuk":
            chosen.setdefault("phase", starters.DEFAULT_PHASE)  # a new service is not yet live
    brand = chosen.get("brand")
    if brand is not None and brand not in starters.BRANDS:
        raise AnswersRefused(
            f"appearance.brand is one of {', '.join(starters.BRANDS)}, not {brand!r}"
        )
    phase = chosen.get("phase")
    if phase is not None and phase not in starters.PHASES:
        raise AnswersRefused(
            f"appearance.phase is one of {', '.join(starters.PHASES)}, not {phase!r}"
        )
    if brand == "govuk" and not chosen.get("service_name", "").strip():
        offered = starter.domain.service_name if starter is not None else None
        example = f" (this starter offers {offered!r})" if offered else ""
        raise AnswersRefused(
            "a GOV.UK service is named in its page title, and no service name was given: give "
            f"appearance.service_name, or --service-name{example}. Name the service the whole "
            "deployment is, since it holds many cases, not one case. Nothing was installed"
        )
    return chosen


def _known(where: str, raw: Mapping[str, Any], allowed: set[str]) -> None:
    unknown = sorted(set(raw) - allowed)
    if unknown:
        raise AnswersRefused(
            f"{where} has no setting called {', '.join(repr(k) for k in unknown)}; "
            f"the settings are {', '.join(sorted(allowed))}"
        )


def _host_path(key: str, value: object, home: Path) -> Path:
    text = str(value)
    if text.startswith("~"):
        return home / text[1:].lstrip("/")
    path = Path(text)
    if not path.is_absolute():
        raise AnswersRefused(f"{key} is a relative path ({text}); give it from / or from ~")
    return path


def _boolean(key: str, value: object) -> bool:
    if not isinstance(value, bool):
        raise AnswersRefused(f"{key} is true or false, not {value!r}")
    return value


#: The shortest prefix `cloud.api_cidrs` accepts, IPv4 and IPv6 (pen test 027, P-05, 18 December
#: 2026): the cluster's API is opened to these ranges, and a /7 is not an operator's own network.
#: The same number is in `deploy/opentofu/cluster/aws/variables.tf`.
MIN_API_PREFIX = 8


def _api_cidrs(value: object) -> tuple[str, ...]:
    if not isinstance(value, list):
        raise AnswersRefused(f"cloud.api_cidrs is a list of addresses, not {value!r}")
    if not value:
        raise AnswersRefused("cloud.api_cidrs names at least one address the operator works from")
    kept = []
    for item in value:
        try:
            network = ipaddress.ip_network(str(item), strict=False)
        except ValueError:
            raise AnswersRefused(
                f"cloud.api_cidrs: {item!r} is not an address range such as 203.0.113.0/24"
            ) from None
        if network.prefixlen == 0:
            raise AnswersRefused(
                f"cloud.api_cidrs: {item} is the whole internet; name the operator's own addresses"
            )
        if network.prefixlen < MIN_API_PREFIX:
            raise AnswersRefused(
                f"cloud.api_cidrs: {item} is a range shorter than /{MIN_API_PREFIX} "
                f"(a /{network.prefixlen} holds {network.num_addresses:,} addresses); name the "
                f"operator's own addresses, each a /{MIN_API_PREFIX} or longer"
            )
        kept.append(str(item))
    return tuple(kept)


#: Azure refuses these in a storage account's network rules; the operator's address is public.
_PRIVATE_IPV4 = tuple(
    ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
)


def _operator_cidrs(value: object) -> tuple[str, ...]:
    """The same rules as `deploy/opentofu/small/azure/variables.tf`'s `operator_cidrs`."""
    key = "cloud.operator_cidrs"
    if not isinstance(value, list):
        raise AnswersRefused(f"{key} is a list of addresses, not {value!r}")
    if not value:
        raise AnswersRefused(
            f"{key} names at least one address range the install is run from, such as "
            "203.0.113.7/32"
        )
    kept = []
    for item in value:
        try:
            network = ipaddress.ip_network(str(item), strict=False)
        except ValueError:
            raise AnswersRefused(
                f"{key}: {item!r} is not an address range such as 203.0.113.0/24"
            ) from None
        if network.version != 4:
            raise AnswersRefused(f"{key}: {item} is not IPv4; Azure's network rules take IPv4 only")
        if "/" not in str(item):
            raise AnswersRefused(
                f"{key}: give {item} with its prefix ({item}/32 for the one address)"
            )
        if not re.fullmatch(r"[0-9]+", str(item).rsplit("/", 1)[1]):
            # Python reads a netmask or a host mask here; the template, and Azure, do not.
            raise AnswersRefused(
                f"{key}: give {item}'s prefix length as a number, such as 203.0.113.0/24; a "
                "netmask is refused"
            )
        if network.prefixlen == 0:
            raise AnswersRefused(
                f"{key}: {item} is the whole internet; name the operator's own addresses"
            )
        if network.prefixlen < MIN_API_PREFIX:
            raise AnswersRefused(
                f"{key}: {item} is a range shorter than /{MIN_API_PREFIX}; name the operator's "
                f"own addresses, each a /{MIN_API_PREFIX} or longer"
            )
        if any(network.overlaps(private) for private in _PRIVATE_IPV4):
            raise AnswersRefused(
                f"{key}: {item} is a private range; give the public address your network reaches "
                "the internet from"
            )
        kept.append(str(item))
    return tuple(kept)


def _server(section: object, mode: str, home: Path) -> dict[str, Any]:
    """ADR-114 Amendment 33 decision 1: `server:`, checked and turned into the `network` settings
    it becomes (`public_origin`, `tls`, `redirect_http`, `listen_address`) and its ingest."""
    if not isinstance(section, Mapping):
        raise AnswersRefused(f"server holds settings, not {section!r}")
    if mode != "small":
        raise AnswersRefused(
            f"server: is for the small mode (Small on a server of your own), not {mode}"
        )
    _known("server", section, _SERVER)
    address = str(section.get("address") or "").strip()
    if not address:
        raise AnswersRefused(
            "server.address is the https:// address people reach the deployment at, for example "
            "https://osprey.example.internal"
        )
    origin = urlsplit(address)
    if origin.scheme != "https" or not origin.hostname:
        raise AnswersRefused(
            f"server.address {address!r} must be an https:// address: a server is reached by "
            "other people over the organisation's network"
        )
    if origin.path not in ("", "/") or origin.query or origin.fragment:
        raise AnswersRefused(
            f"server.address {address!r} names the server and its port only, with no path"
        )
    network: dict[str, Any] = {"public_origin": address.rstrip("/")}
    files = {k: section[k] for k in ("certificate", "key", "ca") if section.get(k)}
    tls = {}
    for key, value in files.items():
        text = str(value)
        if not (text.startswith("/") or text.startswith("~")):
            raise AnswersRefused(
                f"server.{key} is a relative path ({text}); give it from / or from ~"
            )
        tls[key] = str(_host_path(f"server.{key}", value, home))
    network["tls"] = tls
    if "redirect_http" in section:
        network["redirect_http"] = _boolean("server.redirect_http", section["redirect_http"])
    if section.get("listen_address") is not None:
        try:
            ipaddress.ip_address(str(section["listen_address"]))
        except ValueError:
            raise AnswersRefused(
                f"server.listen_address {section['listen_address']!r} is one IP address of the "
                "server, for example 192.0.2.10"
            ) from None
        network["listen_address"] = str(section["listen_address"])
    found: dict[str, Any] = {"network": network}
    if section.get("ingest"):
        found["ingest"] = _host_path("server.ingest", section["ingest"], home)
    if section.get("backups"):
        found["backups"] = _host_path("server.backups", section["backups"], home)
    if section.get("memory_gib") is not None:
        found["memory_gib"] = _memory(section["memory_gib"])
    if section.get("gpu") is not None:
        if section["gpu"] not in GPUS:
            raise AnswersRefused(
                f"server.gpu is none or nvidia (the local engine on the server's NVIDIA GPU), not "
                f"{section['gpu']!r}"
            )
        found["gpu"] = section["gpu"]
    # Build order step 25 (b), the owner's ruling of 4 November 2026: the organisation's own
    # certificate, always. Without it the front proxy once fell back to obtaining a certificate
    # itself, which needs port 80 and a public name; a server inside the organisation has neither.
    # Checked last, so a setting that is wrong in itself is named first.
    absent = [f"server.{k}" for k in ("certificate", "key") if k not in files]
    if absent:
        raise AnswersRefused(
            f"{' and '.join(absent)} {'is' if len(absent) == 1 else 'are'} missing: a server of "
            "your own serves the organisation's own certificate, so give both server.certificate "
            "(PEM: the certificate, then its intermediates) and server.key (PEM, unencrypted, mode "
            "600) — section 5a of the administration guide says what the certificate must name. "
            "Nothing was installed"
        )
    return found


def _memory(value: object) -> int | str:
    """Amendment 33 decision 6: `auto` (the install measures it once, as Docker reports it) or a
    whole number of GiB, at least the sizing rule's floor."""
    if value == "auto":
        return "auto"
    if isinstance(value, bool) or not isinstance(value, int):
        raise AnswersRefused(
            f"server.memory_gib is auto or a number of GiB (for example 64), not {value!r}"
        )
    if value < MIN_MEMORY_GIB:
        raise AnswersRefused(
            f"server.memory_gib is at least {MIN_MEMORY_GIB} (GiB); a server for this mode has "
            f"30 or more, as Docker reports it. {value} was given"
        )
    return value


def _access_token(section: object, mode: object) -> dict[str, Any]:
    """ADR-159: `sign_in.access_token`, for Lite and Small. The settings are checked by
    `osprey.yaml`'s schema; here, only that they are settings and hold no secret."""
    if not isinstance(section, Mapping) or section.get("access_token") is None:
        return {}
    given = section["access_token"]
    if not isinstance(given, Mapping):
        raise AnswersRefused(f"sign_in.access_token holds settings, not {given!r}")
    if any("secret" in str(key).lower() for key in given):
        raise AnswersRefused(
            "the sign-in provider's client secret is never written in the answers file: set "
            "OSPREY_ACCESS_TOKEN_CLIENT_SECRET in this terminal for the install; nothing was "
            "installed"
        )
    if mode not in (None, "lite", "small"):
        raise AnswersRefused(
            f"sign_in.access_token is for Lite and Small in this release, not mode: {mode}; "
            "nothing was installed"
        )
    return dict(given)


def _initial_people(given: object) -> tuple[dict[str, Any], ...]:
    """D-216: `sign_in.initial_people`, refused in plain words before anything is installed: each a
    user ID, a unit and shipped
    roles (a display name if given), nobody twice, at least one an administrator."""
    if given is None:
        return ()
    if not isinstance(given, list):
        raise AnswersRefused("sign_in.initial_people is a list of people; nothing was installed")
    people: list[dict[str, Any]] = []
    seen: set[str] = set()
    for n, person in enumerate(given, start=1):
        if not isinstance(person, Mapping):
            raise AnswersRefused(
                f"sign_in.initial_people: person {n} is not a person; nothing was installed"
            )
        if extra := sorted(set(person) - _PERSON_KEYS):
            raise AnswersRefused(
                f"sign_in.initial_people: person {n} has {', '.join(extra)}, which is not a "
                f"person's setting ({', '.join(sorted(_PERSON_KEYS))}); nothing was installed"
            )
        user, unit, roles, name = (
            person.get("user_id"),
            person.get("unit"),
            person.get("roles"),
            person.get("display_name"),
        )
        if not isinstance(user, str) or not user.strip() or any(c.isspace() for c in user):
            raise AnswersRefused(
                f"sign_in.initial_people: person {n} needs a user ID, with no spaces; nothing was "
                "installed"
            )
        if not isinstance(unit, str) or not unit.strip():
            raise AnswersRefused(
                f"sign_in.initial_people: {user} needs a unit; nothing was installed"
            )
        if not isinstance(roles, list) or not roles or not all(isinstance(r, str) for r in roles):
            raise AnswersRefused(
                f"sign_in.initial_people: {user} needs at least one role; nothing was installed"
            )
        for role in roles:
            if role not in INITIAL_ROLES:
                raise AnswersRefused(
                    f"sign_in.initial_people: {role} is not a role this release ships "
                    f"({', '.join(INITIAL_ROLES)}); nothing was installed"
                )
        if name is not None and (not isinstance(name, str) or not name.strip()):
            raise AnswersRefused(
                f"sign_in.initial_people: {user}'s display name is blank; nothing was installed"
            )
        if user in seen:
            raise AnswersRefused(
                f"sign_in.initial_people: {user} is named twice; nothing was installed"
            )
        seen.add(user)
        people.append(
            {
                "user_id": user,
                "display_name": name,
                "unit": unit.strip(),
                "roles": list(dict.fromkeys(roles)),
            }
        )
    if not any(INITIAL_ADMIN_ROLE in p["roles"] for p in people):
        raise AnswersRefused(
            "sign_in.initial_people names no administrator: give at least one (--admin <user ID>, "
            "or a person with the "
            f"{INITIAL_ADMIN_ROLE} role), or nobody could administer the deployment; nothing was "
            "installed"
        )
    return tuple(people)


def _person_flag(given: str) -> dict[str, Any]:
    """`--person "<user ID>,<unit>,<role>[;<role>…][,<display name>]"`: the display name is
    the rest of the line."""
    parts = [p.strip() for p in given.split(",", 3)]
    if len(parts) < 3 or not all(parts[:3]):
        raise AnswersRefused(
            f'--person {given!r} is not "<user ID>,<unit>,<role>[;<role>…][,<display name>]"; '
            "nothing was installed"
        )
    person: dict[str, Any] = {
        "user_id": parts[0],
        "unit": parts[1],
        "roles": [r.strip() for r in parts[2].split(";") if r.strip()],
    }
    if len(parts) == 4 and parts[3]:
        person["display_name"] = parts[3]
    return person


def people_into_answers(
    raw: Mapping[str, Any],
    *,
    admins: Iterable[str],
    persons: Iterable[str],
    people_file: Path | None,
) -> dict[str, Any]:
    """D-216: `--admin`, `--person` and `--people-file` merged into the answers'
    `sign_in.initial_people`: the answers' own first, then the file's, then `--admin`'s, then
    `--person`'s. A person named twice across them is refused when the answers are read
    (`_initial_people`). Without any flag or file, the answers are as they were."""
    admins, persons = list(admins), list(persons)
    if not admins and not persons and people_file is None:
        return dict(raw)
    from_file: list[Any] = []
    if people_file is not None:
        try:
            loaded = yaml.safe_load(people_file.expanduser().read_text(encoding="utf-8"))
        except OSError as unreadable:
            raise AnswersRefused(
                f"Could not read {people_file}: {unreadable.strerror}; nothing was installed"
            ) from None
        if isinstance(loaded, Mapping) and isinstance(loaded.get("initial_people"), list):
            loaded = loaded["initial_people"]
        if not isinstance(loaded, list):
            raise AnswersRefused(
                f"{people_file} is not a list of people (as sign_in.initial_people); nothing was "
                "installed"
            )
        from_file = loaded
    merged = dict(raw)
    sign_in = dict(merged.get("sign_in") or {})
    given = sign_in.get("initial_people") or []
    if not isinstance(given, list):
        raise AnswersRefused("sign_in.initial_people is a list of people; nothing was installed")
    sign_in["initial_people"] = [
        *given,
        *from_file,
        *(
            {"user_id": a.strip(), "unit": ADMIN_FLAG_UNIT, "roles": [INITIAL_ADMIN_ROLE]}
            for a in admins
        ),
        *(_person_flag(p) for p in persons),
    ]
    merged["sign_in"] = sign_in
    return merged


def _organisation(section: object, server: bool) -> dict[str, str]:
    """Amendment 33 decision 4: `sign_in.organisation`, the organisation's OpenID Connect provider
    brokered by Keycloak; for Small on a server of your own only. Its client secret is never an
    answer."""
    if not isinstance(section, Mapping):
        raise AnswersRefused(f"sign_in holds settings, not {section!r}")
    _known("sign_in", section, _SIGN_IN)
    if not server:
        raise AnswersRefused(
            "sign_in is for Small on a server of your own (with server:); nothing was installed"
        )
    organisation = section.get("organisation")
    if organisation is None:
        return {}
    if not isinstance(organisation, Mapping):
        raise AnswersRefused(f"sign_in.organisation holds settings, not {organisation!r}")
    if any("secret" in str(key).lower() for key in organisation):
        raise AnswersRefused(
            "the organisation's client secret is never written in the answers file: set "
            f"{ORGANISATION_SECRET_VARIABLE} in this terminal for the install (it is kept only in "
            "the deployment's own secrets file)"
        )
    _known("sign_in.organisation", organisation, _ORGANISATION)
    chosen = {
        "alias": str(organisation.get("alias") or DEFAULT_ORGANISATION_ALIAS),
        "label": str(organisation.get("label") or DEFAULT_ORGANISATION_LABEL),
    }
    for key in ("issuer", "client_id"):
        value = str(organisation.get(key) or "").strip()
        if not value:
            raise AnswersRefused(
                f"sign_in.organisation.{key} is needed: "
                + ("the provider's issuer, for example "
                   "https://login.microsoftonline.com/<tenant>/v2.0"
                   if key == "issuer" else
                   "the application (client) id the organisation registered for OspreyFlow")
            )  # fmt: skip
        chosen[key] = value
    if not chosen["issuer"].startswith("https://"):
        raise AnswersRefused(
            f"sign_in.organisation.issuer {chosen['issuer']!r} must be an https:// address"
        )
    chosen["issuer"] = chosen["issuer"].rstrip("/")
    # ADR-114 Amendment 33, "Step 33": joining by email, off unless said in so many words.
    trust = organisation.get("trust_email", False)
    if not isinstance(trust, bool):
        raise AnswersRefused(
            f"sign_in.organisation.trust_email is true or false, not {trust!r}; nothing was "
            "installed"
        )
    if trust:
        chosen["trust_email"] = "true"
    return chosen


def load_answers(
    raw: Mapping[str, Any] | Path, *, packs: Iterable[str], home: Path | None = None
) -> Answers:
    """The answers in `raw` (a mapping, or a path to `install.yaml`), checked. `packs` are the demo
    packs this checkout offers (`scripts/demo_packs.py`); `home` stands in for `~`."""
    home = home or Path.home()
    if isinstance(raw, Path):
        loaded = yaml.safe_load(raw.read_text(encoding="utf-8")) or {}
        if not isinstance(loaded, dict):
            raise AnswersRefused(f"{raw} does not hold settings")
        raw = loaded
    _known("The answers file", raw, _TOP)
    mode = raw.get("mode")
    if mode not in MODES:
        raise AnswersRefused(f"mode is one of {', '.join(MODES)}, not {mode!r}")
    sections: dict[str, Mapping[str, Any]] = {}
    for name, allowed in _SECTIONS.items():
        section = raw.get(name) or {}
        if not isinstance(section, Mapping):
            raise AnswersRefused(f"{name} holds settings, not {section!r}")
        _known(name, section, allowed)
        sections[name] = section

    config = raw.get("config")
    if config is not None and any(raw.get(name) for name in _CONFIG_SECTIONS):
        raise AnswersRefused(
            "give either config (an osprey.yaml used as it is) or components, folders and models, "
            "not both"
        )

    cloud = {
        k: str(v) for k, v in sections["cloud"].items() if k not in ("api_cidrs", "operator_cidrs")
    }
    api_cidrs: tuple[str, ...] = ()
    if "api_cidrs" in sections["cloud"]:
        if mode != "enterprise":
            raise AnswersRefused(f"cloud.api_cidrs is for the enterprise mode, not {mode}")
        api_cidrs = _api_cidrs(sections["cloud"]["api_cidrs"])
    operator_cidrs: tuple[str, ...] = ()
    if "operator_cidrs" in sections["cloud"]:
        if mode != "small":
            raise AnswersRefused(f"cloud.operator_cidrs is for the small mode, not {mode}")
        operator_cidrs = _operator_cidrs(sections["cloud"]["operator_cidrs"])
    if mode == "lite" and cloud:
        raise AnswersRefused("cloud settings are for the small and enterprise modes, not lite")
    if cloud and cloud.get("provider") not in CLOUDS:
        raise AnswersRefused(
            f"cloud provider is one of {', '.join(CLOUDS)}, not {cloud.get('provider')!r}"
        )

    external = raw.get("external") or {}
    if not isinstance(external, Mapping):
        raise AnswersRefused(f"external holds settings, not {external!r}")
    if mode == "lite" and external:
        raise AnswersRefused(
            "external services are for the small and enterprise modes, which run on a cloud's "
            "managed services; lite runs its own"
        )

    server: dict[str, Any] = {}
    if raw.get("server") is not None:
        server = _server(raw["server"], str(mode), home)
        if server.get("gpu") == "nvidia" and (raw.get("cloud") or external):
            # ADR-135 Amendment 1 decision 1, said before the general rule below.
            raise AnswersRefused(
                "server.gpu is for a server of your own; a cloud's server (cloud: or external:) is "
                "sized without a GPU. Nothing was installed"
            )
        if "operator_cidrs" in sections["cloud"]:
            raise AnswersRefused(
                "cloud.operator_cidrs opens a cloud server's media account and key vault to the "
                "operator (Small on Azure, --cloud azure); a server of your own (server:) has "
                "none, so take it out"
            )
        if raw.get("cloud"):
            raise AnswersRefused(
                "build a server with --cloud (the cloud: settings), or install onto one you have "
                "with server:, not both"
            )
        if external:
            raise AnswersRefused(
                "server: is Small on a server of your own: self-contained means every store in a "
                "container. For a cloud's managed services (external:), leave out server:"
            )
    access_token = _access_token(raw.get("sign_in"), raw.get("mode"))
    sign_in = raw.get("sign_in")
    initial_people = _initial_people(
        sign_in.get("initial_people") if isinstance(sign_in, Mapping) else None
    )
    if isinstance(sign_in, Mapping) and (access_token or "initial_people" in sign_in):
        sign_in = {
            k: v for k, v in sign_in.items() if k not in ("access_token", "initial_people")
        } or None
    organisation = _organisation(sign_in, bool(server)) if sign_in is not None else {}
    if organisation and access_token:
        raise AnswersRefused(
            "sign_in.access_token is the deployment's only sign-in: give it or "
            "sign_in.organisation, not both; nothing was installed"
        )
    admin_email = raw.get("admin_email")
    if admin_email is not None and not server:
        raise AnswersRefused(
            "admin_email is for Small on a server of your own (with server:); a cloud's is "
            "cloud.admin_email"
        )

    cluster = {k: str(v) for k, v in sections["cluster"].items()}
    if cluster and mode != "enterprise":
        raise AnswersRefused(f"cluster settings are for the enterprise mode, not {mode}")

    offered = tuple(packs)
    chosen = tuple(str(p) for p in raw.get("demo_packs") or ())
    for pack in chosen:
        if pack not in offered:
            raise AnswersRefused(
                f"there is no demo pack called {pack!r}; the packs are {', '.join(offered)}"
            )

    if raw.get("paysim_file") and "paysim" not in chosen:
        raise AnswersRefused(
            "paysim_file is the PaySim pack's file, and the paysim pack is not chosen"
        )

    starter: starters.Starter | None = None
    if raw.get("starter") is not None:
        try:
            starter = starters.parse(str(raw["starter"]))
        except starters.UnknownStarter as unknown:
            raise AnswersRefused(str(unknown)) from None
        if "demo_packs" not in raw:
            # Pre-filled: the starter's packs this checkout offers (a cyber starter on a checkout
            # without `cyber-intrusion` loads no demo case, and the install says so).
            chosen = tuple(p for p in starter.domain.demo_packs if p in offered)
    appearance = _appearance(sections["appearance"], starter)
    demo_accounts = _boolean(
        "demo_accounts",
        raw.get("demo_accounts", starter.domain.demo_accounts if starter is not None else True),
    )

    folders = sections["folders"]
    return Answers(
        mode=str(mode),
        ingest=server["ingest"]
        if "ingest" in server
        else _host_path("folders.ingest", folders["ingest"], home)
        if "ingest" in folders
        else home / "OspreyFlow" / "ingest",
        tiles=_host_path("folders.tiles", folders["tiles"], home)
        if "tiles" in folders
        else home / "OspreyFlow" / "basemap",
        local_only=_boolean("models.local_only", sections["models"].get("local_only", True)),
        demo_packs=chosen,
        paysim_file=_host_path("paysim_file", raw["paysim_file"], home)
        if raw.get("paysim_file")
        else None,
        cloud=cloud,
        config=_host_path("config", config, home) if config is not None else None,
        mail=dict(sections["mail"]),
        external=copy.deepcopy(dict(external)),
        cluster=cluster,
        api_cidrs=api_cidrs,
        operator_cidrs=operator_cidrs,
        starter=starter,
        appearance=appearance,
        demo_accounts=demo_accounts,
        case_domains=starter.domain.case_domains if starter is not None else None,
        server=server.get("network", {}),
        admin_email=str(admin_email) if admin_email is not None else None,
        backups=_backups(folders, server, cloud=bool(cloud) or bool(external), home=home),
        memory_gib=server.get("memory_gib"),
        gpu=server.get("gpu", "none"),
        organisation=organisation,
        access_token=access_token,
        initial_people=initial_people,
        grading_scheme=_grading_scheme(sections["grading"]),
        implementation_party=_implementation_party(
            sections["governance"].get("implementation_party")
        ),
        markings_profile=_markings_profile(sections["markings"].get("profile")),
        markings_mode=_markings_mode(sections["markings"])[0],
        marking_label=_markings_mode(sections["markings"])[1],
        markings_given=bool({"mode", "label"} & set(sections["markings"])),
    )


#: The schema's `components.storage.backups` default (`harness.backup.LEGACY_PLACEHOLDER`).
BACKUPS_PLACEHOLDER = "/var/lib/osprey/backups"


def _backups(
    folders: Mapping[str, Any], server: Mapping[str, Any], *, cloud: bool, home: Path
) -> Path | None:
    """ADR-114 Amendment 37 decision 1: the backups folder, `folders.backups` or Amendment 33's
    `server.backups` as the same setting, refused when both are given and differ. With neither,
    `~/OspreyFlow/backups` on this machine or a server of your own; a cloud's server is built
    elsewhere, so nothing is written for it and its own `osprey.yaml` decides."""
    named = None
    if folders.get("backups"):
        named = _host_path("folders.backups", folders["backups"], home)
    old = server.get("backups")
    if named is not None and old is not None and Path(named) != Path(old):
        raise AnswersRefused(
            f"folders.backups ({named}) and server.backups ({old}) name different folders; they "
            "are the same setting, so give one, or both naming the same folder"
        )
    chosen = named or old
    if chosen is not None and str(chosen).rstrip("/") == BACKUPS_PLACEHOLDER and not server:
        # ADR-114 Amendment 38: `ospreyflow backup` reads the placeholder as no folder named off a
        # server of your own, so a choice of it would be set aside without a word.
        raise AnswersRefused(
            f"folders.backups {BACKUPS_PLACEHOLDER} is the settings' placeholder, which a backup "
            "off a server of your own reads as no folder named; give another folder, for example "
            "~/OspreyFlow/backups"
        )
    if chosen is None and not cloud:
        chosen = home / "OspreyFlow" / "backups"
    return Path(chosen) if chosen is not None else None


def osprey_config(answers: Answers, base: Mapping[str, Any]) -> dict[str, Any]:
    """The `osprey.yaml` the answers make: the product's committed defaults (`base`) with what the
    answers decide written over them — or, when they name a `config`, that file exactly."""
    if answers.config is not None:
        loaded = yaml.safe_load(answers.config.read_text(encoding="utf-8")) or {}
        if not isinstance(loaded, dict):
            raise AnswersRefused(f"{answers.config} does not hold settings")
        if answers.appearance:
            # ADR-138: a settings file given whole still takes the look the install was asked for.
            loaded["appearance"] = {**(loaded.get("appearance") or {}), **answers.appearance}
        if answers.grading_scheme is not None:
            loaded["grading"] = {**(loaded.get("grading") or {}), "scheme": answers.grading_scheme}
        _implementation_party_into(loaded, answers)
        if answers.markings_given:
            _markings_profile_into(loaded, answers)
        return _resolution_off_for_the_packs(loaded, answers.demo_packs, own_file=answers.config)
    config = copy.deepcopy(dict(base))
    config["profile"] = PROFILES[answers.mode]
    storage = config.setdefault("components", {}).setdefault("storage", {})
    storage["ingest"] = str(answers.ingest)
    storage["tiles"] = str(answers.tiles)
    config.setdefault("models", {})["local_only"] = answers.local_only
    # No `reporting:`: Superset left the product in 0.7.6 (ADR-156) and the report sync in 0.7.7
    # (item 8.3), so a fresh install's `osprey.yaml` names neither.
    if answers.mail:
        config["mail"] = {
            "host": answers.mail.get("host"),
            "port": answers.mail.get("port", 587),
            "from_address": answers.mail.get("from"),
            "starttls": answers.mail.get("starttls", True),
            "username": answers.mail.get("username"),
        }
    if answers.external:
        config["external"] = copy.deepcopy(answers.external)
    if answers.appearance:
        # ADR-138: only what the answers say; the rest of the section stays as the base has it.
        config["appearance"] = {**(config.get("appearance") or {}), **answers.appearance}
    if answers.grading_scheme is not None:
        # ADR-143 decision 11: chosen at install; changed later only by the grading command.
        config["grading"] = {**(config.get("grading") or {}), "scheme": answers.grading_scheme}
    if answers.mode == "enterprise":
        # 05 §3b: a cluster's Conduits share ClickHouse; DuckDB would give each its own events.
        config.setdefault("components", {})["analytics_engine"] = "clickhouse"
        config["cluster"] = {**config.get("cluster", {}), **answers.cluster}
    # ADR-114 Amendment 4: every address derives from this one. Lite answers on this machine by
    # name; a cloud install at the client's own domain, over HTTPS.
    network = config.setdefault("network", {})
    if answers.mode == "lite":
        network["public_origin"] = LITE_ORIGIN
    elif answers.cloud.get("domain"):
        network["public_origin"] = f"https://{answers.cloud['domain']}"
    if answers.server:
        # ADR-114 Amendment 33: the server's address, and its own certificate's paths.
        network.update(copy.deepcopy(answers.server))
    if answers.backups is not None:
        # Amendment 37 decision 1: where `ospreyflow backup` writes, for every profile.
        storage["backups"] = str(answers.backups)
    if isinstance(answers.memory_gib, int):
        # Decision 6: a number given is written as it is; `auto` is measured by the install.
        config["resources"] = {**(config.get("resources") or {}), "memory_gib": answers.memory_gib}
    if answers.gpu == "nvidia":
        # ADR-135 Amendment 1: written only when asked for, so `none` changes nothing.
        config["resources"] = {**(config.get("resources") or {}), "gpu": "nvidia"}
    if answers.organisation:
        # Decision 4: the organisation's provider, by name and address; its secret is never here.
        governance = config.setdefault("governance", {})
        governance["organisation_sign_in"] = answers.organisation["alias"]
        governance["organisation_provider"] = {
            k: answers.organisation[k] for k in ("label", "issuer", "client_id")
        }
        if answers.organisation.get("trust_email") == "true":
            governance["organisation_provider"]["trust_email"] = True
    _implementation_party_into(config, answers)
    _markings_profile_into(config, answers)
    if answers.access_token:
        # ADR-159: as given; the schema refuses a missing or malformed setting in words.
        config["sign_in"] = {"access_token": copy.deepcopy(answers.access_token)}
    if answers.initial_people:
        # D-216: beside the sign-in they belong to; the schema checks them again at render.
        config.setdefault("sign_in", {})["initial_people"] = [
            dict(p) for p in answers.initial_people
        ]
    return _resolution_off_for_the_packs(config, answers.demo_packs, own_file=None)


def _markings_profile_into(config: dict[str, Any], answers: Answers) -> None:
    """D-217: the single marking's mode and label, written for every new install (D-175's starting
    profile is data markings', refused beside it in 0.7.6)."""
    markings = config.get("markings")
    config["markings"] = {
        **(markings if isinstance(markings, dict) else {}),
        "mode": answers.markings_mode,
        "label": answers.marking_label,
    }


def _implementation_party_into(config: dict[str, Any], answers: Answers) -> None:
    """D-159: the implementation party, written only when the answers give one, so a deployment
    that records none is written as it was."""
    if answers.implementation_party is None:
        return
    governance = config.get("governance")
    config["governance"] = {
        **(governance if isinstance(governance, dict) else {}),
        "implementation_party": answers.implementation_party,
    }


#: ADR-127 Amendment 46 (build order step 25 (c)): the demo packs that load only while post-ingest
#: resolution is off (`ospreyflow.demo.RESOLUTION_OFF_PACKS`, which refuses them while it is on).
RESOLUTION_OFF_PACKS = ("prison-intelligence",)


def _resolution_off_for_the_packs(
    config: dict[str, Any], packs: tuple[str, ...], *, own_file: Path | None
) -> dict[str, Any]:
    """An install that chooses the Prison Intelligence pack writes `components.
    post_ingest_resolution: false`, so it never turns resolution back on under the pack (and the
    pack's own refusal never stops the install's last step). Over the checkout's defaults the
    answers decide; a file of the operator's own (`config:`) that says `true` is refused in words,
    not overridden, since it is used as it is."""
    chosen = sorted(set(packs) & set(RESOLUTION_OFF_PACKS))
    if not chosen:
        return config
    components = config.setdefault("components", {})
    if not isinstance(components, dict):
        return config  # the schema names what is wrong with it
    if own_file is not None and components.get("post_ingest_resolution") is True:
        raise AnswersRefused(
            f"{own_file} sets components.post_ingest_resolution: true, and demo_packs chooses "
            f"{', '.join(chosen)}, which needs it off: a live load in the demonstration would add "
            'automatic "same as" links. Set it to false (or leave it out, and the install sets '
            f"it), or leave {', '.join(chosen)} out. Nothing was installed"
        )
    components["post_ingest_resolution"] = False
    return config
