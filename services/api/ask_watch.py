"""The Ask watch (AS-15) and its own control (AS-16): 0.7.6 item 4.2, `06_DECISIONS.md` ADR-158
Amendment 3 (draft) and ADR-112 Amendment 17 (draft); the owner's rulings 2, 3, 4, 7, 8 and 14 of
4 December 2026.

**What it watches.** Six watches, each with on or off and a threshold, **every one off until a
deployment turns it on** (ruling 14). Each counts one person's use of Ask over its window, from the
audit rows the Ask routes already write (AS-08's `model_call`, `ask_question`, AS-12's
`ask_material_flagged`) or from the word list's own matches, and raises an alert when the figure
passes the threshold:

- Volume: their Ask calls in an hour (`model_call`, jobs `ask` and `pattern_ask`, not refused);
- Breadth: the distinct cases they asked whole-case questions in, in a day (`ask_question`,
  `read_from` `case`);
- Refusals: their refusals in an hour (`model_call` refused; `ask_material_flagged` with no
  question id, a question refused for planted instructions);
- Flagged material: questions that read something AS-12 flagged, in a day;
- Listed word: a word on the list in a question as asked or an answer as given, in a day;
- Hosted use: answers by a hosted engine (an engine named, not `local`), in a day.

Model quality (the share of dropped source numbers per model) is not built: it needs per-answer
citation figures that are item 2.5's trace's.

**Counted in the store's own SQL** over `audit_log`, never by loading rows into the Conduit. Only
rows after the person's last alert on that watch count, so a closed alert is not raised again from
the rows it already covered; and no second alert is raised for a watch and person while one is open
within the watch's window. Counting and raising are one transaction under a lock per watch and
person.

**What an alert holds:** when, the watch, the person's account id, the figure and its threshold, the
cases by id and, for a word, the word, where it was found and the question's id. Never a question's
or an answer's words. The word check stores the same and nothing more.

**Where it runs:** after each Ask call's audit rows (Ask the case, a revision, Ask to search;
answered or refused), and only the watches that are on: with every watch off it reads the settings
and nothing else. **It fails closed**, as the audit stream does: a watch that cannot be told raises
`AskWatchUnavailable` (503), so no answer is given that the watch did not see.

**AS-16.** Only a holder of `watch_ask` reads any of this: the routes' right, and the store's own
(rule 3): every read and write a person makes here takes that person as `reader` and is refused
before any SQL when they do not hold the right (`WatchRightRequired`, the route's own 403 words), so
a route that lost its check still answers nothing (0.7.6 item 4.1). The watch itself reads the
settings and the word list as the system (`settings`, `listed_words`), never for a person. A
holder's own use is watched like anyone's; nobody closes an alert about themselves, refused in
the store's own `UPDATE` and by the table's own check. Every change to a watch, a threshold or the
word list is recorded with who, which, from what, to what and when. Alerts are kept: nothing here
deletes one (their retention is the owner's open point, the DPIA's).
"""

from __future__ import annotations

import asyncio
import json
import re
import unicodedata
from collections.abc import AsyncIterator, Iterable, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from enum import StrEnum
from typing import Any, Literal, Protocol

import asyncpg
from pydantic import BaseModel, Field, model_validator

from conduit_common.identity import new_id
from schemas.domain import Principal
from schemas.rights import Right, rights_for

from .audit import AuditWriteError

FoundIn = Literal["question", "answer"]
Found = tuple[str, FoundIn]

#: The Ask jobs of AS-08's rows: Ask the case (and its revisions) and Ask to search.
ASK_JOBS = ("ask", "pattern_ask")
#: The engine the deployment runs itself; any other named engine is hosted (ADR-135).
LOCAL_ENGINE = "local"
MAX_WORD_CHARS = 100
MAX_THRESHOLD = 100_000


class Watch(StrEnum):
    VOLUME = "volume"
    BREADTH = "breadth"
    REFUSALS = "refusals"
    FLAGGED_MATERIAL = "flagged_material"
    LISTED_WORD = "listed_word"
    HOSTED_USE = "hosted_use"

    @property
    def window(self) -> timedelta:
        return _RULES[self].window

    @property
    def default_threshold(self) -> int:
        return _RULES[self].threshold


@dataclass(frozen=True)
class _Rule:
    window: timedelta
    threshold: int
    says: str


HOUR, DAY = timedelta(hours=1), timedelta(days=1)
_RULES: dict[Watch, _Rule] = {
    Watch.VOLUME: _Rule(HOUR, 30, "A person's Ask questions in an hour pass the threshold"),
    Watch.BREADTH: _Rule(DAY, 5, "A person asks whole-case questions in more cases than the "
                                 "threshold in a day"),
    Watch.REFUSALS: _Rule(HOUR, 5, "A person meets more refusals than the threshold in an hour"),
    Watch.FLAGGED_MATERIAL: _Rule(DAY, 0, "A question read something flagged as planted "
                                          "instructions"),
    Watch.LISTED_WORD: _Rule(DAY, 0, "A word on the list is in a question or an answer"),
    Watch.HOSTED_USE: _Rule(DAY, 0, "A question is answered by a hosted engine"),
}  # fmt: skip


