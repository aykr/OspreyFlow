"""The datasets the demo seeds load (`06_DECISIONS.md` ADR-099).

Each seed writes every node and link it loads into its own dataset, and the case it makes reads
that dataset. `source` is the provenance `document_id` the seed has always written, which is how
`scripts.stamp_datasets` finds, in a store loaded before ADR-099, what each seed loaded.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from schemas.domain import DomainPack


@dataclass(frozen=True)
class SeedDataset:
    id: str
    name: str
    source: str
    #: The case the seed makes (`scripts/seed_internal.py`'s `DATASETS`), if it makes one.
    case_name: str | None = None
    #: ADR-126 decision 2: the domain packs the seed's case is set to while nobody has chosen,
    #: sorted and without repeats. Empty is the POLE core model, and is a setting like any other:
    #: a seed with no KYC customers does not draw the empty KYC card.
    domains: tuple[DomainPack, ...] = ()


ENRON = SeedDataset(
    id="enron",
    name="Enron corpus",
    source="enron-corpus",
    case_name="Enron corpus (real data, this machine only)",
)
#: 0.7.6 hand-off 009: probable-match examples (`probable_matches.py`). The large dataset is read by
#: two cases and is over the training floor; the small one stays on the default weights.
PROBABLE_MATCHES = SeedDataset(
    id="probable-matches",
    name="Probable matches (synthetic demo)",
    source="pm-prison-records",
    case_name="Probable matches (synthetic demo)",
)
PROBABLE_MATCHES_SMALL = SeedDataset(
    id="probable-matches-small",
    name="Probable matches, small (synthetic demo)",
    source="pm-small",
    case_name="Probable matches, small dataset (synthetic demo)",
)
#: The second case reading the large dataset: the property seizures' own review.
PROBABLE_MATCHES_SECOND_CASE = "Property seizures review (synthetic demo)"
FIXTURE_CORP = SeedDataset(
    id="fixture-corp",
    name="Fixture Corp",
    source="fixture-corp",
    case_name="Fixture Corp (synthetic demo)",
)
HMP = SeedDataset(
    id="hmp",
    name="HMP fixture",
    source="hmp-fixture",
    case_name="HMP fixture (synthetic demo)",
    domains=("fibo", "niem"),
)
PAYSIM = SeedDataset(
    id="paysim",
    name="PaySim",
    source="paysim-dataset",
    case_name="PaySim mobile money (internal)",
)
LEDGER = SeedDataset(
    id="ledger",
    name="Operation Ledger",
    source="ledger-fixture",
    case_name="Operation Ledger (synthetic demo)",
    domains=("fibo",),
)
SCENARIOS = SeedDataset(id="scenarios", name="Acceptance scenarios", source="fixture")
#: The Prison Intelligence Dataset (ADR-120 D6). The generator writes each element's provenance
#: `document_id` as `<source>:<dataset id>`, so `scripts.stamp_datasets` (the source, or the source
#: and a colon) finds each dataset's elements and never the other's.
#: R90 (the owner, 5 December 2026): the demo case is "Fenwick Moor throw-overs", reading this
#: dataset, "Prison Intelligence Dataset (synthetic demo)". The registration's id is unchanged, so a
#: deployment seeded before keeps its dataset under its old name (`register` keeps a held record).
PID = SeedDataset(
    id="prison-intelligence",
    name="Prison Intelligence Dataset (synthetic demo)",
    source="pid-generator",
    case_name="Fenwick Moor throw-overs",
    domains=("niem",),
)
PID_SCALE = SeedDataset(
    id="prison-intelligence-scale",
    name="Prison Intelligence Dataset: scale cohort (synthetic)",
    source="pid-scale-generator",
    case_name="Prison Intelligence Dataset: scale cohort (synthetic demo)",
    domains=("niem",),
)

#: ADR-138: the cyber starter's synthetic STIX 2.1 intrusion (`demo_fixtures.cyber_intrusion`).
CYBER_INTRUSION = SeedDataset(
    id="cyber-intrusion",
    name="Cyber intrusion (synthetic)",
    source="cyber-intrusion-generator",
    case_name="Cyber intrusion (synthetic demo)",
    domains=("stix",),
)

#: 0.7.7 DEMO-P (D-391): a council's counter-fraud case (`demo_fixtures.public_money`).
PUBLIC_MONEY = SeedDataset(
    id="public-money",
    name="Public money (synthetic)",
    source="public-money-fixture",
    case_name="Public money (synthetic demo)",
    domains=("fibo",),
)

SEED_DATASETS: tuple[SeedDataset, ...] = (
    ENRON, FIXTURE_CORP, HMP, LEDGER, PAYSIM, SCENARIOS, PID, PID_SCALE, CYBER_INTRUSION,
    PUBLIC_MONEY,
)  # fmt: skip


def domains_for(dataset_ids: Iterable[str]) -> list[DomainPack]:
    """The union of the named seeds' packs, sorted and without repeats (ADR-126 decision 2): what
    the harness's own case is created with, since its case holds every dataset it seeds. An id that
    is not a seed is a `KeyError` naming it, as the harness's own `--seed` handling is."""
    by_id = {seed.id: seed for seed in SEED_DATASETS}
    packs: set[DomainPack] = set()
    for dataset_id in dataset_ids:
        packs.update(by_id[dataset_id].domains)
    return sorted(packs)
