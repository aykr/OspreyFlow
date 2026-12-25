"""Whether each of the deployment's own models is ready to be offered for Ask (the owner's ruling
D-157 of 18 December 2026; `06_DECISIONS.md` ADR-135 Amendment 20).

**The rule (accepted).** A model is not shown as an available option until its whole download has
finished and it answers a health check. Ask's engines
(`GET /v1/investigations/{id}/models/engines`) and *Admin › Models*' list of models for Ask offer
only ready models; a model still downloading, or not answering, is not offered. Nobody waits
on one: a page reads what is already known.

**How it is decided (proposed, ADR-135 Amendment 20).** A model is ready when both hold:

1. *its download is complete*: the model server's own list (`GET /api/tags`, the address the render
   gives the Conduit, `OSPREY_OLLAMA_URL`, which `/v1/readiness` already asks) holds it under its
   own tag, at the pin the model catalogue records (ADR-020: the manifest digest's first twelve
   characters) where the catalogue has one. Ollama writes a model's manifest only once every layer
   is in and verified, so a model still being fetched is not in that list;
2. *it answers*: one chat completion of one token through the model gateway, with the key the
   Conduit already holds (the path every Ask call to the local model takes), answered 200.

**Never waited on (proposed).** A page asks `state`, which reads only what is held and never calls
anything. A background pass (`start`) checks every `REFRESH_SECONDS` (15 seconds): the list each
time, and the answer only for a model newly in the list (or at a new pin) or one that has not yet
answered. A model that answered stays answered while the list keeps it at the same pin, so a running
deployment's models are not asked again and again (each answer loads the model). Until the first
pass has finished, nothing is known, and a model not known is not ready.

**A check that cannot be done counts as not ready, never as ready.** No model server address, a
list that does not answer or cannot be read, a gateway that refuses, times out or cannot be
reached: each is `not_known` or `not_answering`, and neither is offered.

Reads and writes no store; holds no key of its own and sends none but the one the Conduit's gateway
client already carries; names no person.
"""

from __future__ import annotations

import asyncio
import contextlib
import re
from collections.abc import Callable, Iterable
from typing import Literal

import httpx

from schemas.model_catalogue import load_catalogue

#: What *Admin › Models* may say of a model for Ask: ready, still downloading (not in the server's
#: list), downloaded but not answering, or not known (not yet checked, the list unreadable, or a
#: version other than the recorded one).
AskState = Literal["ready", "downloading", "not_answering", "not_known"]

#: How often the background pass runs (proposed): a model that finishes downloading is offered
#: within about this long, plus the time its first answer takes.
REFRESH_SECONDS = 15.0
#: How long the model server's list is waited for (as `/v1/readiness` waits).
TAGS_TIMEOUT_SECONDS = 3.0
#: How long one answer check is waited for (proposed): a first answer loads the model, which on a
#: CPU-only server takes up to a minute or two for the larger models.
PROBE_TIMEOUT_SECONDS = 120.0

_PIN = re.compile(r"^[0-9a-f]{12}$")


def _tagged(name: str) -> str:
    """Ollama lists a model under `name:tag`; a bare name is its `latest` (as `readiness`)."""
    return name if ":" in name.rsplit("/", 1)[-1] else f"{name}:latest"


def catalogue_pin(name: str) -> str | None:
    """The manifest pin the model catalogue records for `name` (ADR-020), or None where it records
    none an Ollama list can show (a model not in it, or a Hugging Face commit)."""
    model = load_catalogue().get(name)
    return model.digest if model is not None and _PIN.match(model.digest) else None


