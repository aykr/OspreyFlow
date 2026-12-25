"""Imported only by the fork server a SQL step's child is started from (`sql_transform._forkserver`,
0.7.7 item 0.16): one small step through the sandbox, end to end, so that what DuckDB and Arrow
load on first use is loaded once, there, and every step's child is forked with it. Measured 22
December 2026: a child forked from a cold fork server took ~300 ms for a small step, one forked from
a warm process 28 ms (in-process: 29 ms). Synthetic rows only."""

from __future__ import annotations

import pyarrow as pa

from schemas.staging import SqlStep

from .sql_transform import (
    SQL_BYTE_LIMIT,
    SQL_MEMORY_LIMIT,
    SQL_ROW_LIMIT,
    _execute,
    _ipc,
    sandbox_connection,
)


def _warm() -> None:
    step = SqlStep(
        id="warm", kind="sql", inputs=["warm"], select="SELECT n, _ref FROM warm", summary="warm-up"
    )
    table = pa.table({"n": ["1"], "_ref": ["t"]})
    con = sandbox_connection(memory_limit=SQL_MEMORY_LIMIT)
    try:
        con.register("warm", pa.ipc.open_stream(_ipc(table)).read_all())
        _ipc(_execute(con, step, 30.0, SQL_ROW_LIMIT, SQL_BYTE_LIMIT))
    finally:
        con.close()


_warm()
