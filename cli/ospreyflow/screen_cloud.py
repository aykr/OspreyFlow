"""The cloud routes' plan screen and waits (0.7.7 INS-2 parts 6 and 7; the drawings "The plan",
"Installing: the address" and "Installing: the server", D-393).

**The plan** (`plan_lines`). Every count comes from OpenTofu's own plan: `tofu show -json` on the
saved plan file (`plan_counts`), never from fixed words. Each resource the plan makes is counted in
the drawing's kinds (servers, clusters, databases, file stores, caches, search, secret stores,
backups); anything else is counted as the other parts, so the total is never cut. A line says only
what the plan's own values show (an encrypted disk, a private database); what the plan does not
know yet is left unsaid. What is open to the internet is read from the plan's ingress rules. A plan
that would change, replace or remove what is there says so apart; one with nothing to do says that.
No price is shown or guessed. "Stop here. Make nothing" is the choice already selected.

**The waits** (`wait_text`, `address_lines`). The time so far and the limit the code already has
(`cloud.DNS_WAIT_SECONDS`, `cloud.SERVER_WAIT_SECONDS`), and while waiting for the address, the
records to make. A second run of the same command is not promised to find the first one's server
(seat 1's `058_cloud_second_run.md`), so the address screen does not say it can be closed and run
again.

Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

import textwrap
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

#: The drawing's kinds, in its order, by the resource types that are one of each (both clouds).
KINDS: tuple[tuple[str, str, str, frozenset[str]], ...] = (
    ("server", "server", "servers",
     frozenset({"aws_instance", "azurerm_linux_virtual_machine"})),
    ("cluster", "cluster", "clusters",
     frozenset({"aws_eks_cluster", "azurerm_kubernetes_cluster"})),
    ("node_group", "node group", "node groups",
     frozenset({"aws_eks_node_group", "azurerm_kubernetes_cluster_node_pool"})),
    ("database", "database", "databases",
     frozenset({"aws_db_instance", "azurerm_postgresql_flexible_server"})),
    ("file_store", "file store", "file stores",
     frozenset({"aws_s3_bucket", "azurerm_storage_container", "aws_efs_file_system"})),
    ("cache", "cache", "caches",
     frozenset({"aws_elasticache_replication_group", "azurerm_redis_cache"})),
    ("search", "search service", "search services", frozenset({"aws_opensearch_domain"})),
    ("secret_store", "secret store", "secret stores",
     frozenset({"aws_secretsmanager_secret", "azurerm_key_vault"})),
    ("backup", "backup vault", "backup vaults",
     frozenset({"aws_backup_vault", "azurerm_recovery_services_vault"})),
)  # fmt: skip
#: The kinds the drawing gives a line each; the others are named in the other parts' line.
LINE_KINDS = frozenset({"server", "cluster", "database", "file_store"})
#: The modules' sizes and their memory (`deploy/opentofu/*/variables.tf`, the drawing's
#: "32, 64 or 128 GB"): read from the plan's own `size` variable.
MEMORY_GB = {"small": 32, "medium": 64, "large": 128}
CLOUD_NAMES = {"aws": "AWS", "azure": "Azure"}
#: The plan screen's choices, and the one already selected (INS-2 point 6).
CHOICES = ("Show the full plan", "Stop here. Make nothing", "Make it")
SELECTED = 1
_ANYWHERE = {"0.0.0.0/0", "*", "Internet", "Any"}


@dataclass
class PlanCounts:
    """What a plan would do, counted from its `resource_changes`."""

    made: dict[str, int] = field(default_factory=dict)
    other_made: int = 0
    changed: int = 0
    replaced: int = 0
    removed: int = 0
    #: Each kind's descriptions, as the plan's own values show them.
    said: dict[str, list[str]] = field(default_factory=dict)
    #: Ports open to the internet, from the plan's ingress rules.
    open_ports: list[str] = field(default_factory=list)

    @property
    def nothing_to_do(self) -> bool:
        return not (self.made or self.other_made or self.changed or self.replaced or self.removed)


def _kind_of(resource_type: str) -> str | None:
    return next((key for key, _, _, types in KINDS if resource_type in types), None)


def _first(value: Any) -> Mapping[str, Any]:
    """A nested block as OpenTofu's JSON gives it: a list of one mapping."""
    if isinstance(value, list) and value and isinstance(value[0], Mapping):
        return value[0]
    return value if isinstance(value, Mapping) else {}


