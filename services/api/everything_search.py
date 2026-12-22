"""0.7.6 item S.1: one search over people, phones, vehicles, places and cases, across every case the
reader may open (Home's search, and Search results' "Everything you can open"; it replaces R93's
search of case names alone, the owner's word of 18 December 2026).

**Rule 3, in the stores' own queries.** The cases are the investigation store's `list_for`, which
answers only those the reader holds a level on, in its SQL. The records are read as the reader
scoped to the datasets of exactly those cases (`case_reads`, as each case's own routes read them),
so the reader's unit, clearance, handling codes and that dataset scope go into the index's query
(`search_access.index_access_filter`) or the graph's traversal, as the in-case search's do. Nothing
is filtered after retrieval.

**Rule 7.** A case the reader may not open adds no dataset to the scope, so nothing of it is found,
and its name is never matched; every total is the reader's own (the index's aggregations over the
filtered query, or the graph's visible reads).

**Grouping** is seat 2's S.2 (`probable_groups.group_records`), which `search_page` calls over the
records it has read for the reader, at the request's strictness (D-113; default "balanced").

**The help index** is S.7's: `help` stays empty and `help_searched` false until it exists.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Mapping, Sequence
from typing import Any, Protocol

from ports.graph import GraphPort
from schemas.domain import Principal
from schemas.search import (
    CaseNameMatch,
    EverythingSearchRequest,
    EverythingSearchResponse,
    SearchPageRequest,
)

from . import search_service

#: The datasets one case reads for `principal`: `dataset_scope.case_reads`' first answer.
CaseScope = Callable[[str, Principal], Awaitable[Sequence[str]]]


class _Cases(Protocol):
    async def list_for(self, principal: Principal) -> Sequence[tuple[Any, Any]]: ...


class _Datasets(Protocol):
    async def list_for(self, principal: Principal) -> Sequence[Any]: ...


async def search_everything(
    body: EverythingSearchRequest,
    principal: Principal,
    *,
    investigations: _Cases,
    datasets: _Datasets,
    case_scope: CaseScope,
    graph: GraphPort,
    searcher: search_service.Searcher | None,
    access_filter_for: Callable[[Principal], dict[str, Any]] | None,
    phonetic_codes: Any,
    types: Sequence[str],
    schema: Any = None,
) -> EverythingSearchResponse:
    """The reader's search across every case they may open. `case_scope` reads one case's datasets
    for the reader (the Conduit's `case_reads`); `access_filter_for` builds the index's filter from
    the scoped reader (None: no index, the graph answers)."""
    cases = list(await investigations.list_for(principal))
    scope: list[str] = []
    reads_of: dict[str, list[str]] = {}
    for case, _level in cases:
        reads_of[case.id] = list(await case_scope(case.id, principal))
        scope.extend(reads_of[case.id])
    reader = principal.model_copy(update={"datasets": list(dict.fromkeys(scope))})
    held = set(reader.datasets or ())
    names: Mapping[str, str] = {
        d.id: d.name for d in await datasets.list_for(reader) if d.id in held
    }
    words = body.query.strip().casefold()

    def described(case: Any, level: Any) -> CaseNameMatch:
        return CaseNameMatch(
            id=case.id,
            name=case.name,
            level=getattr(level, "value", None) if level is not None else None,
            reads=[names[d] for d in reads_of[case.id] if d in names],
        )

    named = [
        described(case, level) for case, level in cases if words and words in case.name.casefold()
    ]
    request = SearchPageRequest(
        query=body.query,
        groups=body.groups,
        page=body.page,
        page_size=body.page_size,
        strictness=body.strictness,
    )
    records = await search_service.search_page(
        request,
        reader,
        graph,
        searcher=searcher if access_filter_for is not None else None,
        access_filter=access_filter_for(reader) if access_filter_for is not None else None,
        phonetic_codes=phonetic_codes,
        types=types,
        case_datasets=names,
        schema=schema,
    )
    # Which of the reader's own cases each returned record is in: its datasets against those each
    # case reads for the reader. Only records already returned; only cases they may open (rules 3
    # and 7).
    record_cases = {
        node.id: [described(case, level) for case, level in cases
                  if set(node.datasets) & set(reads_of[case.id])]
        for node in records.nodes
    }  # fmt: skip
    return EverythingSearchResponse(
        query=body.query,
        strictness=body.strictness,
        cases_searched=len(cases),
        cases=named,
        records=records,
        record_cases={k: v for k, v in record_cases.items() if v},
    )
