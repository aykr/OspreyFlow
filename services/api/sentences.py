"""AS-13, unsourced sentences marked (`06_DECISIONS.md` ADR-158 decision 6, a draft for the owner).

An answer's sentences as spans into its own text, each sourced or not. A sentence is sourced when it
carries a source number the answer still holds after AS-07 (`[n]`, `[n, m]`, `[G-n]`, `[S-n]`, a
help section's `[H-n]` (S.6) or a cluster's record `[R-n]` (S.5)); a number written after its
full stop is its sentence's. The words are never changed (AS-10): the Glass
draws a mark over a span, and a sentence with no source is "the model's own words".

Deterministic and plain: a line break ends a sentence, a list item's marker is not part of it, and a
full stop after an initial, a common title or abbreviation, inside a number, or before a lower-case
word does not end one. A sentence is only what holds a letter or a digit.
"""

from __future__ import annotations

import re
from collections.abc import Iterator

from pydantic import BaseModel

#: A source number as the answer writes it.
SOURCE = re.compile(r"\[(?:[GSHR]-)?\d+(?:\s*,\s*(?:[GSHR]-)?\d+)*\]")
_TRAILING_SOURCES = re.compile(r"(?:\s*\[(?:[GSHR]-)?\d+(?:\s*,\s*(?:[GSHR]-)?\d+)*\])+")
_LIST_MARKER = re.compile(r"[ \t]*(?:[-*•‣–]|\d{1,3}[.)])[ \t]+")
_END = re.compile(r"[.!?]+[\"'’”)\]]*(?=\s|$)")
#: Words a full stop follows without ending the sentence (case folded, without their stops).
_ABBREVIATIONS = frozenset(
    (
        "mr mrs ms dr st no nos vs etc approx e.g i.e cf fig al jr sr prof rev gen col lt sgt insp "
        "supt det pc ds dc ch mt ltd co inc corp dept est "
        "jan feb mar apr jun jul aug sep sept oct nov dec"
    ).split()
)


class AnswerSentence(BaseModel):
    """One sentence of an answer: `answer[start:end]`, and whether it carries a source."""

    start: int
    end: int
    sourced: bool


def _is_stop(line: str, at: int, stop: str) -> bool:
    """Whether the stop at `at` (its first character) ends a sentence."""
    if stop[0] != ".":
        return True
    word = re.search(r"([\w.]+)$", line[:at])
    token = word.group(1).casefold() if word else ""
    if token in _ABBREVIATIONS or (len(token) == 1 and line[at - 1].isupper()):
        return False
    following = line[at + len(stop) :].lstrip()
    return not (following and following[0].islower())


def _pieces(line: str) -> Iterator[tuple[int, int]]:
    """`(start, end)` of each sentence within one line, before trimming."""
    start = 0
    for m in _END.finditer(line):
        if not _is_stop(line, m.start(), m.group(0)):
            continue
        end = m.end()
        tail = _TRAILING_SOURCES.match(line, end)
        if tail is not None:
            end = tail.end()
        yield start, end
        start = end
    yield start, len(line)


def mark_sentences(text: str) -> list[AnswerSentence]:
    """Every sentence of `text`, in order, as spans into it."""
    out: list[AnswerSentence] = []
    offset = 0
    for line in text.split("\n"):
        marker = _LIST_MARKER.match(line)
        skip = marker.end() if marker is not None else 0
        for a, b in _pieces(line[skip:]):
            piece = line[skip + a : skip + b]
            if not any(ch.isalnum() for ch in piece):
                continue
            lead = len(piece) - len(piece.lstrip())
            start = offset + skip + a + lead
            end = offset + skip + a + len(piece.rstrip())
            out.append(
                AnswerSentence(
                    start=start, end=end, sourced=SOURCE.search(text[start:end]) is not None
                )
            )
        offset += len(line) + 1
    return out


__all__ = ["SOURCE", "AnswerSentence", "mark_sentences"]
