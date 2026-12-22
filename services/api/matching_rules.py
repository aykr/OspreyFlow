"""A dataset's probable-match rules, kept (0.7.6 item P.B; `06_DECISIONS.md` ADR-021 Amendment 1).

Per dataset and entity type, versioned: each save is a new version, kept whole with who set it,
when and why; the latest is read, and a revert is a new version. None stored is the ontology's own
`resolution` block (version 0). An edit chooses only among the closed registry's functions
(`packages/ontology/resolution_functions.py`) and the type's own properties: never an expression
(rule 8), refused in words otherwise (`RulesRefused`). **The type's own properties are the
dataset's** (ADR-021 Amendment 3, hand-off 011): the deployment's, with each property the
dataset's live domain model adds to the type (`with_model_properties`), so one dataset may compare
what its own model holds and no other dataset may. The deployment's ontology is never changed by it.

**Access is the store's too (rule 3), not only the route's.** A read needs Edit domain model
(`edit_target_model`) and a write Edit matching rules (`edit_matching_rules`), each judged here;
the dataset must be one the person reaches, in the read's own `WHERE` and the insert's own
`SELECT`. Another dataset, or a person without the right, is `MatchingRulesNotFoundError`, as a
dataset that does not exist. The resolution engine's own read (`stored_for_type`) is the Conduit's
work, answered to no person.

The in-memory store answers as the Postgres one, refusals included (rule 15).
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Protocol

import asyncpg

from ontology.errors import OntologyError
from ontology.resolution_functions import (
    BLOCKING_FUNCTIONS,
    COMPARISON_FUNCTIONS,
    parse_resolution_function,
    validate_resolution_config,
)
from schemas.dataset_model import TargetModel
from schemas.domain import EntityTypeDef, OntologySchema, Principal, PropertyDef, PropertyType
from schemas.matching_rules import (
    ProbableMatchRules,
    ProbableMatchRulesInput,
    ProbableMatchRulesList,
    TrainedField,
    TrainedVersion,
)
from schemas.rights import Right, rights_for


class MatchingRulesNotFoundError(Exception):
    """Not a dataset the person reaches, or not their right: answered as none."""


class RulesRefused(ValueError):
    """An edit that is not the registry's functions over the type's own properties, in words."""


@dataclass(frozen=True)
class StoredRules:
    """A dataset's rules for one type, as the engine applies them, and its published trained
    weights where it has some (0.7.6 item P.C), which were trained with these rules."""

    dataset_id: str
    version: int
    blocking: tuple[str, ...]
    comparisons: tuple[str, ...]
    trained_version: int | None = None
    trained_model: dict[str, Any] | None = field(default=None, compare=False)


class TrainingNotFoundError(Exception):
    """No such trained version the person may see."""


class SamePersonError(Exception):
    """The owner's Q3: the person who trained a version never publishes it."""


class NotPublishableError(Exception):
    """The version is the one published already."""


def library_name() -> str:
    """The matching library and its version, as the screens name it (the owner's word of 18
    December 2026)."""
    from importlib.metadata import version

    return f"Splink {version('splink')}"


def with_model_properties(ontology: OntologySchema, live: TargetModel | None) -> OntologySchema:
    """ADR-021 Amendment 3 (hand-off 011): the ontology a dataset's probable-match rules are checked
    and trained against. The deployment's, with each property the dataset's live model adds to one
    of its types, in force (never a retired one), as that type's property of its value type (text
    where the model gives none). A name the type already holds is left as it is. A copy: the
    deployment's own ontology, and every other dataset's, are unchanged. No live model, the
    deployment's as it is."""
    if live is None:
        return ontology
    added: dict[str, list[PropertyDef]] = {}
    for extension in live.extensions:
        if extension.kind == "property" and extension.retired_in is None and extension.on_type:
            added.setdefault(extension.on_type, []).append(
                PropertyDef(
                    name=extension.name,
                    type=extension.value_type or PropertyType.STRING,
                    indexed=extension.indexed,
                )
            )
    if not added:
        return ontology
    types = []
    for entity_type in ontology.entity_types:
        held = {p.name for p in entity_type.properties}
        more = [p for p in added.get(entity_type.name, []) if p.name not in held]
        types.append(
            entity_type.model_copy(update={"properties": [*entity_type.properties, *more]})
            if more
            else entity_type
        )
    return ontology.model_copy(update={"entity_types": types})


