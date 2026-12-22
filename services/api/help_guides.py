"""S.6, Ask AI reads OspreyFlow help (ADR-098 Amendment 13): the guides as a
source of their own, cited by section, with no case data read.

**The guides.** The user guide and the administration guide, as the release copy holds them
(`docs/user-guide.md`, `docs/administration-guide.md`; the Conduit's image carries both). Each is
split at every heading below its title: a section is its heading path ("Probable matches › Confirm
a probable match") and the text up to the next heading. The developer and architecture guides are
not help for a person using the service and are not read.

**Which sections are read.** Those the question's own words name, chosen here in the Conduit, with
no model and no index: each word of three letters or more that is not a common word scores a
section by how often it is in the section's text and, three times over, in its heading, weighted by
how few sections hold it. The best `MOST_SECTIONS` are read whole while they fit `MOST_CHARS`
(every section of the guides fits it alone; a test holds that); a section is never cut. A guide's
"Document control" (its change log) is not help and is not read. How many sections were read,
and that more matched than were read, are said (rule 2), as *Whole case* says its search's. A
question no section speaks to is refused in words, and nothing is sent.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

#: The guides read, in order: (file, the name a citation gives it).
GUIDES: tuple[tuple[str, str], ...] = (
    ("user-guide.md", "User guide"),
    ("administration-guide.md", "Administration guide"),
)
#: Where they are: the release copy beside the services (`/app/docs` in the Conduit's image).
DOCS = Path(__file__).resolve().parents[2] / "docs"
#: How many sections one help question reads at most, and their characters at most together.
MOST_SECTIONS = 6
MOST_CHARS = 40_000
#: Sections that are the guide's own record, not help: its change log.
NOT_HELP = frozenset({"Document control"})

_HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
_WORD = re.compile(r"[a-z0-9][a-z0-9'’-]*")
_COMMON = frozenset(
    """the and for with that this from what when where which who whom how why are was were has have
    had can could may might will would shall should does did not but its it's into onto your you
    our their them they his her she him there here than then also any all each every some more most
    other such only own too very just about after before over under again further once both
    few many much being been do i me my we us an a of to in on at by or as is be if so no
    yes ospreyflow""".split()
)


@dataclass(frozen=True)
class HelpSection:
    """One section of a guide: `guide` its name, `section` its heading path, `text` its words."""

    guide: str
    section: str
    text: str

    @property
    def title(self) -> str:
        return f"{self.guide}: {self.section}"


@dataclass(frozen=True)
class HelpReading:
    """The sections one question reads, in the order read (numbered `[H-1]` on), how many matched
    in all, and whether more matched than were read."""

    sections: tuple[HelpSection, ...]
    matched: int

    @property
    def more(self) -> bool:
        return self.matched > len(self.sections)


def _words(text: str) -> list[str]:
    return [w for w in _WORD.findall(text.lower()) if len(w) >= 3 and w not in _COMMON]


@dataclass(frozen=True)
class HelpLibrary:
    sections: tuple[HelpSection, ...]

    def read_for(self, question: str) -> HelpReading:
        """The sections the question's words name, best first, as many as `MOST_SECTIONS` and
        `MOST_CHARS` allow, each whole (module docstring)."""
        asked = set(_words(question))
        if not asked:
            return HelpReading((), 0)
        holding = Counter(w for s in self.sections for w in set(_words(f"{s.section} {s.text}")))
        total = len(self.sections)
        scored: list[tuple[float, int, HelpSection]] = []
        for i, section in enumerate(self.sections):
            body = Counter(_words(section.text))
            heading = Counter(_words(section.section))
            score = 0.0
            for word in asked:
                if word in body or word in heading:
                    weight = math.log(1 + total / holding[word])
                    score += weight * (math.log(1 + body[word]) + 3 * heading[word])
            if score > 0:
                scored.append((score, i, section))
        scored.sort(key=lambda x: (-x[0], x[1]))
        chosen: list[HelpSection] = []
        used = 0
        for _, _, section in scored:
            if len(chosen) == MOST_SECTIONS:
                break
            if used + len(section.text) > MOST_CHARS:
                continue
            chosen.append(section)
            used += len(section.text)
        return HelpReading(tuple(chosen), len(scored))


def _sections_of(text: str, guide: str) -> list[HelpSection]:
    out: list[HelpSection] = []
    path: list[tuple[int, str]] = []
    lines: list[str] = []
    in_code = False

    def close() -> None:
        body = "\n".join(lines).strip()
        if path and body and path[0][1] not in NOT_HELP:
            out.append(HelpSection(guide, " › ".join(h for _, h in path), body))
        lines.clear()

    for line in text.splitlines():
        if line.startswith("```"):
            in_code = not in_code
        heading = None if in_code else _HEADING.match(line)
        if heading is None:
            lines.append(line)
            continue
        level = len(heading.group(1))
        close()
        if level == 1:
            # The guide's own title: not a section.
            path = []
            continue
        path = [(n, h) for n, h in path if n < level] + [(level, heading.group(2))]
    close()
    return out


def load(root: Path = DOCS, guides: Sequence[tuple[str, str]] = GUIDES) -> HelpLibrary:
    """Every section of the guides under `root`. A guide that is not there is a programming error:
    the image carries both, and a test holds the Dockerfile to it."""
    sections: list[HelpSection] = []
    for file, name in guides:
        sections += _sections_of((root / file).read_text(encoding="utf-8"), name)
    return HelpLibrary(tuple(sections))
