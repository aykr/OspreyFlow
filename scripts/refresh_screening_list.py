"""Refreshes a subscribed screening list (`06_DECISIONS.md` ADR-133 decision 4, stage (c)) — the
operator's form of the Lists screen's *Refresh now*. Run as
`python -m scripts.refresh_screening_list "<list name>"`, with the Conduit's environment (it opens
the same stores the Conduit does, `services/api/run_resources.py`).

The list is read from its file in the ingest folder through its connector, admitted under rule
9 (synthetic only when every file is one of the repository's own; a real list only when this
device's `real_data_exceptions.yaml` names its dataset), applied as a new version, and every
customer of every case with a screening rule re-screened against the changed entries only, as each
rule's deployer. What happened is printed in words and recorded, as the route records it, with the
list's marking as it stood (ADR-146 Amendment 7). `--list` prints the subscriptions.

A list's schedule is ADR-133 stage (d)'s scheduled trigger: once set (`--schedule`, below), the
Conduit's own list scheduler (`services/api/list_schedule.ListRefreshExecutor`) runs each slot as
the person who set it; this command refreshes a list now.

**Subscribing and scheduling a Rules list, for a person (ADR-133 Amendment 15, decisions 4, 5 and 7;
the owner's word of 22 December 2026).** No route does either any more; the command does, for a
person named by `--as`:

    python -m scripts.refresh_screening_list "<list name>" --subscribe --source <connector> \
        --location <file in the ingest folder> [--dataset D] [--use U] --as <person>
    python -m scripts.refresh_screening_list "<list name>" --schedule daily|weekly --hour H \
        [--weekday D] --as <person>
    python -m scripts.refresh_screening_list "<list name>" --stop-schedule --as <person>

Each asks what the route asked, of `<person>`: that they can still sign in (`resolve_for_owner`),
hold `load_screening_lists` and are offered Rules and alerts; and that they are cleared for the list
(`ListClearance`). A list they are not cleared for is answered as a list never subscribed, and its
name is refused for a subscription in the route's words. Nothing changes on any refusal. The
schedule
then runs as `<person>`, as one set on the route did.

Each is recorded under the route's audit word, with the list's marking, **as run on the server**:
the
entry's principal is the operator's account (`operator:<host account>`), never `<person>`, and its
query says `run_on: server`, `operator` and `on_behalf_of`. Admin › Audit shows it as "Run on the
server by <operator> for <person>" (`audit_section.stream_entry`), so it never reads as if the
person
did it themselves.
"""

from __future__ import annotations

import argparse
import asyncio
import getpass
import sys

from pydantic import ValidationError
from services.api.config import ApiConfig
from services.api.list_schedule import ListScheduleRefused, check_list_schedule
from services.api.rules_place import opens_rules_place
from services.api.run_resources import build_run_resources
from services.api.screening import ListClearance
from services.api.screening_refresh import (
    ListNotSubscribed,
    ListRefused,
    Rescreener,
    check_location,
    refresh,
)
from services.resolve.trigger import service_principal

from schemas.monitoring import ListSchedule
from schemas.rights import Right, rights_for
from schemas.screening import ScreeningSubscriptionInput

#: The route's words for a name a hidden list holds (`subscribe_screening_list`).
NAME_TAKEN = "A list cannot be subscribed under that name; choose another."


