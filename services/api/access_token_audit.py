"""ADR-159: a token refused under access-token sign-in is answered with the same words
whatever the reason, and its reason is written to the audit instead (`access_token_sign_in_refused`,
on Admin › Audit's people and roles), so an administrator can see why a person was turned away and a
caller learns nothing about which check failed.

**Bounded, never a second way to fill the store.** Anyone can send a token, so at most
`AUDIT_PER_MINUTE` refusals are written in any minute by one Conduit process; past that, they are
counted and the count is logged once when the minute ends. A failed write is logged and never
changes the answer (the caller is refused either way). The reason is ours (the resolver's words,
which never quote a claim's value), cut to `REASON_MAX_CHARS`; the token itself is never written.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import Any

from schemas.domain import Principal

#: What a caller is told when an access token is refused, whatever the check.
ACCESS_TOKEN_REFUSED_WORDS = (
    "sign-in refused: ask an administrator if you think you should have access"
)
#: The audit action, classified in `audit_section.py`.
REFUSED_ACTION = "access_token_sign_in_refused"
#: Who the row names: no person (the token was refused, so nobody is known).
REFUSALS_PRINCIPAL = Principal(id="access-token-sign-in", clearance="", org_unit="system")
AUDIT_PER_MINUTE = 60
REASON_MAX_CHARS = 300

_log = logging.getLogger(__name__)


class RefusedAccessTokenAudit:
    """One per Conduit process (`refused_access_token_audit`)."""

    def __init__(self, audit: Any, *, clock: Callable[[], float] = time.monotonic) -> None:
        self._audit = audit
        self._clock = clock
        self._window = float("-inf")
        self._written = 0
        self._dropped = 0

    async def note(self, reason: str) -> None:
        now = self._clock()
        if now - self._window >= 60.0:
            if self._dropped:
                _log.warning(
                    "access-token sign-in: %d further refusals in a minute were not audited",
                    self._dropped,
                )
            self._window, self._written, self._dropped = now, 0, 0
        if self._written >= AUDIT_PER_MINUTE:
            self._dropped += 1
            return
        self._written += 1
        if self._audit is None:
            _log.warning("access-token sign-in refused (no audit to write to): %s", reason[:300])
            return
        try:
            await self._audit.record(
                principal=REFUSALS_PRINCIPAL,
                action=REFUSED_ACTION,
                resolved_query={"sign_in_refusal": reason[:REASON_MAX_CHARS]},
                result_cardinality=0,
            )
        except Exception:  # noqa: BLE001 - the caller is refused either way; the fault is logged
            _log.exception("access-token sign-in: a refusal could not be audited")


def refused_access_token_audit(app_: Any) -> RefusedAccessTokenAudit:
    """The process's one recorder, made on first use beside the app's audit writer."""
    held = getattr(app_.state, "refused_access_token_audit", None)
    if held is None:
        held = RefusedAccessTokenAudit(getattr(app_.state, "audit", None))
        app_.state.refused_access_token_audit = held
    return held
