"""A canvas report's definition as one YAML file, exported from one environment and imported into
another as a draft (0.7.6 item 8.2b). It follows the dataset release's *Promote by YAML*
(`06_DECISIONS.md` ADR-140 Amendment 30): one file out, a preview that writes nothing, an import
with a dry run, drafts only, a ledger row and an audit.

**What the file holds**: the report's title and its blocks, each block its source, kind, view,
property, dates and place on the grid; and nothing else. No id (of the report, a block, the case or
a dossier), no account (who started, changed or published it), no figure, no marking and no
publication. A report stores no figure and no marking (`report_canvas.py`): each is worked out for
its reader when the report is read, so a definition carries nothing a reader could be shown above
their access, in the environment it left or the one it lands in.

**A dossier block stays in its case.** It names a dossier of this case, which exists nowhere else,
so it is never written to the file. One the exporter may read is said in words at the head of the
file (rule 2: never left out silently); one they may not read is a block they are not shown, so it
is not told of at all (rule 3).

**Read and checked as a draft is**: the file is read as YAML with no alias and no tag (the release
bundle's own loader), then as a `ReportDefinition` that forbids any field it does not name, so a
file carrying an owner, a member, a marking or a credential is refused, not quietly dropped; then
each block through the store's own `_checked`, the title through `_title`, and the cap. Every
problem is listed in words, and a file with any is refused whole (`DefinitionRefused`).
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from services.ingest.release import load_bundle_yaml

from .report_canvas import (
    MAX_BLOCKS,
    SOURCE_WORDS,
    VIEW_WORDS,
    Block,
    ReportContent,
    ReportRefusal,
    View,
    _checked,
    _title,
)

API_VERSION = "ospreyflow.io/v1"
KIND = "ReportDefinition"
#: The largest file read: 24 blocks are a few kilobytes, so this bounds the reading, not a report.
MAX_DEFINITION_BYTES = 256 * 1024
_NOT_YAML = "The file is not YAML that can be read (UTF-8, with no alias)."
_NOT_A_DEFINITION = "The file is not a report definition"


class DefinitionRefused(ReportRefusal):
    """The file cannot be imported; `problems` says why, each in words. Nothing is written."""

    status_code = 422
    error = "definition_refused"

    def __init__(self, problems: list[str]) -> None:
        super().__init__("The file cannot be imported: " + " ".join(problems))
        self.problems = problems


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DefinitionBlock(_Strict):
    #: `dossier` is read so that it is refused in words, never as an unknown value.
    source: Literal["item", "event", "dossier"]
    kind: str = Field(min_length=1, max_length=200)
    view: View
    property: str | None = Field(default=None, max_length=200)
    date_from: date | None = None
    date_to: date | None = None
    x: int = 0
    y: int = 0
    w: int = 6
    h: int = 4


class DefinitionMetadata(_Strict):
    title: str


class DefinitionSpec(_Strict):
    blocks: list[DefinitionBlock] = Field(default_factory=list)


class ReportDefinitionFile(_Strict):
    """The file: `apiVersion`, `kind`, `metadata` (the title) and `spec` (the blocks)."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    api_version: Literal["ospreyflow.io/v1"] = Field(alias="apiVersion")
    kind: Literal["ReportDefinition"]
    metadata: DefinitionMetadata
    spec: DefinitionSpec


class DefinitionBlockLine(BaseModel):
    """One block a file would add, and what it is in words."""

    source: Literal["item", "event"]
    kind: str
    view: View
    property: str | None = None
    date_from: date | None = None
    date_to: date | None = None
    words: str


class ReportDefinitionInput(_Strict):
    """The import's and the preview's body: the file's text."""

    file: str


class ReportDefinitionPlan(BaseModel):
    """What an import did, or with `dry_run` would do: a new report, always a draft."""

    dry_run: bool
    lands_as: Literal["draft"] = "draft"
    title: str
    blocks: list[DefinitionBlockLine]
    refused: list[str] = Field(default_factory=list)
    #: The new report and its version, once written; `None` on a dry run.
    report_id: str | None = None
    version: int | None = None


class ReportDefinitionPreview(BaseModel):
    """What importing the file would make, before it is imported; nothing written."""

    lands_as: Literal["draft"] = "draft"
    title: str
    blocks: list[DefinitionBlockLine]
    refused: list[str] = Field(default_factory=list)
    #: Reports of this case already of that title (every reader of the case's reports sees every
    #: title): the import makes another beside them and changes none of them.
    same_title: list[str] = Field(default_factory=list)


class DefinitionExport(BaseModel):
    text: str
    version: int
    #: The blocks in the file.
    blocks: int
    #: Some block of the version is not in the file (a dossier block, shown or not): a yes or no.
    left_out: bool


# --- out ------------------------------------------------------------------------------------


def _block_out(block: Block) -> dict[str, Any]:
    held = block.model_dump(mode="json", exclude={"id"}, exclude_none=True)
    return {k: held[k] for k in DefinitionBlock.model_fields if k in held}