async def _run(list_name: str | None) -> int:
    resources = await build_run_resources(ApiConfig.from_env())
    try:
        store = resources.screening_lists
        if list_name is None:
            for status in await store.subscriptions(cleared=None):
                failure = f" — {status.failure}" if status.failure else ""
                print(
                    f"{status.list_name}: {status.source}, version {status.version or 'none'}, "
                    f"{status.entries:,} entries{failure}"
                )
            return 0
        operator = service_principal(resources.handling_scheme).model_copy(
            update={"id": f"operator:{getpass.getuser()}"}
        )
        rescreen = Rescreener(
            rules=resources.typology_rules,
            datasets=resources.datasets_store,
            graph=resources.graph,
            scheme=resources.handling_scheme,
            alert_store=resources.alerts_store,
            audit=resources.audit,
            valkey=resources.valkey,
            principal_for_owner=resources.principal_resolver.resolve_for_owner,
            runner=operator,
        )
        try:
            update = await refresh(list_name, store=store, rescreen=rescreen)
        except ListNotSubscribed:
            print(f"No list is subscribed as “{list_name}”.", file=sys.stderr)
            return 2
        await resources.audit.record(
            principal=operator, action="screening_list_refreshed", investigation_id=None,
            resolved_query={"list_name": list_name, "outcome": update.outcome,
                            "version": update.version, "alerts": update.alerts,
                            **await store.audit_marking(list_name)},
            result_cardinality=update.alerts,
        )  # fmt: skip
        print(update.words)
        return 0 if update.outcome in ("updated", "unchanged") else 1
    finally:
        await resources.close()


def _never_subscribed(list_name: str) -> str:
    return f"No list is subscribed as “{list_name}”."


