"""The grading scheme the administrator chooses (0.7.6 item UX23; the owner's decision on UX-19, 16
December 2026: "the grading scheme is chosen by the administrator, not the analyst"; D-047;
D-151: with the markings, under `administer_system`).

**What it holds.** One row: the scheme chosen, by name, and who chose it when. With none chosen,
the install's own setting stands (`osprey.yaml`'s `grading.scheme`, `GradingSettings.from_env`).
The choices are the built-in schemes (`GRADING_PARTS`) and the install's own scheme file where it
has one; anything else is refused in words.

**A change of scheme keeps every grade as given.** A grade is stored with its scheme (C13), so a
record graded before keeps its original beside any new one; only new grades take the new scheme.

**Every Conduit grades by the choice.** `GradingFollower` keeps the app's `GradingSettings` the
chosen scheme's: at start, at once after a change made here, and within a few seconds of another
Conduit's. Every change is audited in its own transaction (`grading_scheme_chosen`).
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Any, Protocol

import asyncpg

from schemas.domain import GRADING_PARTS, Principal

from .config import GradingSettings

_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS grading_choice (
    one BOOLEAN PRIMARY KEY DEFAULT true CHECK (one),
    scheme TEXT NOT NULL,
    chosen_by TEXT NOT NULL,
    chosen_at TIMESTAMPTZ NOT NULL
);
"""


class _Audit(Protocol):
    async def record(
        self,
        *,
        principal: Principal,
        action: str,
        resolved_query: dict[str, Any],
        result_cardinality: int,
        conn: asyncpg.Connection | None = None,
    ) -> None: ...


class GradingChoiceRefused(Exception):
    """A choice refused in words, with its code: nothing was written."""

    def __init__(self, error: str, words: str) -> None:
        super().__init__(words)
        self.error = error
        self.words = words


def choices(installed: GradingSettings) -> list[str]:
    """What may be chosen: the built-in schemes, and the install's own scheme file's."""
    names = list(GRADING_PARTS)
    return names if installed.scheme in names else [*names, installed.scheme]


def settings_for(chosen: str | None, installed: GradingSettings) -> GradingSettings:
    """The scheme every grade is given in: the choice, else the install's."""
    if chosen is None or chosen == installed.scheme:
        return installed
    return GradingSettings.of(chosen)


class GradingChoiceStore:
    def __init__(self, pool: asyncpg.Pool, *, owns_pool: bool = True) -> None:
        self._pool = pool
        self._owns_pool = owns_pool

    @classmethod
    async def connect(cls, dsn: str, *, pool: asyncpg.Pool | None = None) -> GradingChoiceStore:
        """A Conduit lends its audit pool (027: no pool of its own past the ceiling); a command run
        on its own opens its own."""
        owns = pool is None
        if pool is None:
            pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=2)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool, owns_pool=owns)

    async def close(self) -> None:
        if self._owns_pool:
            await self._pool.close()

    async def chosen(self) -> str | None:
        async with self._pool.acquire() as conn:
            return await conn.fetchval("SELECT scheme FROM grading_choice")  # type: ignore[no-any-return]

    async def choose(
        self, scheme: str, installed: GradingSettings, *, principal: Principal, audit: _Audit
    ) -> None:
        if scheme not in choices(installed):
            raise GradingChoiceRefused(
                "scheme_not_offered",
                f"{scheme} is not a grading scheme this deployment offers: choose one of "
                f"{', '.join(choices(installed))}",
            )
        async with self._pool.acquire() as conn, conn.transaction():
            before = await conn.fetchval("SELECT scheme FROM grading_choice FOR UPDATE")
            await conn.execute(
                "INSERT INTO grading_choice (one, scheme, chosen_by, chosen_at) "
                "VALUES (true, $1, $2, $3) ON CONFLICT (one) DO UPDATE SET scheme = $1, "
                "chosen_by = $2, chosen_at = $3",
                scheme, principal.id, datetime.now(UTC),
            )  # fmt: skip
            await audit.record(
                principal=principal, action="grading_scheme_chosen",
                resolved_query={"scheme_before": before or installed.scheme,
                                "scheme_after": scheme},
                result_cardinality=1, conn=conn,
            )  # fmt: skip


class GradingFollower:
    """Keeps `state.grading` (what every grade check reads) the chosen scheme's settings."""

    def __init__(
        self, store: GradingChoiceStore, state: Any, installed: GradingSettings,
        *, interval: float = 5.0,
    ) -> None:  # fmt: skip
        self._store = store
        self._state = state
        self._installed = installed
        self._interval = interval

    async def refresh(self) -> None:
        self._state.grading = settings_for(await self._store.chosen(), self._installed)

    async def run(self) -> None:
        while True:
            await asyncio.sleep(self._interval)
            try:
                await self.refresh()
            except (OSError, asyncpg.PostgresError):
                continue


__all__ = [
    "GradingChoiceRefused",
    "GradingChoiceStore",
    "GradingFollower",
    "choices",
    "settings_for",
]
