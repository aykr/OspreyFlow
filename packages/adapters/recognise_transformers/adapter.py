"""`RecognisePort` on a Hugging Face token-classification model (Apache-2.0 transformers) —
`06_DECISIONS.md` ADR-108 phase D, ruling Q3.

In process, like the spaCy adapter. The default model
(`elastic/distilbert-base-cased-finetuned-conll03-english`, Elastic's, the licence register's W8c;
0.7.6 item 5.14 and ADR-154 Amendment 1, in place of `dslim/bert-base-NER`, which R273 took out of
0.7.5 for want of a publisher's seat) tags CoNLL-2003's PER, ORG, LOC and MISC (B-/I- in its
config, grouped by word with `aggregation_strategy="first"`); the first three are normalised to
the suite's canonical core — PER → PERSON and LOC → GPE (CoNLL's LOC covers the geopolitical
names the suite means; the approximation is this adapter's, said here, never silent) — and
anything else keeps the model's own tag. Weights load from the local Hugging Face cache; they are
fetched once (an authorised download) and the deployment serves them from disk thereafter.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Any

from ports.recognise import RecognisedEntity, RecogniseResult, RecogniserRefusedError

MAX_CHARS = 100_000

_CANONICAL = {"PER": "PERSON", "ORG": "ORG", "LOC": "GPE"}

#: The Hugging Face commit each model this adapter names is fetched at (PL11, 21 November 2026:
#: the fetch was unpinned and followed the Hub's `main`). The default model at this commit is
#: Apache-2.0 on its model card (`spec/LICENCE_REGISTER.yaml`'s W8c holds the row, where it was
#: read, and its publisher's and origin's seats). One line per model: the register's derivation
#: reads `"<model>": "<commit>"` as written. A model with no entry here is loaded as before, at the
#: Hub's `main`; only the default is pinned.
PINNED_REVISIONS: dict[str, str] = {
    "elastic/distilbert-base-cased-finetuned-conll03-english": "ac68e05b23b29ba32563ab18b633bb1423d859f8",  # noqa: E501
}


@dataclass
class RecogniseTransformersAdapter:
    model_name: str = "elastic/distilbert-base-cased-finetuned-conll03-english"
    #: Overrides `PINNED_REVISIONS` for this model; `None` takes its pin, or `main` with no pin.
    revision: str | None = None
    _pipeline: Any = field(default=None, repr=False)

    def _load(self) -> Any:
        if self._pipeline is None:
            from transformers import pipeline

            self._pipeline = pipeline(
                "token-classification",
                model=self.model_name,
                revision=self.revision or PINNED_REVISIONS.get(self.model_name),
                # "first": a word's tag is its first piece's. "simple" groups by piece, and the
                # default model tags "##wick" of "Fenwick Moor" B-LOC, so one place came back as two
                # (measured on the real model, 18 December 2026, 0.7.6 item 5.14).
                aggregation_strategy="first",
            )
        return self._pipeline

    async def recognise(self, text: str) -> RecogniseResult:
        if len(text) > MAX_CHARS:
            raise RecogniserRefusedError(
                f"the text is {len(text):,} characters; this recogniser reads at most {MAX_CHARS:,}"
            )
        if not text.strip():
            return RecogniseResult(recogniser=f"transformers:{self.model_name}", entities=[])
        ner = self._load()
        found = await asyncio.to_thread(ner, text)
        entities: list[RecognisedEntity] = []
        for hit in found:
            start, end = int(hit["start"]), int(hit["end"])
            entities.append(
                RecognisedEntity(
                    label=_CANONICAL.get(hit["entity_group"], hit["entity_group"]),
                    # The exact characters at the span, never the tokeniser's reassembled word —
                    # the suite's own `text == given[start:end]` is the contract.
                    text=text[start:end],
                    start=start,
                    end=end,
                )
            )
        return RecogniseResult(recogniser=f"transformers:{self.model_name}", entities=entities)

    async def aclose(self) -> None:
        """Nothing held open; here so every recogniser closes the same way."""