def _port_text(low: Any, high: Any) -> str:
    return str(low) if low == high else f"{low} to {high}"


def _open_ports(resource_type: str, after: Mapping[str, Any]) -> list[str]:
    if resource_type == "aws_vpc_security_group_ingress_rule":
        if after.get("cidr_ipv4") in _ANYWHERE or after.get("cidr_ipv6") == "::/0":
            if after.get("ip_protocol") == "-1":
                return ["every port"]
            return [_port_text(after.get("from_port"), after.get("to_port"))]
    if resource_type == "azurerm_network_security_rule":
        inbound = after.get("direction") == "Inbound" and after.get("access") == "Allow"
        if inbound and after.get("source_address_prefix") in _ANYWHERE:
            ranges = after.get("destination_port_ranges") or [after.get("destination_port_range")]
            return ["every port" if r == "*" else str(r) for r in ranges if r]
    return []


def _described(resource_type: str, after: Mapping[str, Any], size: str | None) -> list[str]:
    """What the plan's own values say of one resource, in the drawing's words; nothing it does not
    know."""
    said: list[str] = []
    if resource_type in ("aws_instance", "azurerm_linux_virtual_machine") and size in MEMORY_GB:
        said.append(f"{MEMORY_GB[size]} GB")
    if resource_type == "aws_instance" and _first(after.get("root_block_device")).get("encrypted"):
        said.append("encrypted disk")
    if resource_type == "azurerm_linux_virtual_machine" and after.get("encryption_at_host_enabled"):
        said.append("encrypted disk")
    if resource_type == "aws_db_instance":
        if after.get("publicly_accessible") is False:
            said.append("private")
        if after.get("storage_encrypted"):
            said.append("encrypted")
        if (after.get("backup_retention_period") or 0) > 0:
            said.append("daily backups")
    if resource_type == "azurerm_postgresql_flexible_server":
        if after.get("public_network_access_enabled") is False:
            said.append("private")
        if (after.get("backup_retention_days") or 0) > 0:
            said.append("daily backups")
    if (
        resource_type == "azurerm_storage_container"
        and after.get("container_access_type") == "private"
    ):
        said.append("private")
    if resource_type == "aws_efs_file_system" and after.get("encrypted"):
        said.append("encrypted")
    return said