def resolvable_types(ontology: OntologySchema) -> list[EntityTypeDef]:
    return [t for t in ontology.entity_types if t.resolution is not None]


def checked_rules(entity_type: EntityTypeDef, rules: ProbableMatchRulesInput) -> None:
    """The registry's functions, the right number of arguments, and only the type's own properties:
    refused in words otherwise."""
    try:
        validate_resolution_config(entity_type.name, list(rules.blocking), list(rules.comparisons))
        owned = {p.name for p in entity_type.properties}
        for expr in [*rules.blocking, *rules.comparisons]:
            for arg in parse_resolution_function(expr).args:
                if arg not in owned:
                    raise RulesRefused(
                        f"{expr} names {arg}, which is not a property of {entity_type.name}."
                    )
    except OntologyError as refused:
        raise RulesRefused(str(refused)) from refused


def _may(dataset_id: str, principal: Principal, right: Right) -> bool:
    if right not in rights_for(principal.roles):
        return False
    return principal.datasets is None or dataset_id in principal.datasets


def _default(dataset_id: str, entity_type: EntityTypeDef) -> ProbableMatchRules:
    assert entity_type.resolution is not None
    return ProbableMatchRules(
        dataset_id=dataset_id,
        entity_type=entity_type.name,
        blocking=list(entity_type.resolution.blocking),
        comparisons=list(entity_type.resolution.comparisons),
        library=library_name(),
    )


def _listed(
    dataset_id: str, ontology: OntologySchema, stored: dict[str, ProbableMatchRules]
) -> ProbableMatchRulesList:
    return ProbableMatchRulesList(
        rules=[stored.get(t.name) or _default(dataset_id, t) for t in resolvable_types(ontology)],
        blocking_functions=sorted(BLOCKING_FUNCTIONS),
        comparison_functions=sorted(COMPARISON_FUNCTIONS),
        library=library_name(),
    )


def _type_of(ontology: OntologySchema, name: str) -> EntityTypeDef:
    found = ontology.entity_type(name)
    if found is None or found.resolution is None:
        raise RulesRefused(f"{name} has no probable matches to set rules for.")
    return found


def _trained_version(
    dataset_id: str, entity_type: str, version: int, trained: TrainedRecord, by: str
) -> TrainedVersion:
    return TrainedVersion(
        dataset_id=dataset_id, entity_type=entity_type, version=version, status="trained",
        records=trained.records, pairs=trained.pairs, prior=trained.prior,
        fields=list(trained.fields), blocking=list(trained.blocking),
        comparisons=list(trained.comparisons), trained_by=by, trained_at=datetime.now(UTC),
        library=library_name(),
    )  # fmt: skip


