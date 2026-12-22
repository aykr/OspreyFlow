"""AS-14, personal limits (0.7.6 item 2.6; ADR-158 Amendment 2 and ADR-135 Amendment 19, approved
by the owner on 18 December 2026): a person may ask the model up to a set number of questions in
an hour and in a day. Past either, the question is refused in words that say when they may ask
again, nothing is sent to the model, and the refusal is recorded.

**Counted from AS-08's own rows.** Every call an Ask route makes is written to the audit log by
`model_calls.attributed` (action `model_call`, `job` `ask` or `pattern_ask`). The count is those
rows of this person, in the window, that went to an engine: a call the routing refused before
choosing one (`outcome: refused`) sent nothing and does not count. A question, a revision and an
Ask to search question all count; *Check what will be read* sends nothing and counts nothing.

**Checked by the Ask services before they read anything** (`QuestionsService._answer`,
`PatternAskService.ask`), so a refused question reads no material and calls no model. The routes
record the refusal (`REFUSAL_ACTION`) with the safeguard, the window and the limit, never the
question's words.

**The count is read, then the call made.** Two questions sent at the same moment by one person at
one under the limit can both be answered; the limit is a brake on volume, not a lock (said in
`2.6_ready.md`).
"""

from __future__ import annotations

import os
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal, Protocol

from pydantic import BaseModel

from .ask_trace import TraceCheck

#: The deployment's settings, read once at start; an unreadable one stops the start, in words.
PER_HOUR_VARIABLE = "OSPREY_ASK_LIMIT_PER_HOUR"
PER_DAY_VARIABLE = "OSPREY_ASK_LIMIT_PER_DAY"
#: The defaults, for the owner to confirm (`2.6_ready.md`): the safeguards concept's own example
#: ("5 of 40 this hour"), and five hours of it in a day.
DEFAULT_PER_HOUR = 40
DEFAULT_PER_DAY = 200
#: The jobs AS-08 files an Ask call under (`model_calls`): Ask the case and its revisions, and Ask
#: to search.
ASK_JOBS: tuple[str, ...] = ("ask", "pattern_ask")
#: The audit action of a refusal (classified with the reads and other actions in `audit_section`).
REFUSAL_ACTION = "ask_personal_limit_reached"

Per = Literal["hour", "day"]
_WINDOW: dict[Per, timedelta] = {"hour": timedelta(hours=1), "day": timedelta(days=1)}


class AskCounter(Protocol):
    """Where the person's Ask calls are counted: the audit store (`AuditWriter.ask_calls_since`)."""

    async def ask_calls_since(self, principal_id: str, since: datetime) -> list[datetime]: ...


class PersonalLimitReached(BaseModel):
    """429 `personal_limit_reached`: which window, its limit, when the person may ask again (the
    oldest call in the window leaves it then), and the words."""

    error: Literal["personal_limit_reached"] = "personal_limit_reached"
    per: Per
    limit: int
    again_at: datetime
    detail: str


class PersonalLimitReachedError(Exception):
    def __init__(self, *, per: Per, limit: int, again_at: datetime) -> None:
        self.per: Per = per
        self.limit = limit
        self.again_at = again_at
        noun = "question" if limit == 1 else "questions"
        self.words = (
            f"You have asked {limit} {noun} of the model in the last {per}, the most this "
            "deployment allows one person. Nothing was sent. You may ask again after "
            f"{again_at.astimezone(UTC):%H:%M} UTC"
            f"{'' if per == 'hour' else f' on {again_at.astimezone(UTC):%d %B}'}."
        )
        super().__init__(self.words)

    def body(self) -> PersonalLimitReached:
        return PersonalLimitReached(
            per=self.per, limit=self.limit, again_at=self.again_at, detail=self.words
        )


@dataclass(frozen=True)
class Standing:
    """Where a person stands before this question: their Ask calls in the last hour and day, and
    the limits. The trace says "Your limit: N of M this hour" with this question counted."""

    used_hour: int
    per_hour: int
    used_day: int
    per_day: int

    def trace_check(self) -> TraceCheck:
        return TraceCheck(
            check="personal_limit", result="passed", used=self.used_hour + 1, limit=self.per_hour
        )


class PersonalLimits:
    """The deployment's limits over its counter. `clock` is the Conduit's; a test replaces it."""

    def __init__(
        self,
        counter: AskCounter,
        *,
        per_hour: int,
        per_day: int,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._counter = counter
        self.per_hour = per_hour
        self.per_day = per_day
        self._clock = clock

    async def check(self, principal_id: str) -> Standing:
        """Refuses, before anything is read or sent, a question past either limit; else says where
        the person stands, for AS-17's "Your limit" check."""
        now = self._clock()
        day = await self._counter.ask_calls_since(principal_id, now - _WINDOW["day"])
        hour = [t for t in day if t >= now - _WINDOW["hour"]]
        for per, calls, limit in (("hour", hour, self.per_hour), ("day", day, self.per_day)):
            if len(calls) >= limit:
                # The call that, leaving the window, brings the count back under the limit.
                frees = sorted(calls)[len(calls) - limit]
                raise PersonalLimitReachedError(
                    per=per,  # type: ignore[arg-type]
                    limit=limit,
                    again_at=frees + _WINDOW[per],  # type: ignore[index]
                )
        return Standing(
            used_hour=len(hour), per_hour=self.per_hour, used_day=len(day), per_day=self.per_day
        )


class _NotCounted:
    async def ask_calls_since(self, principal_id: str, since: datetime) -> list[datetime]:
        return []


#: **Tests only.** Limits that count nothing, for the unit tests that build an Ask service with no
#: audit store. The app always builds both services with the deployment's limits over its audit
#: store (`test_ask_personal_limits.py` holds `app.py` to that).
NOT_COUNTED = PersonalLimits(_NotCounted(), per_hour=1, per_day=1)
NOT_COUNTED.per_hour = NOT_COUNTED.per_day = 2**31


def _read(env: Mapping[str, str], name: str, default: int) -> int:
    raw = env.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        value = int(raw.strip())
    except ValueError:
        raise ValueError(f"{name} is {raw!r}: it must be a whole number of questions, 1 or more.")
    if value < 1:
        raise ValueError(f"{name} is {raw!r}: it must be a whole number of questions, 1 or more.")
    return value


def limits_from_env(env: Mapping[str, str] | None = None) -> tuple[int, int]:
    """`(per_hour, per_day)` as the deployment sets them, else the defaults. A value that is not a
    whole number of 1 or more, or an hour's limit above the day's, stops the start in words."""
    source = os.environ if env is None else env
    per_hour = _read(source, PER_HOUR_VARIABLE, DEFAULT_PER_HOUR)
    per_day = _read(source, PER_DAY_VARIABLE, DEFAULT_PER_DAY)
    if per_hour > per_day:
        raise ValueError(
            f"{PER_HOUR_VARIABLE} ({per_hour}) is more than {PER_DAY_VARIABLE} ({per_day}): an "
            "hour's limit cannot be above the day's."
        )
    return per_hour, per_day


__all__: Sequence[str] = (
    "ASK_JOBS",
    "DEFAULT_PER_DAY",
    "DEFAULT_PER_HOUR",
    "NOT_COUNTED",
    "PER_DAY_VARIABLE",
    "PER_HOUR_VARIABLE",
    "REFUSAL_ACTION",
    "AskCounter",
    "PersonalLimitReached",
    "PersonalLimitReachedError",
    "PersonalLimits",
    "limits_from_env",
)