def plan_counts(plan: Mapping[str, Any]) -> PlanCounts:
    """`tofu show -json <plan file>`'s counts: what is made, changed, replaced and removed."""
    counts = PlanCounts()
    size = (plan.get("variables") or {}).get("size", {}).get("value")
    made_of = _made_by_type(plan)
    # An S3 bucket's privacy and encryption are blocks of their own, which name the bucket by an id
    # the plan does not know yet: every bucket is said to be private (or encrypted) only when the
    # plan makes at least as many such blocks as buckets, each closing all four ways in.
    buckets = len(made_of.get("aws_s3_bucket", []))
    closed = [b for b in made_of.get("aws_s3_bucket_public_access_block", []) if _closes_all(b)]
    buckets_private = buckets > 0 and len(closed) >= buckets
    buckets_encrypted = (
        buckets > 0
        and len(made_of.get("aws_s3_bucket_server_side_encryption_configuration", [])) >= buckets
    )
    for change in plan.get("resource_changes") or []:
        if change.get("mode", "managed") != "managed":
            continue
        actions = list((change.get("change") or {}).get("actions") or [])
        after = (change.get("change") or {}).get("after") or {}
        kind = _kind_of(str(change.get("type")))
        if actions == ["no-op"] or actions == ["read"]:
            continue
        if "delete" in actions and "create" in actions:
            counts.replaced += 1
            continue
        if actions == ["update"]:
            counts.changed += 1
            continue
        if actions == ["delete"]:
            counts.removed += 1
            continue
        if actions != ["create"]:
            continue
        for port in _open_ports(str(change.get("type")), after):
            if port not in counts.open_ports:
                counts.open_ports.append(port)
        if kind is None:
            counts.other_made += 1
            continue
        counts.made[kind] = counts.made.get(kind, 0) + 1
        said = _described(str(change.get("type")), after, size)
        if change.get("type") == "aws_s3_bucket":
            said += ["private"] * buckets_private + ["encrypted"] * buckets_encrypted
        # A kind is said to be what every one of its resources is, never what one of them is.
        if kind in counts.said:
            counts.said[kind] = [word for word in counts.said[kind] if word in said]
        else:
            counts.said[kind] = said
    if (
        counts.made.get("server")
        and _ingress_known(plan)
        and not {"22", "every port"} & set(counts.open_ports)
    ):
        counts.said["server"] = [*counts.said.get("server", []), "no SSH"]
    return counts


def _ingress_known(plan: Mapping[str, Any]) -> bool:
    """Whether the plan makes the rules that say what reaches its servers from the internet."""
    return any(
        rc.get("type") in ("aws_vpc_security_group_ingress_rule", "azurerm_network_security_rule")
        for rc in plan.get("resource_changes") or []
    )


def _made_by_type(plan: Mapping[str, Any]) -> dict[str, list[Mapping[str, Any]]]:
    """Each resource the plan makes (`create` alone), its planned values by its type."""
    made: dict[str, list[Mapping[str, Any]]] = {}
    for rc in plan.get("resource_changes") or []:
        change = rc.get("change") or {}
        if rc.get("mode", "managed") == "managed" and list(change.get("actions") or []) == [
            "create"
        ]:
            made.setdefault(str(rc.get("type")), []).append(change.get("after") or {})
    return made


def _closes_all(block: Mapping[str, Any]) -> bool:
    return all(
        block.get(key) is True
        for key in (
            "block_public_acls",
            "block_public_policy",
            "ignore_public_acls",
            "restrict_public_buckets",
        )
    )


def _ports_sentence(ports: Sequence[str]) -> str:
    if not ports:
        return "Open to the internet: nothing in this plan"
    if "every port" in ports:
        return "Open to the internet: every port"
    if len(ports) == 1:
        return f"Open to the internet: port {ports[0]} only"
    listed = ", ".join(ports[:-1]) + f" and {ports[-1]}"
    return f"Open to the internet: ports {listed} only"


def plan_lines(
    plan: Mapping[str, Any], cloud: str, *, selected: int = SELECTED, indent: str = "  "
) -> list[str]:
    """The plan screen's body (the drawing "The plan"), from `tofu show -json`'s plan."""
    counts = plan_counts(plan)
    name = CLOUD_NAMES.get(cloud, cloud)
    lines: list[str] = []
    if counts.nothing_to_do:
        lines += [f"{indent}Nothing would be made or changed: your {name} account already",
                  f"{indent}holds what this plan describes.", ""]  # fmt: skip
    else:
        lines += [f"{indent}This will be made in your {name} account, and it costs money",
                  f"{indent}for as long as it exists", ""]  # fmt: skip
        named: list[str] = []
        others = counts.other_made
        for key, one, many, _ in KINDS:
            n = counts.made.get(key, 0)
            if not n:
                continue
            label = f"{n} {one if n == 1 else many}"
            if key in LINE_KINDS:
                said = ", ".join(counts.said.get(key, []))
                lines.append(f"{indent}  {label:<18}{said}".rstrip())
            else:
                # The drawing's own kinds have a line each; the rest are named among the other
                # parts, with their counts, so the screen keeps to 24 lines and nothing is cut.
                named.append(label)
                others += n
        if others:
            sentence = f"and {others} other parts: " + ", ".join(
                [*named, "network, access and records"]
            )
            lines += textwrap.wrap(
                sentence, width=78, initial_indent=f"{indent}  ", subsequent_indent=f"{indent}    "
            )
        lines.append(f"{indent}  {_ports_sentence(counts.open_ports)}")
        moved = [
            (counts.changed, "changed"), (counts.replaced, "replaced, made again from new"),
            (counts.removed, "removed"),
        ]  # fmt: skip
        for n, what in moved:
            if n:
                lines.append(f"{indent}  {n} already there will be {what}")
        lines += ["", f"{indent}Your account's own price page gives the cost.", ""]
    for number, choice in enumerate(CHOICES):
        lines.append(f"{indent}{'>' if number == selected else ' '} {choice}")
    return lines


