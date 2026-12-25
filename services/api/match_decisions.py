"""Match decisions, kept (0.7.6 item S.4; `schemas.match_decisions`).

Per case, per pair (the two ids in order), each decision a new row: who, when, why, and the pair's
score at the time. The latest per pair is the one in force.

**Access is the store's too (rule 3).** A decision is kept in the case's analyst layer's name (the
dataset its `NOT_SAME_AS` is written into, ADR-143 Amendment 1): a write needs `resolve_entities`
and a read `investigate`, each judged here, and the layer must be one the principal reads, in the
query's own `WHERE`. Anything else reads nothing and writes nothing (`DecisionRefused`).

The in-memory store answers as the Postgres one, refusals included (rule 15).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

import asyncpg

from schemas.domain import Principal
from schemas.rights import Right, rights_for


class DecisionRefused(PermissionError):
    """The principal may not keep or read decisions of this case's layer."""


@dataclass(frozen=True)
class KeptDecision:
    layer: str
    node_a: str
    node_b: str
    decision: str
    reason: str
    score_at: float
    decided_by: str
    decided_at: datetime


def _pair(a: str, b: str) -> tuple[str, str]:
    return (a, b) if a <= b else (b, a)


def _may(principal: Principal, layer: str, right: Right) -> bool:
    return right in rights_for(principal.roles) and layer in (principal.datasets or ())


def may_record(principal: Principal, layer: str) -> bool:
    """Whether `record` would keep a decision for `principal` in `layer`: the right and the layer it
    reads, the same two conditions both stores' `record` refuse on (the Postgres one in its query).
    Asked by the route before it writes the split (005, point 5), so a refusal writes nothing."""
    return _may(principal, layer, Right.RESOLVE_ENTITIES)


class MatchDecisionStore(Protocol):
    async def record(
        self, layer: str, node_a: str, node_b: str, *, reason: str, score_at: float,
        principal: Principal,
    ) -> KeptDecision: ...  # fmt: skip

    async def in_force(self, layer: str, principal: Principal) -> list[KeptDecision]: ...


class InMemoryMatchDecisionStore:
    def __init__(self) -> None:
        self._rows: list[KeptDecision] = []

    async def record(
        self, layer: str, node_a: str, node_b: str, *, reason: str, score_at: float,
        principal: Principal,
    ) -> KeptDecision:  # fmt: skip
        if not _may(principal, layer, Right.RESOLVE_ENTITIES):
            raise DecisionRefused(layer)
        a, b = _pair(node_a, node_b)
        kept = KeptDecision(layer, a, b, "not_same", reason, score_at, principal.id,
                            datetime.now(UTC))  # fmt: skip
        self._rows.append(kept)
        return kept

    async def in_force(self, layer: str, principal: Principal) -> list[KeptDecision]:
        if not _may(principal, layer, Right.WORK_MATCHES):
            return []
        latest: dict[tuple[str, str], KeptDecision] = {}
        for row in self._rows:
            if row.layer == layer:
                latest[(row.node_a, row.node_b)] = row
        return list(latest.values())


_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS match_decisions (
    id BIGSERIAL PRIMARY KEY,
    layer_id TEXT NOT NULL,
    node_a TEXT NOT NULL,
    node_b TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('not_same')),
    reason TEXT NOT NULL CHECK (length(btrim(reason)) > 0),
    score_at DOUBLE PRECISION NOT NULL CHECK (score_at >= 0 AND score_at <= 1),
    decided_by TEXT NOT NULL,
    decided_at TIMESTAMPTZ NOT NULL,
    CHECK (node_a < node_b)
);
CREATE INDEX IF NOT EXISTS match_decisions_layer ON match_decisions (layer_id, node_a, node_b, id);
"""


class PostgresMatchDecisionStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, dsn: str) -> PostgresMatchDecisionStore:
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def record(
        self, layer: str, node_a: str, node_b: str, *, reason: str, score_at: float,
        principal: Principal,
    ) -> KeptDecision:  # fmt: skip
        if Right.RESOLVE_ENTITIES not in rights_for(principal.roles):
            raise DecisionRefused(layer)
        a, b = _pair(node_a, node_b)
        now = datetime.now(UTC)
        async with self._pool.acquire() as conn:
            # The layer the principal reads, in the insert's own `SELECT` (rule 3).
            made = await conn.fetchval(
                "INSERT INTO match_decisions (layer_id, node_a, node_b, decision, reason, "
                "score_at, decided_by, decided_at) SELECT $1, $2, $3, 'not_same', $4, $5, $6, $7 "
                "WHERE $1 = ANY($8::text[]) RETURNING id",
                layer, a, b, reason, score_at, principal.id, now, list(principal.datasets or ()),
            )  # fmt: skip
        if made is None:
            raise DecisionRefused(layer)
        return KeptDecision(layer, a, b, "not_same", reason, score_at, principal.id, now)

    async def in_force(self, layer: str, principal: Principal) -> list[KeptDecision]:
        if Right.WORK_MATCHES not in rights_for(principal.roles):
            return []
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT DISTINCT ON (node_a, node_b) layer_id, node_a, node_b, decision, reason, "
                "score_at, decided_by, decided_at FROM match_decisions "
                "WHERE layer_id = $1 AND $1 = ANY($2::text[]) "
                "ORDER BY node_a, node_b, id DESC",
                layer, list(principal.datasets or ()),
            )  # fmt: skip
        return [
            KeptDecision(r["layer_id"], r["node_a"], r["node_b"], r["decision"], r["reason"],
                         float(r["score_at"]), r["decided_by"], r["decided_at"])
            for r in rows
        ]  # fmt: skip
