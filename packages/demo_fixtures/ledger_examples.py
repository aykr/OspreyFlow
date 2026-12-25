"""Operation Ledger's worked examples (DEMO-L, 0.7.7): the words and the names the pack opens with,
so the case is a finished example on the first day: its purpose and the one question it answers, a
sketch of the ring on one page, a saved "How are these connected?" answer, and a dossier that
cites it, concludes and is published. Written by `scripts.seed_ledger_examples`, through the
Conduit's own routes.

Synthetic throughout (rule 9). Every person and firm named here is already in `ledger.py`'s graph
(the ring's, the registry's and the trust's); this file invents no name, and the seed finds each
one by its words and stops if it is not there exactly once."""

from __future__ import annotations

from dataclasses import dataclass

#: The case's purpose, as an officer would write it: the story the pack opens on.
PURPOSE = (
    "A mail-forwarding address in Birmingham took twenty-six cash deposits just under £10,000. "
    "Who is behind it, and is it still going on?"
)
#: The one open question; the dossier answers it.
QUESTION = "Who stands behind Crescent Imports?"

#: The sketch (the Drawing board): the shell, the three people who paid in, and Hale's firm.
BOARD = "The ring on one page"


@dataclass(frozen=True)
class Find:
    """One item of the case by its words: found in the case's search, of one type, with the
    properties named; none or two stops the seed."""

    key: str
    query: str
    type: str
    properties: tuple[tuple[str, str], ...] = ()


FINDS: tuple[Find, ...] = (
    Find("brightpath", "Brightpath Consulting Ltd", "Organisation",
         (("name", "Brightpath Consulting Ltd"),)),
    Find("carter", "Carter", "Person", (("family_name", "Carter"),)),
    Find("ruiz", "Ruiz", "Person", (("family_name", "Ruiz"),)),
    Find("zelinsky", "Zelinsky", "Person", (("family_name", "Zelinsky"),)),
    Find("hale_logistics", "Hale Logistics Ltd", "Organisation",
         (("name", "Hale Logistics Ltd"),)),
    Find("petrov", "Petrov", "Person", (("family_name", "Petrov"),)),
    Find("nair", "Nair", "Person", (("family_name", "Nair"),)),
    Find("crescent", "Crescent Imports Ltd", "Organisation", (("name", "Crescent Imports Ltd"),)),
)  # fmt: skip

#: What the sketch starts from.
BOARD_ITEMS: tuple[str, ...] = ("brightpath", "carter", "ruiz", "zelinsky", "hale_logistics")

#: The saved result: "How are these connected?" from Elena Petrov to Crescent Imports Ltd.
RESULT_FROM = "petrov"
RESULT_TO = "crescent"

HYPOTHESIS = "Crescent Imports is controlled through the trust by Petrov and Nair"

#: The dossier's items: (key, side, comment).
ITEMS: tuple[tuple[str, str, str], ...] = (
    ("petrov", "for", "Holds 60% of Aegean Fiduciary Trust, which holds Tamarind Holdings, "
                      "which holds Crescent."),
    ("nair", "for", "Holds the other 40% of the trust."),
    ("hale_logistics", "against", "Took £82,500 back from the shell, but nothing shows it owns "
                                  "Crescent: a counterparty, not an owner."),
)  # fmt: skip
#: The cited result's side and comment.
RESULT_SIDE = "for"
RESULT_COMMENT = "The route from Petrov to Crescent runs through the trust and Tamarind."

#: A person's words and a word from the deployment's yardstick (`ontology/yardstick/phia.yaml`).
CONCLUSION = (
    "Elena Petrov and Priya Nair hold Crescent Imports through Aegean Fiduciary Trust and "
    "Tamarind Holdings. Part of Tamarind is held by Kestrel Nominees, a share nobody has stated: "
    "that is the next question.",
    "highly likely",
)
CLOSED_AS = "supported"