class WatchSetting(BaseModel):
    """One watch as a deployment has it: off with its default threshold until someone changes it."""

    watch: Watch
    active: bool = False
    threshold: int = Field(ge=0, le=MAX_THRESHOLD)
    window_hours: int = 0
    says: str = ""
    changed_by: str | None = None
    changed_at: datetime | None = None

    def model_post_init(self, _: Any) -> None:
        self.window_hours = int(self.watch.window.total_seconds() // 3600)
        self.says = _RULES[self.watch].says


def default_setting(watch: Watch) -> WatchSetting:
    return WatchSetting(watch=watch, threshold=watch.default_threshold)


class WatchWord(BaseModel):
    word: str
    added_by: str
    added_at: datetime


class AskWatchAlert(BaseModel):
    """An alert, by names, counts and ids alone: never a question's or an answer's words."""

    id: str
    raised_at: datetime
    watch: Watch
    #: The person's account id; their name is resolved for the holder who reads it.
    person: str
    person_name: str | None = None
    figure: int
    threshold: int
    window_hours: int
    case_ids: list[str]
    word: str | None = None
    found_in: FoundIn | None = None
    question_id: str | None = None
    closed_at: datetime | None = None
    closed_by: str | None = None
    closed_by_name: str | None = None
    close_reason: str | None = None


class AskWatchChange(BaseModel):
    """One change, as recorded: who, when, which watch's setting or which word, from and to."""

    changed_at: datetime
    changed_by: str
    changed_by_name: str | None = None
    watch: Watch | None = None
    field: Literal["active", "threshold", "word_added", "word_removed"]
    before: bool | int | str | None = None
    after: bool | int | str | None = None


class AskWatchUnavailable(Exception):
    """The watch could not be told or read: the answer is refused, as an unaudited one is."""

    words = (
        "The Ask watch could not be reached, so no answer is given. Try again in a few minutes; "
        "if it goes on, tell your administrator."
    )

    def __init__(self, cause: str = "") -> None:
        super().__init__(cause or self.words)


class AskWatchRefused(Exception):
    """A change or a close the store refuses, in words."""

    status = 422
    error = "ask_watch_refused"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class WatchValueRefused(AskWatchRefused):
    error = "watch_value_refused"


class WordAlreadyListed(AskWatchRefused):
    status, error = 409, "word_already_listed"


class WordNotListed(AskWatchRefused):
    status, error = 404, "word_not_listed"


class AlertNotFound(AskWatchRefused):
    status, error = 404, "alert_not_found"


class AlertAlreadyClosed(AskWatchRefused):
    status, error = 409, "alert_already_closed"


class WatchRightRequired(AskWatchRefused):
    """The reader does not hold `watch_ask`: refused by the store itself, before any SQL (rule 3),
    answered by the route in the very words of its own check (`require_right`: 403
    `right_required`, the right named), so a refusal here and there cannot be told apart."""

    status, error = 403, "right_required"

    def __init__(self) -> None:
        super().__init__(Right.WATCH_ASK.value)


def holder(reader: Principal) -> str:
    """The reader's account id, when they hold `watch_ask` (as `require_right` reads it: their
    token's roles); `WatchRightRequired` otherwise. Every person's read and write of the store asks
    this first."""
    if Right.WATCH_ASK not in rights_for(reader.roles):
        raise WatchRightRequired()
    return reader.id


class AlertAboutYourself(AskWatchRefused):
    status, error = 403, "alert_about_yourself"

    def __init__(self) -> None:
        super().__init__(
            "You cannot close an alert about yourself: another holder of the Ask watch must "
            "close it"
        )


# --- the word list -------------------------------------------------------------------------------


def listed_word(word: str) -> str:
    """A word or phrase as the list keeps it: NFKC, any case folded, spaces made one. Refused when
    it holds no letter or digit, or is too long."""
    kept = " ".join(unicodedata.normalize("NFKC", word).casefold().split())
    if not any(c.isalnum() for c in kept):
        raise WatchValueRefused("A listed word needs at least one letter or digit")
    if len(kept) > MAX_WORD_CHARS:
        raise WatchValueRefused(f"A listed word is at most {MAX_WORD_CHARS} characters")
    return kept


def _pattern(word: str) -> re.Pattern[str]:
    words = [re.escape(w) for w in word.split()]
    return re.compile(r"(?<!\w)" + r"\s+".join(words) + r"(?!\w)")


def matches(words: Iterable[str], texts: Iterable[tuple[FoundIn, str]]) -> list[Found]:
    """Each listed word found, as a whole word in any case, in each text: (word, where), once per
    word and place, in the order of the texts and then of the list. The texts are read here and
    nothing of them is kept."""
    listed = list(words)
    found: list[Found] = []
    for where, text in texts:
        folded = unicodedata.normalize("NFKC", text).casefold()
        for word in listed:
            if (word, where) not in found and _pattern(word).search(folded):
                found.append((word, where))
    return found


# --- the store -----------------------------------------------------------------------------------


class AskWatchStore(Protocol):
    """Every method a person reaches takes them as `reader` and refuses one without `watch_ask`
    (`holder`); `settings`, `listed_words` and `evaluate` are the watch's own, run as the system
    after an Ask call."""

    async def settings(self) -> list[WatchSetting]: ...
    async def listed_words(self) -> list[str]: ...
    async def watches(self, *, reader: Principal) -> list[WatchSetting]: ...
    async def set_watch(
        self,
        watch: Watch,
        *,
        reader: Principal,
        active: bool | None = None,
        threshold: int | None = None,
    ) -> WatchSetting: ...
    async def words(self, *, reader: Principal) -> list[WatchWord]: ...
    async def add_word(self, word: str, *, reader: Principal) -> WatchWord: ...
    async def remove_word(self, word: str, *, reader: Principal) -> None: ...
    async def changes(self, *, reader: Principal) -> list[AskWatchChange]: ...
    async def alerts(self, *, reader: Principal) -> list[AskWatchAlert]: ...
    async def close_alert(
        self, alert_id: str, *, reader: Principal, reason: str
    ) -> AskWatchAlert: ...
    async def evaluate(
        self,
        setting: WatchSetting,
        principal_id: str,
        case_id: str | None,
        now: datetime,
        *,
        question_id: str | None = None,
        found: Sequence[Found] = (),
    ) -> AskWatchAlert | None: ...
    async def period_figures(
        self, start: date, end: date, *, reader: Principal
    ) -> PeriodFigures: ...
    async def period_people(
        self, start: date, end: date, *, reader: Principal
    ) -> list[tuple[str, Watch, int]]: ...


# --- a period's figures, for the assurance report (0.7.6 item 4.3; ADR-158 Amendment 5) -----------

#: The longest period a report covers, as Admin › Models' usage (`model_usage.MAX_PERIOD_DAYS`).
MAX_PERIOD_DAYS = 366


def period_bounds(start: date, end: date) -> tuple[datetime, datetime]:
    """Whole UTC days, the last included: from the first day's start to the day after the last, the
    end excluded. A period backwards, or longer than a year and a day, is refused in words."""
    if start > end:
        raise WatchValueRefused("The period's first day must be on or before its last day.")
    if (end - start).days + 1 > MAX_PERIOD_DAYS:
        raise WatchValueRefused(
            f"A period is at most {MAX_PERIOD_DAYS} days; choose a shorter one."
        )
    after = end + timedelta(days=1)
    return datetime.combine(start, time(), UTC), datetime.combine(after, time(), UTC)


@dataclass(frozen=True)
class PeriodFigures:
    """What Ask's safeguards did in a period, counted across every person and case: never a row, a
    person, a case or a question. `models` is (engine, model, Ask calls answered), sorted; `alerts`
    is (raised in the period, of those closed now) for each watch that raised one."""

    answered: int
    refused: int
    flagged_answered: int
    flagged_refused: int
    revisions: int
    hosted: int
    words_question: int
    words_answer: int
    models: list[tuple[str | None, str | None, int]]
    alerts: dict[Watch, tuple[int, int]]


def _model_key(m: tuple[str | None, str | None, int]) -> tuple[str, str]:
    return (m[0] or "", m[1] or "")


def _check_threshold(threshold: int | None) -> None:
    if threshold is not None and not 0 <= threshold <= MAX_THRESHOLD:
        raise WatchValueRefused(f"A threshold is a whole number from 0 to {MAX_THRESHOLD}")


def _check_reason(reason: str) -> str:
    kept = reason.strip()
    if not kept:
        raise WatchValueRefused("Say why the alert is closed")
    return kept


_BOOTSTRAP_SQL = """
CREATE TABLE IF NOT EXISTS ask_watch_settings (
    watch TEXT PRIMARY KEY,
    active BOOLEAN NOT NULL,
    threshold INTEGER NOT NULL CHECK (threshold >= 0),
    changed_by TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_watch_words (
    word TEXT PRIMARY KEY CHECK (word <> ''),
    added_by TEXT NOT NULL,
    added_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_watch_changes (
    id BIGSERIAL PRIMARY KEY,
    changed_at TIMESTAMPTZ NOT NULL,
    changed_by TEXT NOT NULL,
    watch TEXT,
    field TEXT NOT NULL,
    before JSONB,
    after JSONB
);
CREATE TABLE IF NOT EXISTS ask_watch_word_matches (
    id BIGSERIAL PRIMARY KEY,
    found_at TIMESTAMPTZ NOT NULL,
    principal_id TEXT NOT NULL,
    investigation_id TEXT,
    question_id TEXT,
    word TEXT NOT NULL,
    found_in TEXT NOT NULL CHECK (found_in IN ('question', 'answer'))
);
CREATE INDEX IF NOT EXISTS ask_watch_word_matches_person_idx
    ON ask_watch_word_matches (principal_id, found_at);
CREATE TABLE IF NOT EXISTS ask_watch_alerts (
    id TEXT PRIMARY KEY,
    raised_at TIMESTAMPTZ NOT NULL,
    watch TEXT NOT NULL,
    principal_id TEXT NOT NULL,
    figure INTEGER NOT NULL,
    threshold INTEGER NOT NULL,
    case_ids TEXT[] NOT NULL,
    word TEXT,
    found_in TEXT,
    question_id TEXT,
    closed_at TIMESTAMPTZ,
    closed_by TEXT,
    close_reason TEXT,
    -- AS-16: nobody closes an alert about themselves, and a close names who and why.
    CHECK (closed_at IS NULL OR (closed_by IS NOT NULL AND close_reason IS NOT NULL
                                 AND closed_by <> principal_id))
);
CREATE INDEX IF NOT EXISTS ask_watch_alerts_person_idx
    ON ask_watch_alerts (watch, principal_id, raised_at DESC);
"""

#: Each count over its rows of `audit_log`: $1 the person, $2 since (exclusive), $3 until. The
#: figure and the distinct cases it covers, in one statement.
_JOBS = "resolved_query->>'job' IN ('ask', 'pattern_ask')"
_COUNTS: dict[Watch, str] = {
    Watch.VOLUME: (
        "SELECT count(*) AS figure, {cases} FROM audit_log WHERE {who} AND action = 'model_call' "
        f"AND {_JOBS} AND coalesce(resolved_query->>'outcome', '') <> 'refused'"
    ),
    Watch.BREADTH: (
        "SELECT count(DISTINCT investigation_id) AS figure, {cases} FROM audit_log WHERE {who} "
        "AND action = 'ask_question' AND resolved_query->>'read_from' = 'case'"
    ),
    Watch.REFUSALS: (
        "SELECT count(*) AS figure, {cases} FROM audit_log WHERE {who} AND ("
        f"(action = 'model_call' AND {_JOBS} AND resolved_query->>'outcome' = 'refused') OR "
        "(action = 'ask_material_flagged' AND resolved_query->>'question_id' IS NULL))"
    ),
    Watch.FLAGGED_MATERIAL: (
        "SELECT count(*) AS figure, {cases} FROM audit_log WHERE {who} "
        "AND action = 'ask_material_flagged'"
    ),
    Watch.HOSTED_USE: (
        "SELECT count(*) AS figure, {cases} FROM audit_log WHERE {who} AND action = 'model_call' "
        f"AND {_JOBS} AND resolved_query->>'outcome' = 'answered' "
        "AND resolved_query->>'engine' IS NOT NULL AND resolved_query->>'engine' <> 'local'"
    ),
    Watch.LISTED_WORD: (
        "SELECT count(*) AS figure, {cases} FROM ask_watch_word_matches "
        "WHERE principal_id = $1 AND found_at > $2 AND found_at <= $3"
    ),
}
_COUNT_SQL: dict[Watch, str] = {
    watch: sql.format(
        cases="coalesce(array_agg(DISTINCT investigation_id) "
        "FILTER (WHERE investigation_id IS NOT NULL), '{}') AS cases",
        who="principal_id = $1 AND recorded_at > $2 AND recorded_at <= $3",
    )
    for watch, sql in _COUNTS.items()
}

#: The report's figures over a period: $1 its start (included), $2 its end (excluded). Each is the
#: store's own count; nothing of a row leaves the database.
_ANSWERED = f"action = 'model_call' AND {_JOBS} AND resolved_query->>'outcome' = 'answered'"
_PERIOD_SQL = (
    f"SELECT count(*) FILTER (WHERE {_ANSWERED}) AS answered, "
    f"count(*) FILTER (WHERE action = 'model_call' AND {_JOBS} "
    "AND resolved_query->>'outcome' = 'refused') AS refused, "
    "count(*) FILTER (WHERE action = 'ask_material_flagged' "
    "AND resolved_query->>'question_id' IS NOT NULL) AS flagged_answered, "
    "count(*) FILTER (WHERE action = 'ask_material_flagged' "
    "AND resolved_query->>'question_id' IS NULL) AS flagged_refused, "
    "count(*) FILTER (WHERE action = 'revise_question') AS revisions, "
    f"count(*) FILTER (WHERE {_ANSWERED} AND resolved_query->>'engine' IS NOT NULL "
    "AND resolved_query->>'engine' <> 'local') AS hosted "
    "FROM audit_log WHERE recorded_at >= $1 AND recorded_at < $2 "
    "AND action IN ('model_call', 'ask_material_flagged', 'revise_question')"
)
_PERIOD_MODELS_SQL = (
    "SELECT resolved_query->>'engine' AS engine, resolved_query->>'model' AS model, "
    f"count(*) AS answered FROM audit_log WHERE recorded_at >= $1 AND recorded_at < $2 "
    f"AND {_ANSWERED} GROUP BY 1, 2"
)
_PERIOD_WORDS_SQL = (
    "SELECT count(*) FILTER (WHERE found_in = 'question') AS question, "
    "count(*) FILTER (WHERE found_in = 'answer') AS answer "
    "FROM ask_watch_word_matches WHERE found_at >= $1 AND found_at < $2"
)
_PERIOD_ALERTS_SQL = (
    "SELECT watch, count(*) AS raised, count(*) FILTER (WHERE closed_at IS NOT NULL) AS closed "
    "FROM ask_watch_alerts WHERE raised_at >= $1 AND raised_at < $2 GROUP BY watch"
)
_PERIOD_PEOPLE_SQL = (
    "SELECT principal_id, watch, count(*) AS alerts FROM ask_watch_alerts "
    "WHERE raised_at >= $1 AND raised_at < $2 GROUP BY principal_id, watch"
)

_ALERT_COLUMNS = (
    "id, raised_at, watch, principal_id, figure, threshold, case_ids, word, found_in, question_id, "
    "closed_at, closed_by, close_reason"
)


def _alert(row: asyncpg.Record) -> AskWatchAlert:
    watch = Watch(row["watch"])
    return AskWatchAlert(
        id=row["id"], raised_at=row["raised_at"], watch=watch, person=row["principal_id"],
        figure=row["figure"], threshold=row["threshold"],
        window_hours=int(watch.window.total_seconds() // 3600), case_ids=list(row["case_ids"]),
        word=row["word"], found_in=row["found_in"], question_id=row["question_id"],
        closed_at=row["closed_at"], closed_by=row["closed_by"], close_reason=row["close_reason"],
    )  # fmt: skip


def _since(watch: Watch, now: datetime, last_alert: datetime | None) -> datetime:
    start = now - watch.window
    return max(start, last_alert) if last_alert is not None else start


class PostgresAskWatchStore:
    """The watch's own tables on the Conduit's database, beside `audit_log`, which it reads."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @property
    def pool(self) -> asyncpg.Pool:
        return self._pool

    @classmethod
    async def connect(cls, dsn: str) -> PostgresAskWatchStore:
        # Bounded, as every store here is
        # (`test_app_lifespan_does_not_reopen_the_unbounded_pool_ceiling`).
        pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=4)
        async with pool.acquire() as conn:
            await conn.execute(_BOOTSTRAP_SQL)
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    async def watches(self, *, reader: Principal) -> list[WatchSetting]:
        holder(reader)
        return await self.settings()

    async def settings(self) -> list[WatchSetting]:
        """The watch's own read, as the system, after each Ask call (and a holder's, through
        `watches`): never a person's directly."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT watch, active, threshold, changed_by, changed_at FROM ask_watch_settings"
            )
        stored = {r["watch"]: r for r in rows}
        out = []
        for watch in Watch:
            r = stored.get(watch.value)
            out.append(
                default_setting(watch)
                if r is None
                else WatchSetting(
                    watch=watch, active=r["active"], threshold=r["threshold"],
                    changed_by=r["changed_by"], changed_at=r["changed_at"],
                )  # fmt: skip
            )
        return out

    async def set_watch(
        self,
        watch: Watch,
        *,
        reader: Principal,
        active: bool | None = None,
        threshold: int | None = None,
    ) -> WatchSetting:
        by = holder(reader)
        _check_threshold(threshold)
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext('ask_watch_settings'))")
            row = await conn.fetchrow(
                "SELECT active, threshold FROM ask_watch_settings WHERE watch = $1", watch.value
            )
            before = (
                (row["active"], row["threshold"]) if row is not None
                else (False, watch.default_threshold)
            )  # fmt: skip
            after = (
                before[0] if active is None else active,
                before[1] if threshold is None else threshold,
            )
            now = await conn.fetchval("SELECT now()")
            await conn.execute(
                "INSERT INTO ask_watch_settings (watch, active, threshold, changed_by, changed_at) "
                "VALUES ($1, $2, $3, $4, $5) ON CONFLICT (watch) DO UPDATE SET active = $2, "
                "threshold = $3, changed_by = $4, changed_at = $5",
                watch.value, after[0], after[1], by, now,
            )  # fmt: skip
            for field, old, new in (("active", before[0], after[0]),
                                    ("threshold", before[1], after[1])):  # fmt: skip
                if old != new:
                    await conn.execute(
                        "INSERT INTO ask_watch_changes (changed_at, changed_by, watch, field, "
                        "before, after) VALUES ($1, $2, $3, $4, $5, $6)",
                        now, by, watch.value, field, json.dumps(old), json.dumps(new),
                    )  # fmt: skip
        return WatchSetting(watch=watch, active=after[0], threshold=after[1], changed_by=by,
                            changed_at=now)  # fmt: skip

    async def listed_words(self) -> list[str]:
        """The watch's own read of the list, as the system, for the word check: the words alone."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch("SELECT word FROM ask_watch_words ORDER BY word")
        return [r["word"] for r in rows]

    async def words(self, *, reader: Principal) -> list[WatchWord]:
        holder(reader)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT word, added_by, added_at FROM ask_watch_words ORDER BY word"
            )
        return [WatchWord(word=r["word"], added_by=r["added_by"], added_at=r["added_at"])
                for r in rows]  # fmt: skip

    async def add_word(self, word: str, *, reader: Principal) -> WatchWord:
        by = holder(reader)
        kept = listed_word(word)
        async with self._pool.acquire() as conn, conn.transaction():
            row = await conn.fetchrow(
                "INSERT INTO ask_watch_words (word, added_by, added_at) VALUES ($1, $2, now()) "
                "ON CONFLICT (word) DO NOTHING RETURNING word, added_by, added_at",
                kept, by,
            )  # fmt: skip
            if row is None:
                raise WordAlreadyListed(f"{kept} is already on the list")
            await conn.execute(
                "INSERT INTO ask_watch_changes (changed_at, changed_by, field, before, after) "
                "VALUES ($1, $2, 'word_added', NULL, $3)",
                row["added_at"], by, json.dumps(kept),
            )  # fmt: skip
        return WatchWord(word=row["word"], added_by=row["added_by"], added_at=row["added_at"])

    async def remove_word(self, word: str, *, reader: Principal) -> None:
        by = holder(reader)
        kept = listed_word(word)
        async with self._pool.acquire() as conn, conn.transaction():
            gone = await conn.fetchval(
                "DELETE FROM ask_watch_words WHERE word = $1 RETURNING word", kept
            )
            if gone is None:
                raise WordNotListed(f"{kept} is not on the list")
            await conn.execute(
                "INSERT INTO ask_watch_changes (changed_at, changed_by, field, before, after) "
                "VALUES (now(), $1, 'word_removed', $2, NULL)",
                by, json.dumps(kept),
            )  # fmt: skip

    async def changes(self, *, reader: Principal) -> list[AskWatchChange]:
        holder(reader)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT changed_at, changed_by, watch, field, before, after FROM ask_watch_changes "
                "ORDER BY changed_at DESC, id DESC"
            )
        return [
            AskWatchChange(
                changed_at=r["changed_at"], changed_by=r["changed_by"],
                watch=Watch(r["watch"]) if r["watch"] is not None else None, field=r["field"],
                before=json.loads(r["before"]) if r["before"] is not None else None,
                after=json.loads(r["after"]) if r["after"] is not None else None,
            )  # fmt: skip
            for r in rows
        ]

    async def alerts(self, *, reader: Principal) -> list[AskWatchAlert]:
        holder(reader)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(
                f"SELECT {_ALERT_COLUMNS} FROM ask_watch_alerts ORDER BY raised_at DESC, id DESC"
            )
        return [_alert(r) for r in rows]

    async def close_alert(
        self, alert_id: str, *, reader: Principal, reason: str
    ) -> AskWatchAlert:
        """Closed only by a holder, when open and not about the closer: the last two in the
        `UPDATE`'s own `WHERE`. Nothing is closed otherwise, and the refusal says which."""
        by = holder(reader)
        kept = _check_reason(reason)
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                "UPDATE ask_watch_alerts SET closed_at = now(), closed_by = $2, close_reason = $3 "
                "WHERE id = $1 AND closed_at IS NULL AND principal_id <> $2 "
                f"RETURNING {_ALERT_COLUMNS}",
                alert_id, by, kept,
            )  # fmt: skip
            if row is not None:
                return _alert(row)
            why = await conn.fetchrow(
                "SELECT principal_id, closed_at FROM ask_watch_alerts WHERE id = $1", alert_id
            )
        if why is None:
            raise AlertNotFound("No alert by that id")
        if why["principal_id"] == by:
            raise AlertAboutYourself()
        raise AlertAlreadyClosed("That alert is already closed")

    async def figure(
        self, watch: Watch, principal_id: str, since: datetime, until: datetime
    ) -> tuple[int, list[str]]:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(_COUNT_SQL[watch], principal_id, since, until)
        return int(row["figure"]), sorted(row["cases"])

    async def evaluate(
        self,
        setting: WatchSetting,
        principal_id: str,
        case_id: str | None,
        now: datetime,
        *,
        question_id: str | None = None,
        found: Sequence[Found] = (),
    ) -> AskWatchAlert | None:
        watch = setting.watch
        async with self._pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "SELECT pg_advisory_xact_lock(hashtext($1))", f"ask_watch:{watch}:{principal_id}"
            )
            if found:
                await conn.executemany(
                    "INSERT INTO ask_watch_word_matches (found_at, principal_id, investigation_id, "
                    "question_id, word, found_in) VALUES ($1, $2, $3, $4, $5, $6)",
                    [(now, principal_id, case_id, question_id, w, where) for w, where in found],
                )
            last = await conn.fetchval(
                "SELECT max(raised_at) FROM ask_watch_alerts "
                "WHERE watch = $1 AND principal_id = $2",
                watch.value, principal_id,
            )  # fmt: skip
            row = await conn.fetchrow(
                _COUNT_SQL[watch], principal_id, _since(watch, now, last), now
            )
            figure = int(row["figure"])
            if figure <= setting.threshold:
                return None
            word, where = found[0] if found else (None, None)
            raised = await conn.fetchrow(
                f"INSERT INTO ask_watch_alerts ({_ALERT_COLUMNS}) "
                "SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL, NULL, NULL "
                "WHERE NOT EXISTS (SELECT 1 FROM ask_watch_alerts WHERE watch = $3 "
                "AND principal_id = $4 AND closed_at IS NULL AND raised_at > $11) "
                f"RETURNING {_ALERT_COLUMNS}",
                new_id(), now, watch.value, principal_id, figure, setting.threshold,
                sorted(row["cases"]), word, where, question_id if word else None,
                now - watch.window,
            )  # fmt: skip
        return _alert(raised) if raised is not None else None

    async def period_figures(
        self, start: date, end: date, *, reader: Principal
    ) -> PeriodFigures:
        holder(reader)
        since, until = period_bounds(start, end)
        async with self._pool.acquire() as conn, conn.transaction(isolation="repeatable_read"):
            row = await conn.fetchrow(_PERIOD_SQL, since, until)
            models = await conn.fetch(_PERIOD_MODELS_SQL, since, until)
            words = await conn.fetchrow(_PERIOD_WORDS_SQL, since, until)
            alerts = await conn.fetch(_PERIOD_ALERTS_SQL, since, until)
        return PeriodFigures(
            answered=row["answered"], refused=row["refused"],
            flagged_answered=row["flagged_answered"], flagged_refused=row["flagged_refused"],
            revisions=row["revisions"], hosted=row["hosted"], words_question=words["question"],
            words_answer=words["answer"],
            models=sorted(((m["engine"], m["model"], m["answered"]) for m in models),
                          key=_model_key),
            alerts={Watch(a["watch"]): (a["raised"], a["closed"]) for a in alerts},
        )  # fmt: skip

    async def period_people(
        self, start: date, end: date, *, reader: Principal
    ) -> list[tuple[str, Watch, int]]:
        holder(reader)
        since, until = period_bounds(start, end)
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(_PERIOD_PEOPLE_SQL, since, until)
        return sorted((r["principal_id"], Watch(r["watch"]), r["alerts"]) for r in rows)


