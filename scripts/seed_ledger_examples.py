"""Operation Ledger's worked examples (DEMO-L, 0.7.7): run after the pack's own seed, in the same
stopped window (`Dataset.after_seed`, as `scripts.seed_demo_rules` is), so the case opens on a
finished example and not an empty one.

    python -m scripts.seed_ledger_examples --case-name "Operation Ledger (synthetic demo)"
        [--writer <id>] [--deployer <id>] [--unit <unit>]

What it writes, through the Conduit's own routes in-process (so every check a person meets is met
here too), as two people:

- the case's **Author** (`--writer`, the demo admin): the case's purpose and its one open
  question, which the dossier answers, because only the Author sets them;
- the case's **analyst** (`--deployer`, the demo analyst, an Editor of the case): the sketch "The
  ring on one page" (the shell, the three who paid in, Hale's firm), a saved "How are these
  connected?" from Elena Petrov to Crescent Imports Ltd, and a dossier that cites the result,
  concludes, is closed as Supported and is published, so Reports > Published holds a finished
  example. The analyst makes them because a sketch is its maker's own and the demo walks as the
  analyst.

Every name is found in the case's own search, exactly once, before anything is written; the words
are `packages/demo_fixtures/ledger_examples.py`'s. Found before made, stage by stage: a second run
adds nothing, and a run stopped half way is finished by the next. The API must be stopped first,
as for the pack's own seed. Synthetic throughout (rule 9); no new name."""

from __future__ import annotations

import argparse
import sys
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any

from demo_fixtures import ledger_examples as words
from schemas.domain import Principal

AUTHOR = "author"
ANALYST = "analyst"
WRITER = "osprey-demo-admin"
DEPLOYER = "osprey-demo-analyst"
#: The unit the demo's people work in (`seed_demo_rules.UNIT`, `seed_pid.WORKER_UNIT`).
UNIT = "verify"

#: (persona, method, path, json) -> (status, body).
Call = Callable[[str, str, str, Any], tuple[int, Any]]

#: How long a name the case's search does not show yet is waited for, and how often it is looked
#: for again (0.22). The pack's own seed writes the items and the search index follows them a
#: moment later (the first install of 23 December found none at once and all of them at the second
#: try). More than one item is a different fault and is not waited for.
SEARCH_WAIT_SECONDS = 60.0
SEARCH_EVERY_SECONDS = 2.0


class LedgerExamplesRefused(Exception):
    """A step the Conduit refused, or a name the case does not hold exactly once: in words, and
    nothing after it is attempted."""


@dataclass
class Seeded:
    made: list[str] = field(default_factory=list)
    kept: list[str] = field(default_factory=list)


class _Run:
    def __init__(self, case_id: str, call: Call) -> None:
        self.base = f"/v1/investigations/{case_id}"
        self._call = call
        self.done = Seeded()

    def ask(self, as_: str, method: str, path: str, body: Any = None, *, ok: int = 200) -> Any:
        status, answer = self._call(as_, method, f"{self.base}{path}", body)
        if status not in (ok, 200, 201):
            raise LedgerExamplesRefused(f"{method} {path} was refused ({status}): {answer!r}")
        return answer

    def made(self, what: str) -> None:
        self.done.made.append(what)

    def kept(self, what: str) -> None:
        self.done.kept.append(what)


def find_one(
    run: _Run,
    query: str,
    keep: Callable[[dict[str, Any]], bool],
    kind: str,
    *,
    search_wait: float = SEARCH_WAIT_SECONDS,
    sleep: Callable[[float], None] = time.sleep,
    now: Callable[[], float] = time.monotonic,
) -> str:
    """The id of the one item the case's search shows for `query`. None yet is looked for again
    every `SEARCH_EVERY_SECONDS` until `search_wait` has passed (the search index follows the
    seed's writes a moment late); two or more stops at once."""
    began = now()
    while True:
        answer = run.ask(ANALYST, "POST", "/search", {"query": query, "limit": 50})
        hits = [n for n in answer.get("nodes", []) if keep(n)]
        if len(hits) == 1:
            return str(hits[0]["id"])
        if hits or now() - began >= search_wait:
            break
        sleep(min(SEARCH_EVERY_SECONDS, max(search_wait - (now() - began), 0.0)))
    waited = (
        f" (waited {search_wait:g} seconds for the search index to show it)" if not hits else ""
    )
    raise LedgerExamplesRefused(
        f"searching {query!r} found {len(hits)} {kind} items, not one: "
        f"the pack's own seed writes them{waited}"
    )


