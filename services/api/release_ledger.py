"""The list of a dataset's releases (0.7.6 item 8.15): every release exported from a dataset or
imported into it, by whom and when, the domain model's version, the pipelines in it and where it
came from. Until 0.7.6 none was kept: the audit trail and the export ledger record that an export or
an import happened, read by compliance alone, but nothing a dataset's engineers could list.

**Access is in the read's own `WHERE` (rule 3).** A row is the dataset's, read only through a
dataset the reader reaches, and only when its marking, the highest of its pipelines', is one the
reader is cleared for (a release with no pipeline has none, and every reader of the dataset sees
it). An unknown marking is cleared by no one. Whether any row was left out is said beside the list,
as a yes or no, never a count (rule 7), counted in the same query so the two cannot be asked
differently.

The in-memory store answers as the Postgres one, refusals included (rule 15).
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any, Protocol

import asyncpg
from services.ingest.release import Bundle

from conduit_common.identity import new_id
from ontology.handling import HandlingScheme
from schemas.domain import Principal
from schemas.release import (
    DatasetReleaseList,
    DatasetReleaseRecord,
    ReleaseDirection,
    ReleasedPipelineName,
)

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS dataset_releases (
    id TEXT PRIMARY KEY,
    dataset_id TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('exported', 'imported')),
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    recorded_by TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    model_version INTEGER,
    pipelines JSONB NOT NULL,
    origin TEXT NOT NULL,
    marking TEXT
);
CREATE INDEX IF NOT EXISTS dataset_releases_dataset_idx
    ON dataset_releases (dataset_id, recorded_at DESC);
"""

_COLUMNS = (
    "id, dataset_id, direction, name, version, recorded_by, recorded_at, model_version, "
    "pipelines, origin, marking"
)


class ReleaseLedger(Protocol):
    async def record(self, record: DatasetReleaseRecord) -> None: ...

    async def list_for(
        self, dataset_id: str, principal: Principal, scheme: HandlingScheme
    ) -> DatasetReleaseList: ...


def _reaches(dataset_id: str, principal: Principal) -> bool:
    return principal.datasets is None or dataset_id in principal.datasets


def highest_marking(classifications: Sequence[str | None], scheme: HandlingScheme) -> str | None:
    """The highest of a release's pipelines' markings, `None` when it holds no pipeline. A missing
    or unknown one makes the release the scheme's highest (fail closed)."""
    if not classifications:
        return None
    order = list(scheme.classification)
    if any(c not in order for c in classifications):
        return order[-1]
    return max(classifications, key=lambda c: order.index(str(c)))


#: Where an export came from: this deployment. An import says the release it was, since a bundle
#: names no deployment (ADR-140 Amendment 9: the manifest carries its name and version alone).
EXPORTED_HERE = "Exported from this deployment"


def release_record(
    bundle: Bundle,
    *,
    dataset_id: str,
    direction: ReleaseDirection,
    by: str,
    marking: str | None,
    now: datetime | None = None,
) -> DatasetReleaseRecord:
    """The list's row for a bundle exported or imported: read from the bundle itself, so both
    directions say the same things of a release."""
    name, version = bundle.manifest.metadata.name, bundle.manifest.metadata.version
    model_version = bundle.model.exported_version
    origin = (
        EXPORTED_HERE
        if direction == "exported"
        else f"Imported from the release {name}, version {version}, exported at domain model "
        f"version {model_version}"
    )
    return DatasetReleaseRecord(
        id=new_id(), dataset_id=dataset_id, direction=direction, name=name, version=version,
        recorded_by=by, recorded_at=now or datetime.now(UTC), model_version=model_version,
        pipelines=[
            ReleasedPipelineName(label=p.label, version=p.exported_version)
            for p in bundle.pipelines
        ],
        origin=origin, marking=marking,
    )  # fmt: skip


class InMemoryReleaseLedger:
    def __init__(self) -> None:
        self._records: list[DatasetReleaseRecord] = []

    async def record(self, record: DatasetReleaseRecord) -> None:
        self._records.append(record)

    async def list_for(
        self, dataset_id: str, principal: Principal, scheme: HandlingScheme
    ) -> DatasetReleaseList:
        if not _reaches(dataset_id, principal):
            return DatasetReleaseList()
        cleared = set(scheme.cleared_by(principal.clearance))
        of_dataset = [r for r in self._records if r.dataset_id == dataset_id]
        shown = [r for r in of_dataset if r.marking is None or r.marking in cleared]
        shown.sort(key=lambda r: (r.recorded_at, r.id), reverse=True)
        return DatasetReleaseList(releases=shown, withheld=len(shown) < len(of_dataset))


def _row(row: asyncpg.Record) -> DatasetReleaseRecord:
    data: dict[str, Any] = dict(row)
    raw = data["pipelines"]
    data["pipelines"] = [
        ReleasedPipelineName.model_validate(p)
        for p in (json.loads(raw) if isinstance(raw, str) else raw)
    ]
    return DatasetReleaseRecord.model_validate(data)


class PostgresReleaseLedger:
    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        self._owns_pool = owns_pool

    @classmethod
    async def connect(cls, dsn: str, *, pool: asyncpg.Pool | None = None) -> PostgresReleaseLedger:
        # 005 B5-1: a Conduit lends its audit pool, as AccessSourcesStore's does (hand-off 090): its
        # own pool took one Conduit past CONDUIT_POOL_CEILING (0.7.6 added three stores of 4). A
        # command run on its own, outside a Conduit, opens a pool of its own.
        owns = pool is None
        if pool is None:
            pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool, owns_pool=owns)

    async def close(self) -> None:
        if self._owns_pool:
            await self._pool.close()

    async def record(self, record: DatasetReleaseRecord) -> None:
        async with self._pool.acquire() as conn:
            await conn.execute(
                f"INSERT INTO dataset_releases ({_COLUMNS}) "
                "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)",
                record.id, record.dataset_id, record.direction, record.name, record.version,
                record.recorded_by, record.recorded_at, record.model_version,
                json.dumps([p.model_dump() for p in record.pipelines]), record.origin,
                record.marking,
            )  # fmt: skip

    async def list_for(
        self, dataset_id: str, principal: Principal, scheme: HandlingScheme
    ) -> DatasetReleaseList:
        """The rows the reader may see, filtered in their own `WHERE`; beside them, from the same
        rows of the dataset, whether any was left out (a LEFT JOIN, so the flag comes back even
        when none is shown)."""
        if not _reaches(dataset_id, principal):
            return DatasetReleaseList()
        shown = "(marking IS NULL OR marking = ANY($2::text[]))"
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "WITH flag AS (SELECT count(*) FILTER (WHERE NOT " + shown + ") > 0 AS left_out "
                "FROM dataset_releases WHERE dataset_id = $1) "
                "SELECT flag.left_out, r.* FROM flag LEFT JOIN LATERAL ("
                f"SELECT {_COLUMNS} FROM dataset_releases WHERE dataset_id = $1 AND {shown}"
                ") AS r ON true ORDER BY r.recorded_at DESC, r.id DESC",
                dataset_id,
                scheme.cleared_by(principal.clearance),
            )
        records = [_row({k: v for k, v in dict(r).items() if k != "left_out"}) for r in rows
                   if r["id"] is not None]  # fmt: skip
        return DatasetReleaseList(
            releases=records, withheld=bool(rows) and bool(rows[0]["left_out"])
        )
