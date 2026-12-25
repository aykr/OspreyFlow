"""A rule's files to the standards, exported (`06_DECISIONS.md` ADR-146 decision 3,
"Stored to the standards"; the codec is `packages/rule_standards`). The route module owns the
work; `app.py` owns the wiring, as `watch_routes.py` and `patterns.py` do.

**Export** gives a rule's `.bpmn` and `.dmn`, read through the rules list's own read
(`get_listed`, the reader's dataset reach in its `WHERE`, rule 3), so a rule the reader may not
see is the same 404 as a missing one. Only a rule written in the form is stored to the standards;
a template rule, or a rule that names no dataset (one for the whole deployment, until
`scripts.migrate_rules_to_datasets` makes it one per dataset), is refused in words.

(**Import**, `POST …/rules/import`, which read the two files back to a sentence rule,
left in 0.7.7: no page or script called it.)
"""

from __future__ import annotations

import re

from fastapi import HTTPException
from fastapi.responses import Response

from rule_standards import (
    StoredRuleFiles,
    rule_files,
)
from schemas.domain import TypologyRule
from schemas.sentences import SentenceRuleInput, SentenceRuleParams

#: Each exported rule file's media type, by its kind.
_MEDIA = {"bpmn": "application/xml", "dmn": "application/xml"}


def _refused(code: int, error: str, detail: str, **more: object) -> HTTPException:
    return HTTPException(status_code=code, detail={"error": error, "detail": detail, **more})


def _file_name(name: str, kind: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-").lower() or "rule"
    return f"{slug[:60]}.{kind}"


def export_rule_file(
    rule: TypologyRule, kind: str, *, stored: StoredRuleFiles | None = None
) -> Response:
    """One of the rule's two files, as an attachment. `stored` is the version's files as rules'
    save wrote them (ADR-146 Amendment 5), served byte for byte, never rendered again; a rule saved
    before the save wrote them has none, and its files are rendered by the same `rule_files` the
    save calls, so the two cannot differ."""
    if not isinstance(rule.params, SentenceRuleParams):
        raise _refused(
            422,
            "rule_not_in_the_form",
            "Only a rule written in the form is stored as BPMN and DMN; this rule is a "
            f"{rule.params.typology.replace('_', ' ')} template.",
        )
    if rule.dataset_id is None:
        raise _refused(
            422,
            "rule_names_no_dataset",
            "This rule names no dataset, so it cannot be stored as BPMN and DMN until it is made "
            "one rule per dataset.",
        )
    if stored is None:
        as_written = SentenceRuleInput(
            name=rule.name,
            sentence=rule.params.sentence,
            budget_ms=rule.budget_ms,
            max_matches=rule.params.max_matches,
        )
        try:
            stored = rule_files(as_written, dataset_id=rule.dataset_id)
        except ValueError as exc:
            raise _refused(
                422, "rule_cannot_be_stored", f"This rule cannot be written as DMN: {exc}."
            ) from None
    return Response(
        content=stored.bpmn if kind == "bpmn" else stored.dmn,
        media_type=_MEDIA[kind],
        headers={"Content-Disposition": f'attachment; filename="{_file_name(rule.name, kind)}"'},
    )