class MatchingRulesStore(Protocol):
    async def read(
        self, dataset_id: str, principal: Principal, ontology: OntologySchema
    ) -> ProbableMatchRulesList: ...

    async def write(
        self,
        dataset_id: str,
        entity_type: str,
        rules: ProbableMatchRulesInput,
        principal: Principal,
        ontology: OntologySchema,
    ) -> ProbableMatchRules: ...

    async def stored_for_type(self, entity_type: str) -> list[StoredRules]: ...

    async def add_trained(
        self, dataset_id: str, entity_type: str, trained: TrainedRecord, principal: Principal
    ) -> TrainedVersion: ...

    async def trained_versions(
        self, dataset_id: str, entity_type: str, principal: Principal
    ) -> list[TrainedVersion]: ...

    async def trained_model(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> tuple[TrainedVersion, dict[str, Any]]: ...

    async def publish(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> TrainedVersion: ...

    async def last_published(self, dataset_ids: Sequence[str]) -> datetime | None: ...


@dataclass(frozen=True)
class TrainedRecord:
    """What a training made, for the store (`services/resolve/training.Trained`, with its rules)."""

    model: dict[str, Any]
    records: int
    pairs: int
    prior: float
    fields: list[TrainedField]
    blocking: list[str]
    comparisons: list[str]


def _may_read_training(dataset_id: str, principal: Principal) -> bool:
    """The floor and the versions are shown to the data engineer and the admin (Q1): Edit domain
    model or Edit matching rules."""
    return _may(dataset_id, principal, Right.EDIT_TARGET_MODEL) or _may(
        dataset_id, principal, Right.EDIT_MATCHING_RULES
    )


class InMemoryMatchingRulesStore:
    def __init__(self) -> None:
        self._versions: dict[tuple[str, str], list[ProbableMatchRules]] = {}
        self._trained: dict[tuple[str, str], list[tuple[TrainedVersion, dict[str, Any]]]] = {}

    async def read(
        self, dataset_id: str, principal: Principal, ontology: OntologySchema
    ) -> ProbableMatchRulesList:
        if not _may(dataset_id, principal, Right.EDIT_TARGET_MODEL):
            raise MatchingRulesNotFoundError(dataset_id)
        stored = {t: v[-1] for (d, t), v in self._versions.items() if d == dataset_id and v}
        return _listed(dataset_id, ontology, stored)

    async def write(
        self,
        dataset_id: str,
        entity_type: str,
        rules: ProbableMatchRulesInput,
        principal: Principal,
        ontology: OntologySchema,
    ) -> ProbableMatchRules:
        if not _may(dataset_id, principal, Right.EDIT_MATCHING_RULES):
            raise MatchingRulesNotFoundError(dataset_id)
        checked_rules(_type_of(ontology, entity_type), rules)
        kept = self._versions.setdefault((dataset_id, entity_type), [])
        made = ProbableMatchRules(
            dataset_id=dataset_id, entity_type=entity_type, blocking=list(rules.blocking),
            comparisons=list(rules.comparisons), version=len(kept) + 1, set_by=principal.id,
            set_at=datetime.now(UTC), reason=rules.reason, library=library_name(),
        )  # fmt: skip
        kept.append(made)
        return made

    async def stored_for_type(self, entity_type: str) -> list[StoredRules]:
        found = {
            d: StoredRules(d, v[-1].version, tuple(v[-1].blocking), tuple(v[-1].comparisons))
            for (d, t), v in sorted(self._versions.items())
            if t == entity_type and v
        }
        for (d, t), kept in sorted(self._trained.items()):
            live = [(v, m) for v, m in kept if v.status == "published"]
            if t == entity_type and live:
                version, model = live[-1]
                rules = found.get(d)
                found[d] = StoredRules(
                    d, rules.version if rules else 0, tuple(version.blocking),
                    tuple(version.comparisons), version.version, model,
                )  # fmt: skip
        return [found[d] for d in sorted(found)]

    async def add_trained(
        self, dataset_id: str, entity_type: str, trained: TrainedRecord, principal: Principal
    ) -> TrainedVersion:
        if not _may(dataset_id, principal, Right.EDIT_MATCHING_RULES):
            raise MatchingRulesNotFoundError(dataset_id)
        kept = self._trained.setdefault((dataset_id, entity_type), [])
        made = _trained_version(dataset_id, entity_type, len(kept) + 1, trained, principal.id)
        kept.append((made, trained.model))
        return made

    async def trained_versions(
        self, dataset_id: str, entity_type: str, principal: Principal
    ) -> list[TrainedVersion]:
        if not _may_read_training(dataset_id, principal):
            raise MatchingRulesNotFoundError(dataset_id)
        return [v for v, _ in self._trained.get((dataset_id, entity_type), [])]

    async def trained_model(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> tuple[TrainedVersion, dict[str, Any]]:
        if not _may(dataset_id, principal, Right.EDIT_MATCHING_RULES):
            raise MatchingRulesNotFoundError(dataset_id)
        for v, model in self._trained.get((dataset_id, entity_type), []):
            if v.version == version:
                return v, model
        raise TrainingNotFoundError(version)

    async def publish(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> TrainedVersion:
        found, _ = await self.trained_model(dataset_id, entity_type, version, principal)
        if found.trained_by == principal.id:
            raise SamePersonError(version)
        if found.status == "published":
            raise NotPublishableError(version)
        now = datetime.now(UTC)
        kept = self._trained[(dataset_id, entity_type)]
        for i, (v, model) in enumerate(kept):
            if v.version == version:
                done = {"status": "published", "published_by": principal.id, "published_at": now}
                kept[i] = (v.model_copy(update=done), model)
            elif v.status == "published":
                kept[i] = (v.model_copy(update={"status": "superseded"}), model)
        return next(v for v, _ in kept if v.version == version)

    async def last_published(self, dataset_ids: Sequence[str]) -> datetime | None:
        times = [
            v.published_at
            for (d, _t), kept in self._trained.items()
            if d in dataset_ids
            for v, _ in kept
            if v.published_at is not None
        ]
        return max(times, default=None)


_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS probable_match_rules (
    dataset_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    version INTEGER NOT NULL,
    blocking JSONB NOT NULL,
    comparisons JSONB NOT NULL,
    reason TEXT,
    set_by TEXT NOT NULL,
    set_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (dataset_id, entity_type, version)
);
-- 0.7.6 item P.C (ADR-021 Amendment 2): trained versions of a dataset's weights for a type, each
-- with the library's own model, its diagnostics and the rules it was trained with; published by a
-- second person (Q3), at most one published per dataset and type.
CREATE TABLE IF NOT EXISTS trained_match_models (
    dataset_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    version INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('trained', 'published', 'superseded')),
    model JSONB NOT NULL,
    summary JSONB NOT NULL,
    trained_by TEXT NOT NULL,
    trained_at TIMESTAMPTZ NOT NULL,
    published_by TEXT,
    published_at TIMESTAMPTZ,
    PRIMARY KEY (dataset_id, entity_type, version),
    CHECK (published_by IS NULL OR published_by <> trained_by)
);
CREATE UNIQUE INDEX IF NOT EXISTS trained_match_models_one_published
    ON trained_match_models (dataset_id, entity_type) WHERE status = 'published';
"""

_TRAINED = (
    "dataset_id, entity_type, version, status, summary, trained_by, trained_at, published_by, "
    "published_at"
)


def _trained_row(record: asyncpg.Record) -> TrainedVersion:
    data = dict(record)
    raw = data.pop("summary")
    summary = json.loads(raw) if isinstance(raw, str) else dict(raw)
    return TrainedVersion(**data, **summary, library=library_name())


def _summary(trained: TrainedRecord) -> str:
    return json.dumps(
        {
            "records": trained.records, "pairs": trained.pairs, "prior": trained.prior,
            "fields": [f.model_dump() for f in trained.fields],
            "blocking": list(trained.blocking), "comparisons": list(trained.comparisons),
        }
    )  # fmt: skip


_COLUMNS = "dataset_id, entity_type, version, blocking, comparisons, reason, set_by, set_at"


def _row(record: asyncpg.Record) -> ProbableMatchRules:
    data = dict(record)
    for key in ("blocking", "comparisons"):
        if isinstance(data[key], str):
            data[key] = json.loads(data[key])
    return ProbableMatchRules(**data, library=library_name())


class PostgresMatchingRulesStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str) -> PostgresMatchingRulesStore:
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=2)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def read(
        self, dataset_id: str, principal: Principal, ontology: OntologySchema
    ) -> ProbableMatchRulesList:
        """The latest version of each type, only for a person who may: the right judged first, the
        reach in the query's own `WHERE` (`$2` `NULL` for an unlimited reader)."""
        if Right.EDIT_TARGET_MODEL not in rights_for(principal.roles):
            raise MatchingRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        async with self._pool.acquire() as conn:
            reached = await conn.fetchval(
                "SELECT $2::text[] IS NULL OR $1 = ANY($2::text[])", dataset_id, reach
            )
            rows = await conn.fetch(
                f"SELECT DISTINCT ON (entity_type) {_COLUMNS} FROM probable_match_rules "
                "WHERE dataset_id = $1 AND ($2::text[] IS NULL OR $1 = ANY($2::text[])) "
                "ORDER BY entity_type, version DESC",
                dataset_id,
                reach,
            )
        if not reached:
            raise MatchingRulesNotFoundError(dataset_id)
        return _listed(dataset_id, ontology, {r["entity_type"]: _row(r) for r in rows})

    async def write(
        self,
        dataset_id: str,
        entity_type: str,
        rules: ProbableMatchRulesInput,
        principal: Principal,
        ontology: OntologySchema,
    ) -> ProbableMatchRules:
        """A new version, only for a person who may: the insert's own `SELECT` carries the reach,
        so a dataset out of reach inserts nothing and is refused."""
        if Right.EDIT_MATCHING_RULES not in rights_for(principal.roles):
            raise MatchingRulesNotFoundError(dataset_id)
        checked_rules(_type_of(ontology, entity_type), rules)
        reach = None if principal.datasets is None else list(principal.datasets)
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "SELECT pg_advisory_xact_lock(hashtext($1))",
                f"match-rules:{dataset_id}:{entity_type}",
            )
            row = await conn.fetchrow(
                "INSERT INTO probable_match_rules (dataset_id, entity_type, version, blocking, "
                "comparisons, reason, set_by, set_at) SELECT $1, $2, COALESCE((SELECT max(version) "
                "FROM probable_match_rules WHERE dataset_id = $1 AND entity_type = $2), 0) + 1, "
                "$3::jsonb, $4::jsonb, $5, $6, $7 "
                f"WHERE $8::text[] IS NULL OR $1 = ANY($8::text[]) RETURNING {_COLUMNS}",
                dataset_id, entity_type, json.dumps(list(rules.blocking)),
                json.dumps(list(rules.comparisons)), rules.reason, principal.id,
                datetime.now(UTC), reach,
            )  # fmt: skip
        if row is None:
            raise MatchingRulesNotFoundError(dataset_id)
        return _row(row)

    async def stored_for_type(self, entity_type: str) -> list[StoredRules]:
        """Each dataset's latest rules for the type, and its published trained weights: the engine's
        read, answered to no person."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT DISTINCT ON (dataset_id) {_COLUMNS} FROM probable_match_rules "
                "WHERE entity_type = $1 ORDER BY dataset_id, version DESC",
                entity_type,
            )
            trained = await conn.fetch(
                f"SELECT {_TRAINED}, model FROM trained_match_models "
                "WHERE entity_type = $1 AND status = 'published'",
                entity_type,
            )
        found = {
            r.dataset_id: StoredRules(
                r.dataset_id, r.version, tuple(r.blocking), tuple(r.comparisons)
            )
            for r in map(_row, rows)
        }
        for row in trained:
            version = _trained_row({k: v for k, v in dict(row).items() if k != "model"})
            model = json.loads(row["model"]) if isinstance(row["model"], str) else row["model"]
            rules = found.get(version.dataset_id)
            found[version.dataset_id] = StoredRules(
                version.dataset_id, rules.version if rules else 0, tuple(version.blocking),
                tuple(version.comparisons), version.version, model,
            )  # fmt: skip
        return [found[d] for d in sorted(found)]

    async def add_trained(
        self, dataset_id: str, entity_type: str, trained: TrainedRecord, principal: Principal
    ) -> TrainedVersion:
        """A new trained version, for a holder of Edit matching rules reaching the dataset (the
        insert's own `SELECT` carries the reach)."""
        if Right.EDIT_MATCHING_RULES not in rights_for(principal.roles):
            raise MatchingRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "SELECT pg_advisory_xact_lock(hashtext($1))", f"trained:{dataset_id}:{entity_type}"
            )
            row = await conn.fetchrow(
                "INSERT INTO trained_match_models (dataset_id, entity_type, version, status, "
                "model, summary, trained_by, trained_at) SELECT $1, $2, COALESCE((SELECT "
                "max(version) FROM trained_match_models WHERE dataset_id = $1 "
                "AND entity_type = $2), 0) + 1, "
                "'trained', $3::jsonb, $4::jsonb, $5, $6 "
                f"WHERE $7::text[] IS NULL OR $1 = ANY($7::text[]) RETURNING {_TRAINED}",
                dataset_id, entity_type, json.dumps(trained.model), _summary(trained),
                principal.id, datetime.now(UTC), reach,
            )  # fmt: skip
        if row is None:
            raise MatchingRulesNotFoundError(dataset_id)
        return _trained_row(row)

    async def trained_versions(
        self, dataset_id: str, entity_type: str, principal: Principal
    ) -> list[TrainedVersion]:
        rights = rights_for(principal.roles)
        if Right.EDIT_TARGET_MODEL not in rights and Right.EDIT_MATCHING_RULES not in rights:
            raise MatchingRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        if reach is not None and dataset_id not in reach:
            raise MatchingRulesNotFoundError(dataset_id)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_TRAINED} FROM trained_match_models WHERE dataset_id = $1 "
                "AND entity_type = $2 AND ($3::text[] IS NULL OR $1 = ANY($3::text[])) "
                "ORDER BY version",
                dataset_id, entity_type, reach,
            )  # fmt: skip
        return [_trained_row(r) for r in rows]

    async def trained_model(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> tuple[TrainedVersion, dict[str, Any]]:
        if Right.EDIT_MATCHING_RULES not in rights_for(principal.roles):
            raise MatchingRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_TRAINED}, model FROM trained_match_models WHERE dataset_id = $1 "
                "AND entity_type = $2 AND version = $3 "
                "AND ($4::text[] IS NULL OR $1 = ANY($4::text[]))",
                dataset_id, entity_type, version, reach,
            )  # fmt: skip
        if row is None:
            raise TrainingNotFoundError(version)
        model = json.loads(row["model"]) if isinstance(row["model"], str) else row["model"]
        return _trained_row({k: v for k, v in dict(row).items() if k != "model"}), model

    async def publish(
        self, dataset_id: str, entity_type: str, version: int, principal: Principal
    ) -> TrainedVersion:
        """Published by a second person (Q3), in one transaction: the `UPDATE`'s own `WHERE` asks
        that the publisher is not the trainer and the version is still only trained; the one
        published before is superseded."""
        found, _ = await self.trained_model(dataset_id, entity_type, version, principal)
        if found.trained_by == principal.id:
            raise SamePersonError(version)
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "SELECT pg_advisory_xact_lock(hashtext($1))", f"trained:{dataset_id}:{entity_type}"
            )
            await conn.execute(
                "UPDATE trained_match_models SET status = 'superseded' WHERE dataset_id = $1 "
                "AND entity_type = $2 AND status = 'published' AND version <> $3",
                dataset_id, entity_type, version,
            )  # fmt: skip
            row = await conn.fetchrow(
                "UPDATE trained_match_models SET status = 'published', published_by = $4, "
                "published_at = $5 WHERE dataset_id = $1 AND entity_type = $2 AND version = $3 "
                "AND status IN ('trained', 'superseded') AND trained_by <> $4 "
                f"RETURNING {_TRAINED}",
                dataset_id, entity_type, version, principal.id, datetime.now(UTC),
            )  # fmt: skip
            if row is None:
                raise NotPublishableError(version)
        return _trained_row(row)

    async def last_published(self, dataset_ids: Sequence[str]) -> datetime | None:
        async with self._pool.acquire() as conn:
            value: datetime | None = await conn.fetchval(
                "SELECT max(published_at) FROM trained_match_models "
                "WHERE dataset_id = ANY($1::text[])",
                list(dataset_ids),
            )
        return value
