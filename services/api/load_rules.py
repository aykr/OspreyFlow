"""A dataset's load rules, kept (0.7.6 item 8.13; `06_DECISIONS.md` ADR-140 Amendment 31).

Every save is a new version, kept whole with who set it, when and why; the current is the highest.
A dataset with none stored reads as one from before the rules (`upgrade_defaults`: no change limit,
the owner's Q4); a dataset made since is given the page's defaults when it is made
(`set_for_new_dataset`, a change limit of 500).

**A person's read and write are judged in the store (rule 3)**, not only by the route's right and
the dataset's gate: the dataset must be one they reach (in the query's own `WHERE`), and they must
hold `edit_pipelines`. Another dataset's rules, or a person without the right, is
`LoadRulesNotFoundError`, as a dataset that does not exist. The loader's own read (`effective`) and
the case's starting threshold (`strictness_of`) are the Conduit's own work: they take no principal
and are never answered to one.

The in-memory store answers as the Postgres one, refusals included (rule 15).
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

import asyncpg

from schemas.domain import Principal
from schemas.load_rules import (
    NEW_DATASET_DEFAULTS,
    STRICTNESS_THRESHOLD,
    DatasetLoadRules,
    DatasetLoadRulesInput,
    UnfitRows,
    upgrade_defaults,
)
from schemas.rights import Right, rights_for


#: What a run past its dataset's change limit says, wherever it is told: the limit is the dataset's
#: own setting, and no count of the run's rows is said (rule 7: its rows may be above the reader).
def change_limit_words(limit: int) -> str:
    return (
        f"This run would change more rows than the dataset's load rules allow one run ({limit}), "
        "so it stopped before anything was saved. Someone who may run pipelines can start it "
        "again from its Runs, allowing its size, once."
    )


class ChangeLimitReached(Exception):
    """A run's planned changes passed its dataset's change limit: raised before the load's graph
    transaction commits, which is rolled back, so nothing of the load is kept."""

    def __init__(self, limit: int) -> None:
        super().__init__(change_limit_words(limit))
        self.limit = limit


class ChangesMeasured(Exception):  # noqa: N818 - an answer, raised to roll the load back
    """A load run only to count its changes (`LoadTerms.measuring`): raised before its commit, so
    its transaction is rolled back and nothing of it is kept."""

    def __init__(self, changes: int) -> None:
        super().__init__(f"{changes} rows would change")
        self.changes = changes


@dataclass
class LoadTerms:
    """A dataset's load rules as one run applies them (ADR-140 Amendment 31): handed to each load
    the run makes (a pipeline's paths each make one), which judge the run's changes so far."""

    unfit_rows: UnfitRows = "refuse"
    change_limit: int | None = None
    #: Rows the run's earlier loads changed (a pipeline's paths before this one).
    changed: int = 0
    #: A load run only to count what it would change, then rolled back (`ChangesMeasured`): how a
    #: pipeline with several sources judges the whole run before any path commits.
    measuring: bool = False

    def judge(self, changes: int) -> None:
        """Before a load commits: past the limit, the run stops (`ChangeLimitReached`)."""
        if self.change_limit is not None and self.changed + changes > self.change_limit:
            raise ChangeLimitReached(self.change_limit)

    @classmethod
    def of(cls, rules: DatasetLoadRules, *, allow_size: bool = False) -> LoadTerms:
        return cls(
            unfit_rows=rules.unfit_rows,
            change_limit=None if allow_size else rules.change_limit,
        )


class LoadRulesNotFoundError(Exception):
    """The dataset is not one the person reaches, or they may not edit its pipelines: answered as a
    dataset that does not exist."""


def _may(dataset_id: str, principal: Principal) -> bool:
    if Right.EDIT_PIPELINES not in rights_for(principal.roles):
        return False
    return principal.datasets is None or dataset_id in principal.datasets


def strictest(rules: Sequence[DatasetLoadRules]) -> float | None:
    """A case reading several datasets starts at the strictest of their thresholds (the fewest
    records collapsed); `None` when it reads none with rules, so the session default stands."""
    stored = [r for r in rules if r.version > 0]
    return max((r.threshold for r in stored), default=None)


class _CaseDatasets(Protocol):
    async def ids_of_case(self, investigation_id: str) -> list[str]: ...


def starting_threshold_of(
    rules: LoadRulesStore | None, datasets: _CaseDatasets
) -> Callable[[str], Awaitable[float | None]]:
    """ADR-140 Amendment 31 (the owner's Q5): a case's starting collapse threshold, the strictest
    match strictness of the datasets it reads; `None` (the session default) where none has rules
    stored, or there is no store. The working set asks it only for a case that never set its own."""

    async def starting(case_id: str) -> float | None:
        if rules is None:
            return None
        return await rules.strictness_of(await datasets.ids_of_case(case_id))

    return starting


class LoadRulesStore(Protocol):
    async def read(self, dataset_id: str, principal: Principal) -> DatasetLoadRules: ...

    async def write(
        self, dataset_id: str, rules: DatasetLoadRulesInput, principal: Principal
    ) -> DatasetLoadRules: ...

    async def set_for_new_dataset(self, dataset_id: str, *, set_by: str) -> DatasetLoadRules: ...

    async def effective(self, dataset_id: str) -> DatasetLoadRules: ...

    async def strictness_of(self, dataset_ids: Sequence[str]) -> float | None: ...

    async def stored_for(self, dataset_ids: Sequence[str]) -> set[str]: ...


def _version(
    dataset_id: str, rules: DatasetLoadRulesInput, *, version: int, set_by: str, at: datetime
) -> DatasetLoadRules:
    return DatasetLoadRules(
        dataset_id=dataset_id,
        **rules.model_dump(),
        version=version,
        set_by=set_by,
        set_at=at,
    )


class InMemoryLoadRulesStore:
    def __init__(self) -> None:
        self._versions: dict[str, list[DatasetLoadRules]] = {}

    async def read(self, dataset_id: str, principal: Principal) -> DatasetLoadRules:
        if not _may(dataset_id, principal):
            raise LoadRulesNotFoundError(dataset_id)
        return await self.effective(dataset_id)

    async def write(
        self, dataset_id: str, rules: DatasetLoadRulesInput, principal: Principal
    ) -> DatasetLoadRules:
        if not _may(dataset_id, principal):
            raise LoadRulesNotFoundError(dataset_id)
        return self._add(dataset_id, rules, set_by=principal.id)

    def _add(
        self, dataset_id: str, rules: DatasetLoadRulesInput, *, set_by: str
    ) -> DatasetLoadRules:
        kept = self._versions.setdefault(dataset_id, [])
        made = _version(
            dataset_id, rules, version=len(kept) + 1, set_by=set_by, at=datetime.now(UTC)
        )
        kept.append(made)
        return made

    async def set_for_new_dataset(self, dataset_id: str, *, set_by: str) -> DatasetLoadRules:
        if self._versions.get(dataset_id):
            return self._versions[dataset_id][-1]
        return self._add(dataset_id, NEW_DATASET_DEFAULTS, set_by=set_by)

    async def effective(self, dataset_id: str) -> DatasetLoadRules:
        kept = self._versions.get(dataset_id)
        return kept[-1] if kept else upgrade_defaults(dataset_id)

    async def strictness_of(self, dataset_ids: Sequence[str]) -> float | None:
        return strictest([await self.effective(d) for d in dict.fromkeys(dataset_ids)])

    async def stored_for(self, dataset_ids: Sequence[str]) -> set[str]:
        return {d for d in dataset_ids if self._versions.get(d)}


_BOOTSTRAP_SQL = f"""
CREATE TABLE IF NOT EXISTS dataset_load_rules (
    dataset_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    unfit_rows TEXT NOT NULL CHECK (unfit_rows IN ('refuse', 'hold')),
    match_strictness TEXT NOT NULL
        CHECK (match_strictness IN ({", ".join(f"'{s}'" for s in STRICTNESS_THRESHOLD)})),
    vanished_rows TEXT NOT NULL CHECK (vanished_rows IN ('keep_and_mark', 'withdraw')),
    change_limit INTEGER CHECK (change_limit IS NULL OR change_limit > 0),
    reason TEXT,
    set_by TEXT NOT NULL,
    set_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (dataset_id, version)
);
"""

_COLUMNS = (
    "dataset_id, version, unfit_rows, match_strictness, vanished_rows, change_limit, reason, "
    "set_by, set_at"
)
#: The current version of each dataset: the highest.
_CURRENT = (
    f"SELECT DISTINCT ON (dataset_id) {_COLUMNS} FROM dataset_load_rules "
    "WHERE dataset_id = ANY($1::text[]) "
)


def _row(record: asyncpg.Record | dict[str, object]) -> DatasetLoadRules:
    return DatasetLoadRules.model_validate(dict(record))


class PostgresLoadRulesStore:
    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        self._owns_pool = owns_pool

    @classmethod
    async def connect(cls, dsn: str, *, pool: asyncpg.Pool | None = None) -> PostgresLoadRulesStore:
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

    async def read(self, dataset_id: str, principal: Principal) -> DatasetLoadRules:
        """The current version, only for a person who may: the right judged first, the reach in
        the query's own `WHERE` (`$2` `NULL` for an unlimited reader)."""
        if Right.EDIT_PIPELINES not in rights_for(principal.roles):
            raise LoadRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "WITH asked AS (SELECT $1::text AS dataset_id "
                "WHERE $2::text[] IS NULL OR $1 = ANY($2::text[])) "
                "SELECT asked.dataset_id AS reached, r.* FROM asked LEFT JOIN LATERAL ("
                f"SELECT {_COLUMNS} FROM dataset_load_rules d "
                "WHERE d.dataset_id = asked.dataset_id "
                "ORDER BY d.version DESC LIMIT 1) AS r ON true",
                dataset_id,
                reach,
            )
        if row is None:
            raise LoadRulesNotFoundError(dataset_id)
        if row["version"] is None:
            return upgrade_defaults(dataset_id)
        return _row({k: v for k, v in dict(row).items() if k != "reached"})

    async def write(
        self, dataset_id: str, rules: DatasetLoadRulesInput, principal: Principal
    ) -> DatasetLoadRules:
        """A new version, only for a person who may: the insert's own `SELECT` carries the reach,
        so a dataset out of reach inserts nothing and is refused."""
        if Right.EDIT_PIPELINES not in rights_for(principal.roles):
            raise LoadRulesNotFoundError(dataset_id)
        reach = None if principal.datasets is None else list(principal.datasets)
        row = await self._insert(dataset_id, rules, set_by=principal.id, reach=reach)
        if row is None:
            raise LoadRulesNotFoundError(dataset_id)
        return row

    async def _insert(
        self,
        dataset_id: str,
        rules: DatasetLoadRulesInput,
        *,
        set_by: str,
        reach: list[str] | None,
        only_if_none: bool = False,
    ) -> DatasetLoadRules | None:
        async with self._pool.acquire() as conn, conn.transaction():
            # One writer of a dataset's versions at a time, so two saves never take one number.
            await conn.execute(
                "SELECT pg_advisory_xact_lock(hashtext($1))", f"load-rules:{dataset_id}"
            )
            row = await conn.fetchrow(
                "INSERT INTO dataset_load_rules (dataset_id, version, unfit_rows, "
                "match_strictness, vanished_rows, change_limit, reason, set_by, set_at) "
                "SELECT $1, COALESCE((SELECT max(version) FROM dataset_load_rules "
                "WHERE dataset_id = $1), 0) + 1, $2, $3, $4, $5, $6, $7, $8 "
                "WHERE ($9::text[] IS NULL OR $1 = ANY($9::text[])) "
                "AND NOT ($10 AND EXISTS (SELECT 1 FROM dataset_load_rules WHERE dataset_id = $1)) "
                f"RETURNING {_COLUMNS}",
                dataset_id, rules.unfit_rows, rules.match_strictness, rules.vanished_rows,
                rules.change_limit, rules.reason, set_by, datetime.now(UTC), reach, only_if_none,
            )  # fmt: skip
        return None if row is None else _row(row)

    async def set_for_new_dataset(self, dataset_id: str, *, set_by: str) -> DatasetLoadRules:
        made = await self._insert(
            dataset_id, NEW_DATASET_DEFAULTS, set_by=set_by, reach=None, only_if_none=True
        )
        return made if made is not None else await self.effective(dataset_id)

    async def _current(self, dataset_ids: Sequence[str]) -> dict[str, DatasetLoadRules]:
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                _CURRENT + "ORDER BY dataset_id, version DESC", list(dict.fromkeys(dataset_ids))
            )
        return {r["dataset_id"]: _row(r) for r in rows}

    async def effective(self, dataset_id: str) -> DatasetLoadRules:
        return (await self._current([dataset_id])).get(dataset_id) or upgrade_defaults(dataset_id)

    async def strictness_of(self, dataset_ids: Sequence[str]) -> float | None:
        return strictest(list((await self._current(dataset_ids)).values()))

    async def stored_for(self, dataset_ids: Sequence[str]) -> set[str]:
        return set(await self._current(dataset_ids))