async def _act_for(args: argparse.Namespace) -> int:
    """`--subscribe`, `--schedule` or `--stop-schedule`, for `args.as_person` (Amendment 15)."""
    resources = await build_run_resources(ApiConfig.from_env())
    try:
        store, scheme = resources.screening_lists, resources.handling_scheme
        account = getpass.getuser()
        person = await resources.principal_resolver.resolve_for_owner(args.as_person)
        unchanged = "nothing was changed"
        if person is None:
            print(f"“{args.as_person}” cannot sign in now, so cannot be acted for: "
                  f"{unchanged}.", file=sys.stderr)  # fmt: skip
            return 1
        if Right.LOAD_SCREENING_LISTS not in rights_for(person.roles):
            print(f"“{person.id}” does not hold load_screening_lists: "
                  f"{unchanged}.", file=sys.stderr)  # fmt: skip
            return 1
        if not opens_rules_place(person.roles):
            print(f"“{person.id}” is not offered Rules and alerts, where Rules lists are kept: "
                  f"{unchanged}.", file=sys.stderr)  # fmt: skip
            return 1
        cleared = ListClearance.of(person, scheme)
        name = args.list_name
        # Decision 7, and the review's finding 1: recorded under the operator's account, never the
        # person's, but filed under the person's unit, so Admin › Audit shows it to that unit's
        # readers, as the route's entry was shown (`AuditWriter.record` keeps `org_unit`; the
        # stream's unit filter).
        operator = service_principal(scheme).model_copy(
            update={"id": f"operator:{account}", "org_unit": person.org_unit}
        )
        # Decision 7: plainly run on the server, by which operator account, and for whom.
        server = {"run_on": "server", "operator": account, "on_behalf_of": person.id}
        if args.subscribe:
            try:
                body = ScreeningSubscriptionInput(
                    list_name=name, source=args.source, location=args.location,
                    dataset=args.dataset, use=args.use,
                )  # fmt: skip
                check_location(body.location)
            except ValidationError as invalid:
                print(f"The subscription was not understood ({invalid.error_count()} problem(s)): "
                      f"{unchanged}.", file=sys.stderr)  # fmt: skip
                return 1
            except ListRefused as refused:
                print(str(refused), file=sys.stderr)
                return 1
            if await store.hidden(name, cleared=cleared):
                print(NAME_TAKEN, file=sys.stderr)
                return 1
            status = await store.subscribe(body, person.id, synthetic=False)
            await resources.audit.record(
                principal=operator, action="screening_list_subscribed", investigation_id=None,
                resolved_query={**body.model_dump(mode="json"),
                                **await store.audit_marking(name), **server},
                result_cardinality=1,
            )  # fmt: skip
            print(f"“{status.list_name}” is subscribed through {status.source}, for {person.id}. "
                  "Nothing is read until it is refreshed.")  # fmt: skip
            return 0
        # The schedule is read and checked first (the review's finding 6), so a schedule that
        # cannot be kept is refused in the same words whether the list is missing or hidden from
        # the person.
        try:
            schedule = None if args.stop_schedule else ListSchedule(
                every=args.schedule, hour=args.hour, weekday=args.weekday
            )  # fmt: skip
            if schedule is not None:
                check_list_schedule(schedule)
        except ValidationError as invalid:
            print(f"That schedule was not understood ({invalid.error_count()} problem(s)): "
                  f"{unchanged}.", file=sys.stderr)  # fmt: skip
            return 1
        except ListScheduleRefused as refused:
            print(str(refused), file=sys.stderr)
            return 1
        if await store.hidden(name, cleared=cleared):
            print(_never_subscribed(name), file=sys.stderr)
            return 2
        try:
            updated = await store.set_schedule(name, schedule, person.id)
        except ListScheduleRefused as refused:
            print(str(refused), file=sys.stderr)
            return 1
        except LookupError:
            print(_never_subscribed(name), file=sys.stderr)
            return 2
        await resources.audit.record(
            principal=operator, action="screening_list_schedule_set", investigation_id=None,
            resolved_query={"list_name": name,
                            "schedule": schedule.model_dump() if schedule else None,
                            **await store.audit_marking(name), **server},
            result_cardinality=1,
        )  # fmt: skip
        words = updated.schedule_words
        print(f"“{name}” is refreshed {words}, as {person.id}." if words
              else f"“{name}” is refreshed by hand only.")  # fmt: skip
        return 0
    finally:
        await resources.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m scripts.refresh_screening_list")
    parser.add_argument("list_name", nargs="?")
    parser.add_argument("--list", action="store_true", help="print the subscriptions")
    change = parser.add_mutually_exclusive_group()
    change.add_argument("--subscribe", action="store_true",
                        help="subscribe the list, or change its subscription, "
                             "for --as")  # fmt: skip
    change.add_argument("--schedule", choices=("daily", "weekly"),
                        help="refresh the list every day or week, as --as")  # fmt: skip
    change.add_argument("--stop-schedule", action="store_true",
                        help="refresh the list by hand only")  # fmt: skip
    parser.add_argument("--source", help="with --subscribe: the list's connector")
    parser.add_argument("--location", help="with --subscribe: its file in the ingest folder")
    parser.add_argument("--dataset",
                        help="with --subscribe: the real dataset it is, "
                             "if not synthetic")  # fmt: skip
    parser.add_argument("--use", default="local_development",
                        help="with --subscribe: the use admitted")  # fmt: skip
    parser.add_argument("--hour", type=int, help="with --schedule: the hour, UK time")
    parser.add_argument("--weekday", type=int, help="with --schedule weekly: 1 (Monday) to 7")
    parser.add_argument("--as", dest="as_person",
                        help="the person a change is made for, "
                             "who must hold the route's right")  # fmt: skip
    args = parser.parse_args(argv if argv is not None else sys.argv[1:])
    changing = args.subscribe or args.schedule is not None or args.stop_schedule
    if changing:
        if args.list or not args.list_name:
            parser.error("name one list to change")
        if not args.as_person:
            parser.error("say whom the change is for, with --as <person>")
        if args.subscribe and not (args.source and args.location):
            parser.error("--subscribe needs --source and --location")
        if args.schedule is not None and args.hour is None:
            parser.error("--schedule needs --hour")
        return asyncio.run(_act_for(args))
    if args.as_person:
        parser.error("--as is for --subscribe, --schedule or --stop-schedule; "
                     "a refresh runs as the operator")
    if not args.list and not args.list_name:
        parser.error("name a list, or give --list")
    return asyncio.run(_run(None if args.list else args.list_name))


if __name__ == "__main__":
    raise SystemExit(main())