#: The plan screen's keys (the drawing: "Up and Down choose   Enter  confirm").
PLAN_KEYS = "Up and Down choose   Enter  confirm"
#: The plan screen's words when OpenTofu's plan could not be read as counts: its own text is there.
NOT_COUNTED = (
    "OpenTofu made a plan, but it could not be counted here.",
    "Show the full plan to read it before you choose.",
)


def plan_screen_lines(
    plan: Mapping[str, Any] | None, cloud: str, *, cursor: int = SELECTED, blocks: bool = True
) -> list[str]:
    """The whole plan screen as drawn (D-393, "The plan"): the top lines, the plan's counts and the
    three choices with the cursor, the rule and the keys."""
    from . import screen_top

    if plan is None:
        body = [f"  {line}" for line in NOT_COUNTED]
        body += ["", *(f"  {'>' if n == cursor else ' '} {c}" for n, c in enumerate(CHOICES))]
    else:
        body = plan_lines(plan, cloud, selected=cursor)
    return [
        *screen_top.top_lines("plan", blocks=blocks),
        "",
        *body,
        "",
        screen_top.rule(blocks),
        f"  {PLAN_KEYS}",
    ]


# ---- The waits (INS-2 point 7) ------------------------------------------------------------------


def _minutes(seconds: float) -> str:
    whole = int(seconds // 60)
    return "under a minute" if whole < 1 else f"{whole} min"


def _limit(seconds: int) -> str:
    if seconds % 3600 == 0:
        hours = seconds // 3600
        return f"{hours} hour" if hours == 1 else f"{hours} hours"
    return f"{seconds // 60} min"


def wait_text(doing: str, elapsed: float, limit: int) -> str:
    """A waiting row's words: the time so far and the limit the code has ("waiting 4 min, up to
    1 hour"; "working 9 min, up to 45 min")."""
    return f"{doing} {_minutes(elapsed)}, up to {_limit(limit)}"


def address_lines(
    domain: str, address: str, names: Iterable[str] = (), indent: str = "  "
) -> list[str]:
    """While waiting for the address: the records to make, and who makes them (the drawing
    "Installing: the address"). `names` are the names besides `domain` (its identity name)."""
    every = [domain, *names]
    zone = domain.split(".", 1)[1] if "." in domain else domain
    width = max(len(n) for n in every)
    return [
        f"{indent}Ask whoever runs {zone} to add these records:",
        "",
        *(f"{indent}  {n.ljust(width)}   {address}" for n in every),
        "",
        f"{indent}This carries on by itself as soon as they work.",
    ]


def wait_lines(
    doing: str,
    elapsed: float,
    limit: int,
    *,
    domain: str | None = None,
    address: str | None = None,
    names: Iterable[str] = (),
) -> tuple[str, list[str]]:
    """A wait as the screen draws it (the name seat 3's `install_routes` gives): its row's words
    (the time so far and the limit), and below the rows, while waiting for the address, the
    records to make."""
    below = address_lines(domain, address, names) if domain and address else []
    return wait_text(doing, elapsed, limit), below
