"""Cyber intrusion's worked example (DEMO-C, 0.7.7): run after the pack's own seed
(`Dataset.after_seed`, as Operation Ledger's examples are), so the case opens on a story and not
on an empty graph.

    python -m scripts.seed_cyber_examples --case-name "Cyber intrusion (synthetic demo)"
        [--writer <id>] [--deployer <id>] [--unit <unit>]

Through the Conduit's own routes in-process, as two people (the machinery is
`scripts.seed_ledger_examples`'s: the same refusals, the same found-before-made rule, the same
personas): the case's **Author** (`--writer`, the demo admin) sets the purpose and the one question;
the case's **analyst** (`--deployer`, an Editor) saves "How are these connected?" from the
engineering workstation 192.0.2.14 to Harbour Kestrel, and starts the dossier, adds the phished
engineer, the control gateway and the first server for, cites the result, concludes, closes it as
Supported and publishes it. The question is marked answered by it.

Every item is found in the case's own search, exactly once, before anything is written; a second run
adds nothing. The API must be stopped first, as for the pack's own seed. Synthetic throughout
(rule 9); the words are `demo_fixtures.cyber_intrusion_story`'s and no name is new."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from typing import Any

from scripts.seed_ledger_examples import (
    ANALYST,
    AUTHOR,
    DEPLOYER,
    UNIT,
    WRITER,
    Call,
    LedgerExamplesRefused,
    Seeded,
    _Run,
    find_one,
    lines,
)

from demo_fixtures import cyber_intrusion
from demo_fixtures import cyber_intrusion_story as words
from schemas.domain import Principal

#: What the case is searched for, as the analyst reads it: (key, query, type, property, value).
FINDS: tuple[tuple[str, str, str, str, str], ...] = (
    ("host", "192.0.2.14", "Endpoint", "value_normalised", "192.0.2.14"),
    ("gateway", "192.0.2.57", "Endpoint", "value_normalised", "192.0.2.57"),
    ("server", "203.0.113.47", "Endpoint", "value_normalised", "203.0.113.47"),
    ("actor", cyber_intrusion.ACTOR, "ThreatActor", "name", cyber_intrusion.ACTOR),
    ("engineer", "Ferrand-Wyke", "Person", "family_name", "Ferrand-Wyke"),
)
#: The dossier's items: (key, side, comment).
ITEMS: tuple[tuple[str, str, str], ...] = (
    ("engineer", "for", "The phishing email reached her mailbox on 2 March, before any call."),
    ("gateway", "for", "The control gateway: BRINELOADER is recorded on it, a way into the plant."),
    ("server", "for", "The first command-and-control server, called on 3 March and 4 March."),
)  # fmt: skip


def _find_all(run: _Run, **wait: Any) -> dict[str, str]:
    return {
        key: find_one(
            run,
            query,
            lambda n, kind=kind, prop=prop, value=value: (
                n.get("type") == kind
                and str(n.get("properties", {}).get(prop, "")).casefold() == value.casefold()
            ),
            kind,
            **wait,
        )
        for key, query, kind, prop, value in FINDS
    }


def _purpose(run: _Run) -> str:
    held = run.ask(AUTHOR, "GET", "/purpose")
    if held.get("purpose"):
        run.kept("the case's purpose")
    else:
        run.ask(AUTHOR, "PUT", "/purpose", {"text": words.PURPOSE})
        run.made("the case's purpose")
    held = run.ask(AUTHOR, "GET", "/purpose")
    asked = next((q for q in held.get("questions", []) if q["text"] == words.QUESTION), None)
    if asked is not None:
        run.kept("the question")
        return str(asked["id"])
    after = run.ask(AUTHOR, "POST", "/purpose/questions", {"text": words.QUESTION}, ok=201)
    run.made("the question")
    return str(after["questions"][-1]["id"])


def _result(run: _Run, ids: dict[str, str]) -> str:
    source, target = ids["host"], ids["actor"]
    for r in run.ask(ANALYST, "GET", "/results").get("results", []):
        inputs = r.get("inputs", {})
        if (r.get("kind") == "connections" and inputs.get("source") == source
                and inputs.get("target") == target):  # fmt: skip
            run.kept("the saved result")
            return str(r["id"])
    body = {"kind": "connections", "connections": {"source": source, "target": target}}
    saved = run.ask(ANALYST, "POST", "/results", body, ok=201)
    run.made("the saved result (how the workstation is connected to Harbour Kestrel)")
    return str(saved["id"])


def _dossier(run: _Run, ids: dict[str, str], question_id: str, result_id: str) -> str:
    listed = run.ask(ANALYST, "GET", "/dossiers").get("dossiers", [])
    held = next((d for d in listed if d["hypothesis"] == words.HYPOTHESIS), None)
    if held is None:
        body = {"hypothesis": words.HYPOTHESIS, "question_id": question_id}
        dossier_id = str(run.ask(ANALYST, "POST", "/dossiers", body, ok=201)["id"])
        run.made("the dossier")
    else:
        dossier_id = str(held["id"])
        run.kept("the dossier")
    where = f"/dossiers/{dossier_id}"
    refs = {e["ref"] for e in run.ask(ANALYST, "GET", where).get("entries", [])}
    for key, side, comment in ITEMS:
        if ids[key] not in refs:
            run.ask(ANALYST, "POST", f"{where}/items",
                    {"node_id": ids[key], "side": side, "comment": comment}, ok=201)  # fmt: skip
            run.made(f"dossier item {key} ({side})")
    if result_id not in refs:
        body = {"result_id": result_id, "side": "for", "comment": words.RESULT_COMMENT}
        run.ask(ANALYST, "POST", f"{where}/results", body, ok=201)
        run.made("the saved result cited")
    view = run.ask(ANALYST, "GET", where)
    if view.get("conclusion") is None:
        text, confidence = words.CONCLUSION
        run.ask(ANALYST, "PUT", f"{where}/conclusion", {"text": text, "confidence": confidence})
        run.made("the dossier's conclusion")
    if view.get("status") == "working":
        run.ask(ANALYST, "POST", f"{where}/close", {"status": words.CLOSED_AS})
        run.made("the dossier closed as supported")
    if run.ask(ANALYST, "GET", where).get("published"):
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


def seed_cyber_examples(case_id: str, call: Call, **wait: Any) -> Seeded:
    """Writes the case's worked example through the routes `call` reaches (`wait`: see
    `seed_ledger_examples.find_one`)."""
    run = _Run(case_id, call)
    ids = _find_all(run, **wait)  # every item known before the first write
    question_id = _purpose(run)
    result_id = _result(run, ids)
    dossier_id = _dossier(run, ids, question_id, result_id)
    _answer(run, question_id, dossier_id)
    return run.done


def main(
    argv: Sequence[str] | None = None,
) -> int:  # pragma: no cover - the in-process Conduit needs the stack
    parser = argparse.ArgumentParser(
        prog="python -m scripts.seed_cyber_examples", description=__doc__.split("\n\n")[0]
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
            done = seed_cyber_examples(case_id, call)
        except LedgerExamplesRefused as refused:
            print(f"Refused: {refused}", file=sys.stderr)
            return 1
        finally:
            app.dependency_overrides.clear()
    print("\n".join(lines(done)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