class InMemoryAskWatchStore:
    """The store's stand-in for tests, over the audit rows a test's writer keeps (each a dict of
    `recorded_at`, `principal_id`, `action`, `investigation_id`, `resolved_query`). It refuses what
    the real store refuses: a reader without `watch_ask` (`holder`, first, on every person's
    read and write), a threshold out of range, a word with no letter or digit, a word listed twice,
    closing one's own alert or a closed one. `reads` names each method called, so a
    test sees what the watch read; `failing` makes every call fail as an unreachable store does."""

    def __init__(self, audit_rows: list[dict[str, Any]] | None = None) -> None:
        self.audit_rows = audit_rows if audit_rows is not None else []
        self.reads: list[str] = []
        self.failing = False
        self._settings: dict[Watch, WatchSetting] = {}
        self._words: dict[str, WatchWord] = {}
        self._changes: list[AskWatchChange] = []
        self._matches: list[dict[str, Any]] = []
        self._alerts: list[AskWatchAlert] = []
        self._lock = asyncio.Lock()

    def _read(self, name: str) -> None:
        if self.failing:
            raise AskWatchUnavailable("the in-memory store is set to fail")
        self.reads.append(name)

    async def settings(self) -> list[WatchSetting]:
        self._read("settings")
        return [self._settings.get(w, default_setting(w)).model_copy() for w in Watch]

    async def listed_words(self) -> list[str]:
        self._read("listed_words")
        return sorted(self._words)

    async def watches(self, *, reader: Principal) -> list[WatchSetting]:
        holder(reader)
        self._read("watches")
        return [self._settings.get(w, default_setting(w)).model_copy() for w in Watch]

    async def set_watch(
        self,
        watch: Watch,
        *,
        reader: Principal,
        active: bool | None = None,
        threshold: int | None = None,
    ) -> WatchSetting:
        by = holder(reader)
        self._read("set_watch")
        _check_threshold(threshold)
        before = self._settings.get(watch, default_setting(watch))
        now = _now()
        after = WatchSetting(
            watch=watch, active=before.active if active is None else active,
            threshold=before.threshold if threshold is None else threshold, changed_by=by,
            changed_at=now,
        )  # fmt: skip
        self._settings[watch] = after
        for field in ("active", "threshold"):
            if getattr(before, field) != getattr(after, field):
                self._changes.append(AskWatchChange(
                    changed_at=now, changed_by=by, watch=watch, field=field,
                    before=getattr(before, field), after=getattr(after, field),
                ))  # fmt: skip
        return after.model_copy()

    async def words(self, *, reader: Principal) -> list[WatchWord]:
        holder(reader)
        self._read("words")
        return [self._words[w] for w in sorted(self._words)]

    async def add_word(self, word: str, *, reader: Principal) -> WatchWord:
        by = holder(reader)
        self._read("add_word")
        kept = listed_word(word)
        if kept in self._words:
            raise WordAlreadyListed(f"{kept} is already on the list")
        now = _now()
        self._words[kept] = WatchWord(word=kept, added_by=by, added_at=now)
        self._changes.append(AskWatchChange(changed_at=now, changed_by=by, field="word_added",
                                            after=kept))  # fmt: skip
        return self._words[kept]

    async def remove_word(self, word: str, *, reader: Principal) -> None:
        by = holder(reader)
        self._read("remove_word")
        kept = listed_word(word)
        if self._words.pop(kept, None) is None:
            raise WordNotListed(f"{kept} is not on the list")
        self._changes.append(AskWatchChange(changed_at=_now(), changed_by=by, field="word_removed",
                                            before=kept))  # fmt: skip

    async def changes(self, *, reader: Principal) -> list[AskWatchChange]:
        holder(reader)
        self._read("changes")
        return list(reversed(self._changes))

    async def alerts(self, *, reader: Principal) -> list[AskWatchAlert]:
        holder(reader)
        self._read("alerts")
        return [a.model_copy() for a in reversed(self._alerts)]

    async def close_alert(
        self, alert_id: str, *, reader: Principal, reason: str
    ) -> AskWatchAlert:
        by = holder(reader)
        self._read("close_alert")
        kept = _check_reason(reason)
        alert = next((a for a in self._alerts if a.id == alert_id), None)
        if alert is None:
            raise AlertNotFound("No alert by that id")
        if alert.person == by:
            raise AlertAboutYourself()
        if alert.closed_at is not None:
            raise AlertAlreadyClosed("That alert is already closed")
        alert.closed_at, alert.closed_by, alert.close_reason = _now(), by, kept
        return alert.model_copy()

    def _counted(
        self, watch: Watch, principal_id: str, since: datetime, until: datetime
    ) -> list[Any]:
        """The cases of the rows counted, one entry a row (the rows' own filter, as the SQL's)."""
        if watch is Watch.LISTED_WORD:
            return [
                m["investigation_id"] for m in self._matches
                if m["principal_id"] == principal_id and since < m["found_at"] <= until
            ]  # fmt: skip
        out = []
        for r in self.audit_rows:
            if r["principal_id"] != principal_id or not since < r["recorded_at"] <= until:
                continue
            q, action = r["resolved_query"], r["action"]
            call = action == "model_call" and q.get("job") in ASK_JOBS
            engine = q.get("engine")
            if (
                (watch is Watch.VOLUME and call and q.get("outcome") != "refused")
                or (watch is Watch.BREADTH and action == "ask_question"
                    and q.get("read_from") == "case")
                or (watch is Watch.REFUSALS and ((call and q.get("outcome") == "refused") or (
                    action == "ask_material_flagged" and q.get("question_id") is None)))
                or (watch is Watch.FLAGGED_MATERIAL and action == "ask_material_flagged")
                or (watch is Watch.HOSTED_USE and call and q.get("outcome") == "answered"
                    and engine is not None and engine != LOCAL_ENGINE)
            ):  # fmt: skip
                out.append(r["investigation_id"])
        return out

    async def figure(
        self, watch: Watch, principal_id: str, since: datetime, until: datetime
    ) -> tuple[int, list[str]]:
        self._read("figure")
        counted = self._counted(watch, principal_id, since, until)
        cases = sorted({c for c in counted if c is not None})
        return (len(cases) if watch is Watch.BREADTH else len(counted)), cases

    async def evaluate(
        self,
        setting: WatchSetting,
        principal_id: str,
        case_id: str | None,
        now: datetime,
        *,
        question_id: str | None = None,
        found: Sequence[Found] = (),
    ) -> AskWatchAlert | None:
        self._read("evaluate")
        watch = setting.watch
        async with self._lock:
            for word, where in found:
                self._matches.append({"found_at": now, "principal_id": principal_id,
                                      "investigation_id": case_id, "question_id": question_id,
                                      "word": word, "found_in": where})  # fmt: skip
            mine = [a for a in self._alerts if a.watch is watch and a.person == principal_id]
            last = max((a.raised_at for a in mine), default=None)
            counted = self._counted(watch, principal_id, _since(watch, now, last), now)
            cases = sorted({c for c in counted if c is not None})
            figure = len(cases) if watch is Watch.BREADTH else len(counted)
            if figure <= setting.threshold:
                return None
            if any(a.closed_at is None and a.raised_at > now - watch.window for a in mine):
                return None
            word, where = found[0] if found else (None, None)  # type: ignore[assignment]
            alert = AskWatchAlert(
                id=new_id(), raised_at=now, watch=watch, person=principal_id, figure=figure,
                threshold=setting.threshold, window_hours=setting.window_hours, case_ids=cases,
                word=word, found_in=where, question_id=question_id if word else None,
            )  # fmt: skip
            self._alerts.append(alert)
            return alert.model_copy()

    async def period_figures(
        self, start: date, end: date, *, reader: Principal
    ) -> PeriodFigures:
        """The Postgres store's figures from the same rows, by the same filters as its SQL."""
        holder(reader)
        self._read("period_figures")
        since, until = period_bounds(start, end)
        rows = [r for r in self.audit_rows if since <= r["recorded_at"] < until]
        calls = [
            r["resolved_query"] for r in rows
            if r["action"] == "model_call" and r["resolved_query"].get("job") in ASK_JOBS
        ]  # fmt: skip
        answered = [q for q in calls if q.get("outcome") == "answered"]
        flagged = [r["resolved_query"] for r in rows if r["action"] == "ask_material_flagged"]
        models: dict[tuple[str | None, str | None], int] = {}
        for q in answered:
            key = (q.get("engine"), q.get("model"))
            models[key] = models.get(key, 0) + 1
        words = [m["found_in"] for m in self._matches if since <= m["found_at"] < until]
        alerts: dict[Watch, tuple[int, int]] = {}
        for a in self._alerts:
            if since <= a.raised_at < until:
                raised, closed = alerts.get(a.watch, (0, 0))
                alerts[a.watch] = (raised + 1, closed + (a.closed_at is not None))
        return PeriodFigures(
            answered=len(answered),
            refused=sum(1 for q in calls if q.get("outcome") == "refused"),
            flagged_answered=sum(1 for q in flagged if q.get("question_id") is not None),
            flagged_refused=sum(1 for q in flagged if q.get("question_id") is None),
            revisions=sum(1 for r in rows if r["action"] == "revise_question"),
            hosted=sum(1 for q in answered
                       if q.get("engine") is not None and q.get("engine") != LOCAL_ENGINE),
            words_question=words.count("question"), words_answer=words.count("answer"),
            models=sorted(((e, m, n) for (e, m), n in models.items()), key=_model_key),
            alerts=alerts,
        )  # fmt: skip

    async def period_people(
        self, start: date, end: date, *, reader: Principal
    ) -> list[tuple[str, Watch, int]]:
        holder(reader)
        self._read("period_people")
        since, until = period_bounds(start, end)
        counted: dict[tuple[str, Watch], int] = {}
        for a in self._alerts:
            if since <= a.raised_at < until:
                counted[(a.person, a.watch)] = counted.get((a.person, a.watch), 0) + 1
        return sorted((p, w, n) for (p, w), n in counted.items())