def _find_all(run: _Run, **wait: Any) -> dict[str, str]:
    """Each name's one item, as the analyst reads the case: none or two stops the seed."""
    return {
        f.key: find_one(
            run,
            f.query,
            lambda n, f=f: (
                n.get("type") == f.type
                and all(
                    str(n.get("properties", {}).get(k, "")).casefold() == v.casefold()
                    for k, v in f.properties
                )
            ),
            f.type,
            **wait,
        )
        for f in words.FINDS
    }


def _purpose(run: _Run) -> str:
    """The purpose and the question, as the Author; the question's id."""
    held = run.ask(AUTHOR, "GET", "/purpose")
    if held.get("purpose"):
        run.kept("the case's purpose")
    else:
        run.ask(AUTHOR, "PUT", "/purpose", {"text": words.PURPOSE})
        run.made("the case's purpose")
    held = run.ask(AUTHOR, "GET", "/purpose")
    asked = next((q for q in held.get("questions", []) if q["text"] == words.QUESTION), None)
    if asked is not None:
        run.kept(f"question {words.QUESTION!r}")
        return str(asked["id"])
    after = run.ask(AUTHOR, "POST", "/purpose/questions", {"text": words.QUESTION}, ok=201)
    run.made(f"question {words.QUESTION!r}")
    return str(after["questions"][-1]["id"])


def _board(run: _Run, ids: dict[str, str]) -> None:
    boards = run.ask(ANALYST, "GET", "/boards")
    if any(b.get("name") == words.BOARD for b in boards):
        run.kept(f"the sketch {words.BOARD!r}")
        return
    body = {"name": words.BOARD, "start": "selection",
            "node_ids": [ids[k] for k in words.BOARD_ITEMS]}  # fmt: skip
    run.ask(ANALYST, "POST", "/boards", body, ok=201)
    run.made(f"the sketch {words.BOARD!r}")


def _result(run: _Run, ids: dict[str, str]) -> str:
    source, target = ids[words.RESULT_FROM], ids[words.RESULT_TO]
    listed = run.ask(ANALYST, "GET", "/results").get("results", [])
    for r in listed:
        inputs = r.get("inputs", {})
        if (r.get("kind") == "connections" and inputs.get("source") == source
                and inputs.get("target") == target):  # fmt: skip
            run.kept("the saved result")
            return str(r["id"])
    body = {"kind": "connections", "connections": {"source": source, "target": target}}
    saved = run.ask(ANALYST, "POST", "/results", body, ok=201)
    run.made("the saved result (how Petrov and Crescent Imports are connected)")
    return str(saved["id"])


def _dossier(run: _Run, ids: dict[str, str], question_id: str, result_id: str) -> str:
    listed = run.ask(ANALYST, "GET", "/dossiers").get("dossiers", [])
    held = next((d for d in listed if d["hypothesis"] == words.HYPOTHESIS), None)
    if held is None:
        body = {"hypothesis": words.HYPOTHESIS, "question_id": question_id}
        dossier_id = str(run.ask(ANALYST, "POST", "/dossiers", body, ok=201)["id"])
        run.made(f"the dossier {words.HYPOTHESIS!r}")
    else:
        dossier_id = str(held["id"])
        run.kept(f"the dossier {words.HYPOTHESIS!r}")
    where = f"/dossiers/{dossier_id}"
    view = run.ask(ANALYST, "GET", where)
    refs = {e["ref"] for e in view.get("entries", [])}
    for key, side, comment in words.ITEMS:
        if ids[key] not in refs:
            body = {"node_id": ids[key], "side": side, "comment": comment}
            run.ask(ANALYST, "POST", f"{where}/items", body, ok=201)
            run.made(f"dossier item {key} ({side})")
    if result_id not in refs:
        body = {"result_id": result_id, "side": words.RESULT_SIDE, "comment": words.RESULT_COMMENT}
        run.ask(ANALYST, "POST", f"{where}/results", body, ok=201)
        run.made("the saved result cited")
    view = run.ask(ANALYST, "GET", where)
    if view.get("conclusion") is None:
        text, confidence = words.CONCLUSION
        run.ask(ANALYST, "PUT", f"{where}/conclusion", {"text": text, "confidence": confidence})
        run.made("the dossier's conclusion")
    if view.get("status") == "working":
        run.ask(ANALYST, "POST", f"{where}/close", {"status": words.CLOSED_AS})
        run.made(f"the dossier closed as {words.CLOSED_AS}")
    view = run.ask(ANALYST, "GET", where)
    if view.get("published"):
        run.kept("the dossier's publication")
    else:
        run.ask(ANALYST, "POST", f"{where}/publish", ok=201)
        run.made("the dossier published")
    return dossier_id


