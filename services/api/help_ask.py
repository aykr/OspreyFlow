"""Ask outside a case (hand-off 053; `06_DECISIONS.md` ADR-098 Amendment 18, PROPOSED, D-218): a
question about using OspreyFlow, asked with no case open, answered from the help guides alone.

**No case data, by construction (rule 3).** The service is built with the model, the deployment's
personal limits, its planted-instruction policy and the guides, and nothing else: no working set,
no graph, no document reader, no dataset or case store and no store of questions. Its one method
takes the question and the asker, and no case. So there is nothing here through which a case could
be read, whatever the route is given (`test_help_ask.py`).

**Nothing kept.** An answer is sent to the asker and forgotten: no turn, no conversation, no
follow-up, no revision, no "Wrong?" mark (each of those is a case's, ADR-098 Amendments 11, 12 and
3.13). The audit stream records the call and the question's row, without its words, as the case's
Ask does.

**The same answer as a case's help question.** The core is `questions.answer_from_help`, the one
the case's Ask calls for `read_from: "help"` (S.6, ADR-098 Amendment 13): the same fence, checks,
local routing, citations, sentences and trace (AS-07, AS-12, AS-13, AS-14, AS-17).
"""

from __future__ import annotations

from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict, Field

from conduit_common.identity import new_id
from ports.model import ModelPort
from schemas.domain import Principal
from schemas.rights import Right, rights_for

from . import help_guides, planted
from .personal_limits import PersonalLimits
from .questions import (
    HELP_NOTHING_TO_READ,
    MAX_QUESTION_CHARS,
    NothingToReadError,
    QuestionAnswer,
    answer_from_help,
)

#: A question no guide section speaks to, outside a case: the case's words less their way into it.
HELP_ALONE_NOTHING_TO_READ = (
    "The help guides say nothing about those words, so nothing was sent. Try the words a screen "
    "or a guide uses."
)

#: What the model call is named by in place of a case's question: no case, no person.
HELP_DOCUMENT_ID = "help"


class HelpRightRequired(Exception):
    """The reader does not hold `ask_model`: refused by the service itself, before the limit is read
    or anything is sent (rule 3: the right is not the route's dependency alone), and answered by the
    route in the very words of its own check (403 `right_required`, the right named), so a refusal
    here and there cannot be told apart."""

    status, error, right = 403, "right_required", Right.ASK_MODEL.value


class HelpAskRequest(BaseModel):
    """`POST /v1/help/questions`: the question, and nothing else. A case, a scope, a selection or a
    conversation named beside it is refused 422 (`extra="forbid"`): there is no case to read."""

    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)


class HelpQuestions:
    """Ask outside a case: the help guides alone, one model call, nothing kept."""

    def __init__(
        self,
        model: ModelPort,
        *,
        default_model: str,
        limits: PersonalLimits,
        planted_policy: planted.PlantedPolicy,
        help_library: help_guides.HelpLibrary | None = None,
    ) -> None:
        self._model = model
        self._default_model = default_model
        #: AS-14: the deployment's personal limits, the case's Ask's own, checked first.
        self._limits = limits
        #: AS-12, ruling 6: the deployment's setting, as the case's Ask has it.
        self._planted_policy = planted_policy
        #: S.6: the guides, read from the image at first use unless given.
        self._help = help_library

    def _library(self) -> help_guides.HelpLibrary:
        if self._help is None:
            self._help = help_guides.load()
        return self._help

    async def ask(self, question: str, principal: Principal) -> QuestionAnswer:
        """The question answered from the guides the question's words name. Refused, before
        anything is read or sent, past the asker's limit (AS-14); refused, nothing sent, where no
        section speaks to it (`nothing_to_read`) or, on a deployment set to refuse, where a section
        carries a planted instruction (AS-12)."""
        # The right, held here as well as by the route (rule 3), the way the route's check reads it.
        if Right.ASK_MODEL not in rights_for(principal.roles):
            raise HelpRightRequired()
        standing = await self._limits.check(principal.id)
        try:
            h = await answer_from_help(
                self._model, self._library(), question, default_model=self._default_model,
                planted_policy=self._planted_policy, document_id=HELP_DOCUMENT_ID, earlier=[],
                note=None, revises=None, standing=standing,
            )  # fmt: skip
        except NothingToReadError as nothing:
            # There is no case here to ask about instead: said without the case's way into it.
            if nothing.words != HELP_NOTHING_TO_READ:
                raise
            raise NothingToReadError(HELP_ALONE_NOTHING_TO_READ) from None
        return QuestionAnswer(
            id=new_id(), author=principal.id, question=question, answer=h.answer, citations=[],
            candidates=[], unplaced=h.unplaced, created_at=datetime.now(UTC), engine=h.engine,
            model=h.model, read=h.read, flagged=h.flagged, sentences=h.sentences,
            conversation_id=None, carried=0, help_citations=h.citations, trace=h.trace,
        )  # fmt: skip