def definition_file(content: ReportContent, shown: set[str]) -> tuple[str, int, bool]:
    """The file's text for `content`, as the exporter is shown it (`shown`, the ids of the blocks
    they are shown), the blocks written, and whether any block was left out."""
    blocks = [b for b in content.blocks if b.source != "dossier"]
    told = sum(1 for b in content.blocks if b.source == "dossier" and b.id in shown)
    document = {
        "apiVersion": API_VERSION,
        "kind": KIND,
        "metadata": {"title": content.title},
        "spec": {"blocks": [_block_out(b) for b in blocks]},
    }
    head = ""
    if told:
        noun = "dossier block is" if told == 1 else "dossier blocks are"
        head = f"# {told} {noun} not in this file: a dossier belongs to its case.\n"
    text = head + yaml.safe_dump(document, sort_keys=False, allow_unicode=True, width=100)
    return text, len(blocks), len(blocks) < len(content.blocks)


# --- in -------------------------------------------------------------------------------------


def _where(loc: tuple[int | str, ...]) -> str:
    """A field's place in the file, blocks counted from 1 as a person counts them."""
    return ".".join(str(p + 1) if isinstance(p, int) else p for p in loc)


def _shape_problems(error: ValidationError) -> list[str]:
    out: list[str] = []
    for problem in error.errors():
        where = _where(tuple(problem["loc"]))
        if problem["type"] == "extra_forbidden":
            out.append(f"{where} is not part of a report definition.")
        else:
            out.append(f"{where}: {problem['msg']}.")
    return out


def _short(value: object) -> str:
    said = repr(value)
    return said if len(said) <= 60 else said[:57] + "...'"


def read_definition(text: str) -> ReportContent:
    """The file's title and blocks as a report's content, its blocks without ids, refused in words
    (`DefinitionRefused`) when it is not a report definition or a draft would refuse it."""
    if len(text.encode("utf-8")) > MAX_DEFINITION_BYTES:
        raise DefinitionRefused([f"The file is larger than {MAX_DEFINITION_BYTES // 1024} KB."])
    try:
        held = load_bundle_yaml(text.encode("utf-8"))
    except (yaml.YAMLError, UnicodeError):
        raise DefinitionRefused([_NOT_YAML]) from None
    if not isinstance(held, dict):
        raise DefinitionRefused([f"{_NOT_A_DEFINITION}: it is not a YAML mapping."])
    if "kind" not in held:
        raise DefinitionRefused([f"{_NOT_A_DEFINITION}: it names no kind."])
    if held["kind"] != KIND:
        raise DefinitionRefused([
            f"{_NOT_A_DEFINITION}: its kind is {_short(held['kind'])}, and a report definition's "
            f"is {KIND!r}."
        ])  # fmt: skip
    if held.get("apiVersion") != API_VERSION:
        raise DefinitionRefused([
            f"This release reads report definitions of apiVersion {API_VERSION!r}, not "
            f"{_short(held.get('apiVersion'))}."
        ])  # fmt: skip
    try:
        read = ReportDefinitionFile.model_validate(held)
    except ValidationError as error:
        raise DefinitionRefused(_shape_problems(error)) from None
    problems: list[str] = []
    try:
        title = _title(read.metadata.title)
    except ReportRefusal as refusal:
        problems.append(str(refusal))
        title = read.metadata.title
    if len(read.spec.blocks) > MAX_BLOCKS:
        problems.append(
            f"A report can hold at most {MAX_BLOCKS} blocks; this file has {len(read.spec.blocks)}."
        )
    blocks: list[Block] = []
    for n, given in enumerate(read.spec.blocks, start=1):
        if given.source == "dossier":
            problems.append(
                f"Block {n}: a dossier block cannot be imported, "
                "since a dossier belongs to its case."
            )
            continue
        try:
            blocks.append(_checked(Block(id="", **given.model_dump())))
        except ReportRefusal as refusal:
            problems.append(f"Block {n}: {refusal}")
    if problems:
        raise DefinitionRefused(problems)
    return ReportContent(title=title, blocks=blocks)


def _dates(block: Block) -> str:
    if block.date_from and block.date_to:
        return f", from {block.date_from:%-d %b %Y} to {block.date_to:%-d %b %Y}"
    if block.date_from:
        return f", from {block.date_from:%-d %b %Y}"
    if block.date_to:
        return f", to {block.date_to:%-d %b %Y}"
    return ""


def block_lines(content: ReportContent) -> list[DefinitionBlockLine]:
    """Each block the file would add, in words."""
    out: list[DefinitionBlockLine] = []
    for b in content.blocks:
        view = VIEW_WORDS[b.view] + (f" ({b.property})" if b.view == "breakdown" else "")
        words = f"{SOURCE_WORDS[b.source]}, {b.kind}, {view}{_dates(b)}"
        held = b.model_dump(include={"source", "kind", "view", "property", "date_from", "date_to"})
        out.append(DefinitionBlockLine.model_validate({**held, "words": words}))
    return out


__all__ = [
    "API_VERSION",
    "KIND",
    "MAX_DEFINITION_BYTES",
    "DefinitionBlockLine",
    "DefinitionExport",
    "DefinitionRefused",
    "ReportDefinitionFile",
    "ReportDefinitionInput",
    "ReportDefinitionPlan",
    "ReportDefinitionPreview",
    "block_lines",
    "definition_file",
    "read_definition",
]
