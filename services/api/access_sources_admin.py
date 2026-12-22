"""Admin › Sign-in and access (`06_DECISIONS.md` ADR-148 Amendment 24; dfl 023 and 024): where each
person's clearance, unit and handling codes come from, and what someone with none gets.

One function for each of the three routes (`describe`, `preview`, `apply`), which the server
command (`python -m services.api.access_sources_admin`, behind `ospreyflow admin access-sources`)
calls too, so the page and the command make the same checks and write the same audit line.

A change is checked before it is written, in this order:
1. against the version read (409 `stale`);
2. each field's new source (`sources_not_editable` on Keycloak, `no_group_table`, `claim_needed`);
3. the default (`unknown_level`, `above_ceiling`, `unknown_unit`);
4. whether an enabled person holding `manage_people`, who has signed in here, could still sign in
   afterwards, with the defaults counted (`would_lock_out_administrators`).
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

from principal_auth import ClaimMapping, DefaultAccess
from schemas.admin import (
    AccessFieldSource,
    AccessGroupValue,
    AccessSources,
    AccessSourcesInput,
    AccessSourcesPreview,
    AccessUnit,
    PersonAccount,
)
from schemas.domain import Principal
from schemas.rights import Right, rights_for

from .access_sources import (
    FIELDS,
    AccessSettings,
    StaleVersion,
    default_refusals,
    effective_mapping,
)

#: The prototype's words for the lock-out (Admin › Sign-in and access, Check the change).
#: The owner's corrected prototype, 15 December 2026 (dfl 027), its provider filled in.
LOCK_OUT_WORDS = (
    "No administrator could sign in. Tick Copy each person's current value from {provider}, or "
    "set your own value in People first"
)
PROVIDER_WORDS = {True: "Microsoft Entra ID", False: "the directory"}


def lock_out_words(entra: bool) -> str:
    return LOCK_OUT_WORDS.format(provider=PROVIDER_WORDS[entra])


KEYCLOAK_LOCKED = (
    "People sign in with this service's own sign-in, so every value is set on each person's page "
    "in People"
)
#: The command line's principal, as the audit records it (`appearance_admin`'s convention).
COMMAND_LINE = "command-line:"


class AccessSourcesRefused(Exception):
    """A change refused in words: its HTTP status, its error and the words."""

    def __init__(self, status: int, error: str, detail: str, **extra: object) -> None:
        super().__init__(detail)
        self.status, self.error, self.detail, self.extra = status, error, detail, extra


class _Store(Protocol):
    async def settings(self) -> AccessSettings: ...

    async def change_settings(
        self,
        *,
        expected_version: int,
        sources: dict[str, Any] | None,
        default: DefaultAccess,
        principal: Principal,
        audit: Any,
        extra: Mapping[str, object] | None = None,
        before_write: Any = None,
    ) -> tuple[AccessSettings, AccessSettings]: ...


class _EntraPeople(Protocol):
    async def access_rows(self) -> list[dict[str, Any]]: ...

    async def copy_current(self, conn: Any, fields: Sequence[str], by: str) -> dict[str, int]: ...


class _Directory(Protocol):
    async def list_people(self) -> list[PersonAccount]: ...


class _Live(Protocol):
    install: ClaimMapping

    def invalidate(self) -> None: ...


@dataclass
class AccessContext:
    """What the three functions read: the install's mapping and the cache in force (`live`), the
    settings row, the people (Entra's table, or the directory on Keycloak), the custom roles'
    rights, the scheme, the ceiling and the declared units."""

    live: _Live
    store: _Store
    scheme: Any
    ceiling: Any
    units: list[str]
    custom_rights: Mapping[str, Iterable[Right]] = field(default_factory=dict)
    entra_people: _EntraPeople | None = None
    directory: _Directory | None = None

    @property
    def install(self) -> ClaimMapping:
        return self.live.install

    @property
    def is_entra(self) -> bool:
        return self.install.is_entra


def _field_source(mapping: ClaimMapping, name: str, entra: bool) -> AccessFieldSource:
    source = getattr(mapping, name)
    if source.administrator:
        return AccessFieldSource(source="administrator")
    if source.claim is not None:
        kind: Literal["entra_claim", "keycloak_attribute"]
        kind = "entra_claim" if entra else "keycloak_attribute"
        return AccessFieldSource(source=kind, claim=source.claim)
    table = [
        AccessGroupValue(group=group, values=value if isinstance(value, list) else [value])
        for group, value in sorted(source.groups.items())
    ]
    return AccessFieldSource(source="entra_group", group_table=table)


def levels(scheme: Any, ceiling: Any) -> list[str]:
    """The levels a default may be: the scheme's, up to the deployment's highest marking."""
    return [c for c in scheme.classification if not ceiling.above(c)]


def _view(ctx: AccessContext, held: AccessSettings) -> AccessSources:
    mapping = effective_mapping(ctx.install, held.sources)
    entra = ctx.is_entra
    return AccessSources(
        version=held.version,
        provider="entra" if entra else "keycloak",
        editable=entra,
        locked_reason=None if entra else KEYCLOAK_LOCKED,
        fields={f: _field_source(mapping, f, entra) for f in FIELDS},  # type: ignore[misc]
        default_clearance=held.default.clearance,
        default_unit=held.default.org_unit,
        levels=levels(ctx.scheme, ctx.ceiling),
        units=[AccessUnit(id=u, name=u) for u in sorted(ctx.units, key=str.casefold)],
        changed_by=held.changed_by,
        changed_at=held.changed_at,
    )


async def describe(ctx: AccessContext) -> AccessSources:
    """`GET /v1/admin/access-sources`: read fresh, never from a Conduit's cache."""
    return _view(ctx, await ctx.store.settings())


@dataclass
class _Plan:
    held: AccessSettings
    sources: dict[str, Any] | None
    default: DefaultAccess
    copy: Sequence[str]
    preview: AccessSourcesPreview
    refusal: AccessSourcesRefused | None


def _new_sources(
    ctx: AccessContext, held: AccessSettings, body: AccessSourcesInput
) -> dict[str, Any] | None:
    """The sources after the change, each as a `ClaimMapping` field's own data, or a refusal."""
    if body.fields and not ctx.is_entra:
        raise AccessSourcesRefused(422, "sources_not_editable", KEYCLOAK_LOCKED)
    chosen: dict[str, Any] = dict(held.sources or {})
    for name, choice in body.fields.items():
        install = getattr(ctx.install, name)
        if choice.source == "administrator":
            chosen[name] = {"administrator": True}
        elif choice.source == "entra_group":
            if install.groups is None:
                raise AccessSourcesRefused(
                    422, "no_group_table",
                    f"Entra ID sends no group table for {_said(name)} in this deployment: groups "
                    "stay as set at install",
                )  # fmt: skip
            chosen[name] = {"groups": dict(install.groups)}
        else:
            claim = choice.claim or install.claim
            if not claim:
                raise AccessSourcesRefused(
                    422, "claim_needed", f"Name the claim Entra ID sends {_said(name)} in"
                )
            chosen[name] = {"claim": claim}
        if chosen[name] == getattr(ctx.install, name).model_dump(exclude_defaults=True):
            del chosen[name]  # the install's own source: no override held
    try:
        effective_mapping(ctx.install, chosen)
    except ValueError as error:
        raise AccessSourcesRefused(422, "invalid_source", str(error)) from None
    return chosen or None


def _said(name: str) -> str:
    return {"clearance": "clearance", "org_unit": "unit", "handling_codes": "handling codes"}[name]


def _empty(name: str, value: Any) -> bool:
    return value is None if name == "handling_codes" else not value


async def _people_after(
    ctx: AccessContext,
    mapping: ClaimMapping,
    default: DefaultAccess,
    copy: Sequence[str],
) -> tuple[dict[str, int], dict[str, int], dict[str, int], int]:
    """(people needing, covered by the default, copied, administrators who could still sign in),
    counting the people who have signed in here and are enabled. An administrator is counted only
    on values of their own: a value from the default never makes someone a manager of people (dfl
    026; dfl 023 point 5), as `people_managers` leaves such a person out."""
    needing = dict.fromkeys(FIELDS, 0)
    covered = dict.fromkeys(FIELDS, 0)
    copied = dict.fromkeys(FIELDS, 0)
    given = {"clearance": default.clearance, "org_unit": default.org_unit, "handling_codes": None}
    administrators = 0
    people: list[tuple[list[str], dict[str, Any]]] = []
    # Entra ID's people, or the access-token type's (ADR-159), are the deployment's own store's.
    if ctx.install.holds_people:
        assert ctx.entra_people is not None
        for row in await ctx.entra_people.access_rows():
            if row["first_seen"] is None or row["disabled"] or row.get("guest_refused"):
                continue
            values: dict[str, Any] = {}
            for name in FIELDS:
                seen_column = "receivable_handling_codes" if name == "handling_codes" else name
                seen = row.get(seen_column)
                if name in copy and seen is not None:
                    copied[name] += 1
                if getattr(mapping, name).administrator:
                    admin_column = {"clearance": "admin_clearance", "org_unit": "admin_org_unit",
                                    "handling_codes": "admin_codes"}[name]  # fmt: skip
                    values[name] = (
                        seen if name in copy and seen is not None else row.get(admin_column)
                    )
                else:
                    values[name] = seen
            people.append((list(row["roles"]), values))
    else:
        assert ctx.directory is not None
        for person in await ctx.directory.list_people():
            if not person.enabled or person.system_account:
                continue
            values = {"clearance": person.clearance, "org_unit": person.org_unit,
                      "handling_codes": person.receivable_handling_codes}  # fmt: skip
            people.append((list(person.roles), values))
    for roles, values in people:
        own = True
        for name in FIELDS:
            if _empty(name, values[name]):
                own = False
                needing[name] += 1
                if given[name]:
                    covered[name] += 1
        if own and Right.MANAGE_PEOPLE in rights_for(roles, ctx.custom_rights):
            administrators += 1
    return needing, covered, copied, administrators


async def _plan(ctx: AccessContext, body: AccessSourcesInput) -> _Plan:
    held = await ctx.store.settings()
    asked = body.model_fields_set
    default = DefaultAccess(
        clearance=body.default_clearance
        if "default_clearance" in asked
        else held.default.clearance,
        org_unit=body.default_unit if "default_unit" in asked else held.default.org_unit,
    )
    refusal: AccessSourcesRefused | None = None
    sources = held.sources
    if held.version != body.expected_version:
        refusal = AccessSourcesRefused(
            409, "stale",
            "These settings were changed since you opened them: open them again to see the change",
            version=held.version,
        )  # fmt: skip
    if refusal is None:
        try:
            sources = _new_sources(ctx, held, body)
        except AccessSourcesRefused as refused:
            refusal = refused
    if refusal is None:
        unit = default.org_unit
        declared = None if unit is None else unit.casefold() in {u.casefold() for u in ctx.units}
        problems = default_refusals(default, ctx.scheme, ctx.ceiling, unit_declared=declared)
        if problems:
            refusal = AccessSourcesRefused(422, problems[0].error, problems[0].detail)
    before = effective_mapping(ctx.install, held.sources)
    after = effective_mapping(ctx.install, sources) if refusal is None else before
    switched = [
        f
        for f in body.fields
        if getattr(after, f).administrator and not getattr(before, f).administrator
    ]
    if refusal is None and (stray := [f for f in body.copy_from_entra if f not in switched]):
        refusal = AccessSourcesRefused(
            422, "copy_not_switching",
            "Only a value being switched to Set in this service can be copied: "
            f"{_said(stray[0])} is not",
        )  # fmt: skip
    copy = [f for f in switched if f in body.copy_from_entra]
    needing, covered, copied, administrators = await _people_after(ctx, after, default, copy)
    if refusal is None and administrators == 0:
        refusal = AccessSourcesRefused(
            422, "would_lock_out_administrators", lock_out_words(ctx.is_entra)
        )
    preview = AccessSourcesPreview(
        people_needing=needing,  # type: ignore[arg-type]
        covered_by_default=covered,  # type: ignore[arg-type]
        copied=copied,  # type: ignore[arg-type]
        administrators_who_could_still_sign_in=administrators,
        refused=None if refusal is None else refusal.detail,
        refused_error=None if refusal is None else refusal.error,
    )
    return _Plan(held, sources, default, copy, preview, refusal)


async def preview(ctx: AccessContext, body: AccessSourcesInput) -> AccessSourcesPreview:
    """`POST /v1/admin/access-sources/preview`: what the change would do; writes nothing."""
    return (await _plan(ctx, body)).preview


async def apply(
    ctx: AccessContext, body: AccessSourcesInput, principal: Principal, audit: Any
) -> AccessSources:
    """`PUT /v1/admin/access-sources`: the change, checked, written against the version read and
    audited (`set_access_sources`) in one transaction, with any copy of current values; this
    Conduit reads the sources again at once, the others within `SOURCES_TTL_SECONDS`."""
    plan = await _plan(ctx, body)
    if plan.refusal is not None:
        raise plan.refusal
    copied: dict[str, int] = {}

    async def copy(conn: Any) -> None:
        if plan.copy:
            assert ctx.entra_people is not None
            copied.update(await ctx.entra_people.copy_current(conn, plan.copy, principal.id))

    try:
        _before, after = await ctx.store.change_settings(
            expected_version=body.expected_version,
            sources=plan.sources,
            default=plan.default,
            principal=principal,
            audit=audit,
            extra={"copied": copied} if plan.copy else None,
            before_write=copy,
        )
    except StaleVersion as stale:
        raise AccessSourcesRefused(
            409, "stale",
            "These settings were changed since you opened them: open them again to see the change",
            version=stale.current,
        ) from None  # fmt: skip
    ctx.live.invalidate()
    return _view(ctx, after)


# --- the server command (`ospreyflow admin access-sources`) -------------------------------------


def command_input(args: argparse.Namespace, version: int) -> AccessSourcesInput:
    """The command's arguments as the route's body, against the version just read."""
    body: dict[str, Any] = {"expected_version": version}
    if args.copy_from_entra and args.field:
        body["copy_from_entra"] = [args.field]
    if args.field:
        choice: dict[str, Any] = {"source": args.source}
        if args.claim:
            choice["claim"] = args.claim
        body["fields"] = {args.field: choice}
    if args.clear_defaults:
        body["default_clearance"], body["default_unit"] = None, None
    if args.default_clearance is not None:
        body["default_clearance"] = args.default_clearance or None
    if args.default_unit is not None:
        body["default_unit"] = args.default_unit or None
    return AccessSourcesInput.model_validate(body)


def parser() -> argparse.ArgumentParser:
    found = argparse.ArgumentParser(prog="python -m services.api.access_sources_admin")
    verbs = found.add_subparsers(dest="verb", required=True)
    verbs.add_parser("show", help="where each value comes from, and the defaults")
    put = verbs.add_parser("set", help="change a field's source or the defaults")
    put.add_argument("--by", required=True, help="who is making the change, for the audit")
    put.add_argument("--field", choices=FIELDS)
    put.add_argument("--source", choices=("administrator", "entra_claim", "entra_group"))
    put.add_argument("--claim")
    put.add_argument("--copy-from-entra", action="store_true")
    put.add_argument("--default-clearance")
    put.add_argument("--default-unit")
    put.add_argument("--clear-defaults", action="store_true")
    return found


def command_principal(by: str) -> Principal:
    """The command line's principal, as the audit records it: no clearance, no roles."""
    return Principal(id=f"{COMMAND_LINE}{by}", clearance="", org_unit="", roles=[],
                     receivable_handling_codes=[])  # fmt: skip


async def run_command(ctx: AccessContext, argv: Sequence[str], audit: Any) -> tuple[int, str]:
    """The command's exit status and what it prints: the settings as JSON, or the refusal's
    words. The same `describe` and `apply` as the routes."""
    args = parser().parse_args(argv)
    if args.verb == "show":
        return 0, (await describe(ctx)).model_dump_json(indent=2)
    if bool(args.field) != bool(args.source):
        return 2, "--field and --source are given together"
    held = await ctx.store.settings()
    try:
        body = command_input(args, held.version)
        done = await apply(ctx, body, command_principal(args.by), audit)
    except AccessSourcesRefused as refused:
        return 1, f"refused ({refused.error}): {refused.detail}"
    return 0, done.model_dump_json(indent=2)


async def _context_from_environment() -> tuple[AccessContext, Any, list[Any]]:
    """The deployment's own stores, as the Conduit opens them (inside the api container)."""
    import os

    from services.api.access_sources import AccessSourcesStore, LiveSources
    from services.api.audit import AuditWriter
    from services.api.config import ApiConfig
    from services.api.custom_roles import CustomRoleStore
    from services.api.entra_people import EntraPeopleStore
    from services.api.identity_admin import IdentityAdmin
    from services.api.org_units import OrgUnitStore
    from services.ingest.ceiling import DeploymentCeiling

    from ontology.handling import load_uk_le_scheme

    config = ApiConfig.from_env()
    scheme = load_uk_le_scheme()
    install = ClaimMapping.from_env()
    store = await AccessSourcesStore.connect(config.postgres.dsn)
    units = await OrgUnitStore.connect(config.postgres.dsn)
    roles = await CustomRoleStore.connect(config.postgres.dsn)
    audit = await AuditWriter.connect(config.postgres.dsn)
    opened: list[Any] = [store, units, roles, audit]
    people = None
    directory: Any = None
    if install.holds_people and install.people_namespace:
        people = await EntraPeopleStore.connect(config.postgres.dsn, install.people_namespace)
        opened.append(people)
    else:
        directory = IdentityAdmin(
            config,
            by_email=os.environ.get("OSPREY_SIGN_IN_EMAIL", "").lower() == "true",
            organisation=os.environ.get("OSPREY_ORGANISATION_SIGN_IN") or None,
        )
        opened.append(directory)
    ctx = AccessContext(
        live=LiveSources(install, store), store=store, scheme=scheme,
        ceiling=DeploymentCeiling.from_env(scheme), units=await units.names(),
        custom_rights=await roles.current_rights(), entra_people=people, directory=directory,
    )  # fmt: skip
    return ctx, audit, opened


def main(argv: Sequence[str] | None = None) -> int:
    async def run() -> int:
        ctx, audit, opened = await _context_from_environment()
        try:
            asked = list(argv if argv is not None else sys.argv[1:])
            status, said = await run_command(ctx, asked, audit)
        finally:
            for each in opened:
                closing = getattr(each, "close", None) or getattr(each, "aclose", None)
                if closing is not None:
                    await closing()
        print(said, file=sys.stdout if status == 0 else sys.stderr)
        return status

    return asyncio.run(run())


if __name__ == "__main__":
    sys.exit(main())

__all__ = ["AccessContext", "AccessSourcesRefused", "apply", "describe", "preview"]