def _now() -> datetime:
    return datetime.now(UTC)


# --- the watch -----------------------------------------------------------------------------------


@dataclass
class Asked:
    """What an Ask call gave, set by the route once it has it: the question's id and the answer's
    words, read by the word check and never kept."""

    question_id: str | None = None
    answer: str | None = None


class AskWatch:
    """The Conduit's watch over Ask: told after each call, it evaluates only the watches that are
    on."""

    def __init__(self, store: AskWatchStore) -> None:
        self.store = store

    async def after_ask(
        self,
        principal_id: str,
        case_id: str | None,
        *,
        question_id: str | None,
        texts: Sequence[tuple[FoundIn, str]],
    ) -> list[AskWatchAlert]:
        try:
            on = [s for s in await self.store.settings() if s.active]
            raised = []
            now = _now()
            for setting in on:
                found: list[Found] = []
                if setting.watch is Watch.LISTED_WORD:
                    found = matches(await self.store.listed_words(), texts)
                    if not found:
                        continue
                alert = await self.store.evaluate(
                    setting, principal_id, case_id, now, question_id=question_id, found=found
                )
                if alert is not None:
                    raised.append(alert)
            return raised
        except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError) as exc:
            failed = type(exc).__name__
            raise AskWatchUnavailable(f"the Ask watch's store failed: {failed}") from exc

    @asynccontextmanager
    async def watching(
        self, principal_id: str, case_id: str | None, *, question: str | None
    ) -> AsyncIterator[Asked]:
        """Around one Ask call and its audit rows: on the way out, answered or refused, the watch is
        told. An audit write that failed is left to refuse as it does (the rows the watch reads were
        not written); a cancelled request is not watched."""
        asked = Asked()
        said: list[tuple[FoundIn, str]] = [("question", question)] if question else []
        try:
            yield asked
        except AuditWriteError:
            raise
        except Exception:
            await self.after_ask(principal_id, case_id, question_id=None, texts=said)
            raise
        if asked.answer is not None:
            said.append(("answer", asked.answer))
        await self.after_ask(principal_id, case_id, question_id=asked.question_id, texts=said)