def _answer(run: _Run, question_id: str, dossier_id: str) -> None:
    held = run.ask(AUTHOR, "GET", "/purpose")
    question = next(q for q in held["questions"] if q["id"] == question_id)
    if question.get("status") == "answered":
        run.kept("the question answered")
        return
    body = {"status": "answered", "dossiers": [dossier_id]}
    run.ask(AUTHOR, "PUT", f"/purpose/questions/{question_id}/status", body)
    run.made("the question answered by the dossier")


def seed_ledger_examples(case_id: str, call: Call, **wait: Any) -> Seeded:
    """Writes the case's worked examples through the routes `call` reaches. `wait` is
    `search_wait`, `sleep` and `now` of `find_one` (tests set them)."""
    run = _Run(case_id, call)
    ids = _find_all(run, **wait)  # every name known before the first write
    question_id = _purpose(run)
    _board(run, ids)
    result_id = _result(run, ids)
    dossier_id = _dossier(run, ids, question_id, result_id)
    _answer(run, question_id, dossier_id)
    return run.done


def lines(done: Seeded) -> list[str]:
    out = [f"Made: {what}." for what in done.made]
    out += [f"Already there, left as it is: {what}." for what in done.kept]
    return out or ["Nothing written."]


def main(
    argv: Sequence[str] | None = None,
) -> int:  # pragma: no cover - the in-process Conduit needs the stack
    parser = argparse.ArgumentParser(
        prog="python -m scripts.seed_ledger_examples", description=__doc__.split("\n\n")[0]
    )
    parser.add_argument(
        "--case-name", required=True, help="the case's name, as the pack's seed does"
    )
    parser.add_argument("--writer", default=WRITER, help="the case's Author (purpose, question)")
    parser.add_argument("--deployer", default=DEPLOYER, help="the analyst, an Editor of the case")
    parser.add_argument("--unit", default=UNIT, help="the demo case's unit, which both work in")
    args = parser.parse_args(argv)
    if args.writer == args.deployer:
        print("The Author and the analyst are two people: name a different --deployer.",
              file=sys.stderr)  # fmt: skip
        return 2

    from typing import cast

    from fastapi.testclient import TestClient
    from services.api.app import app, get_datasets, get_principal
    from services.api.dataset_scope import scope_to_case

    people = {
        AUTHOR: Principal(
            id=args.writer, clearance="OFFICIAL", org_unit=args.unit, roles=["analyst"]
        ),
        ANALYST: Principal(
            id=args.deployer, clearance="OFFICIAL", org_unit=args.unit, roles=["analyst"]
        ),
    }
    current = {"as": AUTHOR}
    with TestClient(app) as client:
        datasets = client.app.state.datasets  # type: ignore[attr-defined]
        app.dependency_overrides[get_principal] = lambda: people[AUTHOR]
        listed = client.get("/v1/investigations").json()
        app.dependency_overrides.clear()
        found = [c["id"] for c in listed if isinstance(c, dict) and c.get("name") == args.case_name]
        if len(found) != 1:
            print(f"Refused: {len(found)} cases named {args.case_name!r} are the Author's.",
                  file=sys.stderr)  # fmt: skip
            return 1
        case_id = cast(str, found[0])
        portal = client.portal
        assert portal is not None  # inside `with`, the client's event loop runs
        for key, who in list(people.items()):
            people[key] = portal.call(scope_to_case, who, case_id, datasets)
        app.dependency_overrides[get_principal] = lambda: people[current["as"]]
        app.dependency_overrides[get_datasets] = lambda: datasets

        def call(as_: str, method: str, path: str, json: Any) -> tuple[int, Any]:
            current["as"] = as_
            reply = client.request(method, path, json=json)
            return reply.status_code, (reply.json() if reply.content else None)

        try:
            done = seed_ledger_examples(case_id, call)
        except LedgerExamplesRefused as refused:
            print(f"Refused: {refused}", file=sys.stderr)
            return 1
        finally:
            app.dependency_overrides.clear()
    print("\n".join(lines(done)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