class ModelReadiness:
    """What is known of each wanted model, kept up to date by a background pass."""

    def __init__(
        self,
        *,
        tags: httpx.AsyncClient | None,
        gateway: httpx.AsyncClient | None,
        wanted: Callable[[], Iterable[str]] = tuple,
        pin: Callable[[str], str | None] = catalogue_pin,
        refresh_seconds: float = REFRESH_SECONDS,
        probe_timeout: float = PROBE_TIMEOUT_SECONDS,
    ) -> None:
        #: The model server (`OSPREY_OLLAMA_URL`); None where the deployment names none.
        self._tags = tags
        #: The model gateway, with the key the Conduit already holds.
        self._gateway = gateway
        self._wanted = wanted
        self._pin = pin
        self._refresh = refresh_seconds
        self._probe_timeout = probe_timeout
        self._states: dict[str, AskState] = {}
        #: Each model that has answered, and the digest it answered at.
        self._answered: dict[str, str] = {}
        #: Names asked of `state` that `wanted` does not give, checked by the next pass too.
        self._asked: set[str] = set()
        self._task: asyncio.Task[None] | None = None
        self._checking = asyncio.Lock()

    # --- what a page reads: never a call ---

    def state(self, name: str) -> AskState:
        """What is known of `name` now. Never waits: a model not yet checked is `not_known`, and the
        next pass checks it."""
        if name not in self._states:
            self._asked.add(name)
        return self._states.get(name, "not_known")

    def ready(self, name: str | None) -> bool:
        return bool(name) and self.state(str(name)) == "ready"

    # --- the check ---

    async def check(self) -> None:
        """One pass: the server's list, then an answer from each model newly complete. One pass at
        a time; what was known stays readable while it runs."""
        async with self._checking:
            names = list(dict.fromkeys([*self._wanted(), *sorted(self._asked)]))
            listed = await self._listed()
            states: dict[str, AskState] = {}
            to_ask: list[tuple[str, str]] = []
            for name in names:
                if listed is None:
                    states[name] = "not_known"
                    continue
                digest = listed.get(_tagged(name))
                pin = self._pin(name)
                if digest is None:
                    states[name] = "downloading"
                    self._answered.pop(name, None)
                elif pin is not None and not digest.startswith(pin):
                    # Not the recorded version (ADR-020): never offered.
                    states[name] = "not_known"
                    self._answered.pop(name, None)
                elif self._answered.get(name) == digest:
                    states[name] = "ready"
                else:
                    to_ask.append((name, digest))
            answers = await asyncio.gather(*(self._answers(name) for name, _ in to_ask))
            for (name, digest), answered in zip(to_ask, answers, strict=True):
                if answered:
                    self._answered[name] = digest
                    states[name] = "ready"
                else:
                    self._answered.pop(name, None)
                    states[name] = "not_answering"
            self._states = states

    async def _listed(self) -> dict[str, str] | None:
        """Each model the server lists, by its tagged name, with its manifest digest; None when the
        list cannot be had or read."""
        if self._tags is None:
            return None
        try:
            response = await self._tags.get("/api/tags", timeout=TAGS_TIMEOUT_SECONDS)
            if response.status_code != 200:
                return None
            listed: dict[str, str] = {}
            for row in response.json().get("models", []):
                name = str(row.get("name") or row.get("model") or "")
                digest = str(row.get("digest") or "").removeprefix("sha256:")
                if name:
                    listed[_tagged(name)] = digest
            return listed
        except (httpx.HTTPError, ValueError, AttributeError, TypeError):
            return None

    async def _answers(self, name: str) -> bool:
        """Whether `name` answers one token through the gateway. Anything but a 200 with a choice
        is not an answer."""
        if self._gateway is None:
            return False
        try:
            response = await self._gateway.post(
                "/chat/completions",
                json={
                    "model": name,
                    "messages": [{"role": "user", "content": "Reply with OK."}],
                    "max_tokens": 1,
                },
                timeout=self._probe_timeout,
            )
            if response.status_code != 200:
                return False
            return bool(response.json().get("choices"))
        except (httpx.HTTPError, ValueError, AttributeError, TypeError):
            return False

    # --- the background pass ---

    def start(self) -> None:
        if self._task is None:
            self._task = asyncio.get_running_loop().create_task(self._keep_checking())

    async def _keep_checking(self) -> None:
        while True:
            with contextlib.suppress(Exception):
                await self.check()
            await asyncio.sleep(self._refresh)

    async def close(self) -> None:
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None


#: A readiness that knows nothing, for an app with no lifespan (a test's): nothing is ready.
def knowing_nothing() -> ModelReadiness:
    return ModelReadiness(tags=None, gateway=None)