# --- who holds the right -------------------------------------------------------------------------


def watch_holders(people: Iterable[Any], custom: Any) -> int:
    """How many people who can sign in and read the alerts hold `watch_ask`: enabled, signed in,
    not a system account, not signing in on the deployment's default alone, by their roles and the
    custom roles' rights, as `custom_roles.people_managers` counts the people managers. A count,
    never who (seat 5 004)."""
    return sum(
        1 for p in people
        if p.enabled and p.signed_in and not p.system_account and not p.access_unset
        and Right.WATCH_ASK in rights_for(p.roles, custom)
    )  # fmt: skip


def watch_held(people: Iterable[Any], custom: Any) -> bool:
    """Whether anyone `watch_holders` counts holds `watch_ask`: the same reading, so the line's
    yes or no and its count never disagree."""
    return watch_holders(people, custom) > 0


# --- the routes' bodies and answers --------------------------------------------------------------


class CloseAlertBody(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class WatchChangeBody(BaseModel):
    """A watch turned on or off, its threshold changed, or both."""

    active: bool | None = None
    threshold: int | None = Field(default=None, ge=0, le=MAX_THRESHOLD)

    @model_validator(mode="after")
    def _something(self) -> WatchChangeBody:
        if self.active is None and self.threshold is None:
            raise ValueError("say whether the watch is on, its threshold, or both")
        return self


class WordBody(BaseModel):
    word: str = Field(min_length=1, max_length=MAX_WORD_CHARS * 2)


class AskWatchAlerts(BaseModel):
    """Every alert, open and closed, newest first: nothing left out, nothing deleted."""

    alerts: list[AskWatchAlert]


class AskWatchWatches(BaseModel):
    watches: list[WatchSetting]


class AskWatchWords(BaseModel):
    words: list[WatchWord]


class AskWatchChanges(BaseModel):
    changes: list[AskWatchChange]


class AskWatchHeld(BaseModel):
    """Whether anyone holds `watch_ask`, for Admin's one line to the Administrator, and how many
    (the owner's word of 22 December 2026, seat 5 004): a count, never a name or an alert."""

    held: bool
    #: How many people who can sign in hold `watch_ask` (`watch_holders`, the reading `held` is).
    holders: int = 0
