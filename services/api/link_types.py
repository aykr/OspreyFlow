"""Analyst-proposed relationship types, and the ontology they make — `06_DECISIONS.md` ADR-090 and
its Amendment 1 (step C of ADR-081).

An Editor proposes a type from the change form when none fits. It is usable at once in that case,
is probabilistic, and is kept here, never in `default.yaml`. Since ADR-143 decision 9 it is decided
on its dataset's Model tab (below); one made before ADR-099 Amendment 3, which names no dataset, is
still promoted (its basis chosen), rejected or retired by an `osprey-admin` holder of the proposing
unit, and is also offered where one of its links is in view. The proposer or an Author of the case
may withdraw a pending one.

**Nothing is ever rewritten.** Each proposal's links are stored under a label of its own,
`<name>__<proposal id>` (its `storage_name`), declared as a hidden type so the graph store accepts
the writes, and that label is an alias (`OntologySchema.storage_aliases`) of the name the links read
as: the proposal's own name while it is pending, and after it is rejected, withdrawn or retired; the
promoted name once it is promoted, merged into a type of its name, or renamed at promotion. So
renaming, merging and retiring change one mapping, and every link answers to it, restricted ones
included. A type promoted as Direct is Direct only from `direct_since`; links written before stay
probabilistic (ADR-081 decision 2).

`compose_ontology` is the one function that builds the ontology in force from `default.yaml` and
every proposal; `test_link_type_overlay.py` checks each rule of it.

**ADR-143 decision 9 and ADR-090 Amendment 4 (L3.5).** A proposal names its case's source dataset
(never the case's analyst layer) and is usable in that case alone until it is decided. A holder of
`accept_types` past the dataset's own gate decides it on the Studio's *1 Model* tab: *Add it to the
draft model* writes a `link_type` extension into the dataset's draft (status `accepted`), or
*Decline* (`rejected`). Its links can be promoted into the dataset (`promotion_refusals`, which
L3.4's promotion sheet calls) only once the version holding it is live; until then they stay in
the case's layer, and a declined type's stay there for good. Once live, the type is offered in
every case reading the dataset. ADR-090's deployment-wide promotion by an administrator stays only
for a proposal made before ADR-099 Amendment 3, which names no dataset.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any, Literal, Protocol

from pydantic import BaseModel, Field, ValidationError

from adapters.graph_arcadedb.naming import STORAGE_SEPARATOR
from conduit_common.identity import new_id
from ontology.handling import HandlingScheme
from schemas.domain import EdgeTypeDef, EntityTypeDef, OntologySchema, PoleClass, Principal
from schemas.units import unit_among

from .dataset_scope import analyst_layer, refuse_in_a_composite_case
from .investigations import InvestigationStore

if TYPE_CHECKING:
    from .link_type_store import LinkTypeProposalStore
    from .target_models import TargetModelStore
    from .working_set.service import WorkingSetService


class ProposalStatus(StrEnum):
    PENDING = "pending"
    PROMOTED = "promoted"
    REJECTED = "rejected"
    WITHDRAWN = "withdrawn"
    #: A same-name proposal whose links all fit a promoted type, recorded as merged into it.
    MERGED = "merged"
    #: Promoted, then retired by an administrator: no longer offered; its links stay.
    RETIRED = "retired"
    #: ADR-143 decision 9: added to its dataset's draft domain model by a data engineer on the
    #: Studio's Model tab; its links are promotable once that version is live.
    ACCEPTED = "accepted"


class LinkTypeProposal(BaseModel):
    id: str
    name: str
    label: str | None = None
    from_types: list[str]
    to_types: list[str]
    directed: bool = True
    colour: str | None = None
    thickness: int | None = Field(default=None, ge=1, le=5)
    investigation_id: str
    owning_unit: str
    proposed_by: str
    proposed_at: datetime
    reason: str
    #: Who first proposed it (015 point 2): an administrator's people transfer moves `proposed_by`
    #: to another person and leaves this, so the first proposer still decides it neither way.
    #: `None` while the holder is the first proposer (and for a row made before it was kept).
    first_proposed_by: str | None = None
    status: ProposalStatus = ProposalStatus.PENDING
    decided_by: str | None = None
    decided_at: datetime | None = None
    decision_reason: str | None = None
    #: Chosen by the administrator at promotion.
    basis: Literal["direct", "probabilistic"] | None = None
    #: The name it was promoted, merged or renamed under.
    promoted_name: str | None = None
    direct_since: datetime | None = None
    #: The source dataset of its case at proposal (ADR-099 Amendment 3; never the case's layer).
    #: Offered in that case alone until a data engineer of the dataset accepts it and its version
    #: is live (ADR-143 decision 9). `None` for one made before, which keeps ADR-090's case rule.
    dataset_id: str | None = None
    #: ET-P (0.7.7; D-259; the owner's answer (a) on the store): one store for both kinds of
    #: proposal. `link` for a relationship type (every row made before); `entity` for an entity
    #: type, which names no ends and carries its POLE class (`pole_class`, one of the five), chosen
    #: by the analyst and changeable by the data engineer before *Accept*.
    kind: Literal["link", "entity"] = "link"
    pole_class: PoleClass | None = None

    @property
    def storage_name(self) -> str:
        """The label this proposal's links are stored under, its own, never shared."""
        return f"{self.name}{STORAGE_SEPARATOR}{self.id}"

    @property
    def reads_as(self) -> str:
        """The name this proposal's links answer to now."""
        if self.status in (ProposalStatus.PROMOTED, ProposalStatus.MERGED, ProposalStatus.RETIRED):
            return self.promoted_name or self.name
        return self.name

    def in_force(self) -> EdgeTypeDef:
        """An accepted type as its dataset's live model has it: with the basis the data engineer
        chose, Direct only from `direct_since` (ADR-090 Amendment 4, decision 6 standing)."""
        return self.definition().model_copy(
            update={
                "basis": self.basis or "probabilistic",
                "direct_since": self.direct_since if self.basis == "direct" else None,
            }
        )

    def definition(self, name: str | None = None) -> EdgeTypeDef:
        """The type this proposal declares, under `name` (its own by default), probabilistic."""
        return EdgeTypeDef.model_validate(
            {
                "name": name or self.name,
                "from": list(self.from_types),
                "to": list(self.to_types),
                "directed": self.directed,
                "basis": "probabilistic",
                "colour": self.colour,
                "thickness": self.thickness,
                "label": self.label,
                "analyst_defined": True,
            }
        )


def compose_ontology(
    base: OntologySchema, proposals: Sequence[LinkTypeProposal], *, revision: int
) -> OntologySchema:
    """`default.yaml` plus every proposal: each proposal's hidden storage type and its alias, and
    a visible type for each name promoted and not retired. The version is the base's (ADR-090
    decision 2); `revision` is the overlay's own."""
    authored = [t for t in base.edge_types if not t.analyst_defined and not t.hidden]
    taken = {t.name for t in authored}
    promoted: dict[str, EdgeTypeDef] = {}
    storage: list[EdgeTypeDef] = []
    aliases: dict[str, str] = {}
    for proposal in sorted(proposals, key=lambda p: (p.proposed_at, p.id)):
        stored = proposal.definition(proposal.storage_name).model_copy(update={"hidden": True})
        storage.append(stored)
        aliases[proposal.storage_name] = proposal.reads_as
        if proposal.status is ProposalStatus.PROMOTED:
            name = proposal.reads_as
            if name in taken or name in promoted:
                continue  # a second promotion under one name is a merge, not a second type
            promoted[name] = proposal.definition(name).model_copy(
                update={
                    "basis": proposal.basis or "probabilistic",
                    "direct_since": proposal.direct_since if proposal.basis == "direct" else None,
                }
            )
    return base.model_copy(
        update={
            "edge_types": [*authored, *promoted.values(), *storage],
            "storage_aliases": aliases,
            "overlay_revision": revision,
        }
    )


#: ET-P (0.7.7): a proposed entity type's look on the canvas until a data engineer gives it its own:
#: its class's usual look in `default.yaml`.
_CLASS_LOOK: dict[str, tuple[str, str]] = {
    "person": ("indigo", "circle"),
    "object": ("cyan", "hexagon"),
    "location": ("ochre", "pin"),
    "organisation": ("azure", "square"),
    "event": ("moss", "diamond"),
}


def with_entity_overlay(
    ontology: OntologySchema, proposals: Sequence[LinkTypeProposal]
) -> OntologySchema:
    """ET-P (0.7.7; ADR-090's overlay, extended to entity types): the schema the graph store is
    given, with each entity-type proposal declared under its own hidden storage type
    (`<name>__<proposal id>`) with its POLE class, and an alias to its name, so its nodes can be
    written and read as its name. Whatever its status: a declined one's nodes stay in their case,
    as a declined link type's links do. For the graph store alone: the services' shared ontology
    is never given it, so no hidden entity type is offered, shown or counted through it. Returns a
    new schema; `ontology` is not changed."""
    entities = [p for p in proposals if p.kind == "entity" and p.pole_class is not None]
    if not entities:
        return ontology
    declared: list[EntityTypeDef] = []
    aliases = dict(ontology.storage_aliases)
    for p in sorted(entities, key=lambda e: (e.proposed_at, e.id)):
        channel, shape = _CLASS_LOOK[p.pole_class or "object"]
        declared.append(
            EntityTypeDef.model_validate(
                {"name": p.storage_name, "pole_class": p.pole_class, "channel": channel,
                 "shape": shape, "hidden": True}
            )
        )
        aliases[p.storage_name] = p.name
    return ontology.model_copy(
        update={"entity_types": [*ontology.entity_types, *declared], "storage_aliases": aliases}
    )


#: A relationship type's name: capitals, digits and single underscores, as `default.yaml`'s are.
_NAME = re.compile(r"^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$")
MAX_NAME_CHARS = 48
MAX_REASON_CHARS = 2000


class ProposalNotFoundError(Exception):
    """No such proposal, or one of another unit: one refusal for both (ADR-090 decision 9)."""


class ProposalRefusedError(Exception):
    """A proposal or a decision the rules refuse, said in words the analyst can act on."""


class CaseType(BaseModel):
    """A relationship type a link in a case may take, and the label its links are written under:
    its own name for a type in the ontology, the proposal's own label for a pending one."""

    definition: EdgeTypeDef
    storage_name: str
    #: Set for a pending proposal: who may act on it, and that it is not yet in the ontology.
    proposal_id: str | None = None


class CaseEntityType(BaseModel):
    """ET-P (0.7.7): an entity type a case may draw a node of that is not the ontology's own: a
    proposal made in this case (pending, or accepted and not yet live), or one a data engineer
    accepted into the model of a dataset the case reads, once that version is live. Its nodes are
    written under `storage_name` and read as its name."""

    name: str
    pole_class: str
    storage_name: str
    #: The proposal, while it is still the case's own (pending, or accepted and not yet live).
    proposal_id: str | None = None


#: ET-P: an entity type's name: a capital letter, then letters and digits, such as Drone or
#: PatrolBoat (no space, and never the storage separator).
_ENTITY_NAME = re.compile(r"^[A-Z][A-Za-z0-9]{1,47}$")


class _Schema(Protocol):
    async def apply_schema(self, schema: OntologySchema) -> object: ...


def _fits(proposal: LinkTypeProposal, definition: EdgeTypeDef) -> bool:
    """Every link a proposal could hold is a valid link of `definition`."""
    wild = "*" in definition.from_types
    return (
        proposal.directed == definition.directed
        and (wild or set(proposal.from_types) <= set(definition.from_types))
        and ("*" in definition.to_types or set(proposal.to_types) <= set(definition.to_types))
    )


#: Why a proposer is refused *Accept* and *Decline* of their own type (ADR-143 decision 9: never by
#: its proposer).
_PROPOSER_DECIDES_NOT = (
    "You proposed this type, so another data engineer of the dataset decides it."
)


def _proposers(proposal: LinkTypeProposal) -> set[str]:
    """Who proposed it: its holder now and who first proposed it (015 point 2)."""
    return {proposal.proposed_by, proposal.first_proposed_by or proposal.proposed_by}


class LinkTypeService:
    """Proposals, the types a case may use, and the decisions on them (ADR-090; ADR-143 decision 9).

    `ontology` is the one shared `OntologySchema` every service holds; `refresh` rewrites it in
    place to `compose_ontology` of the authored types and every proposal, and applies it to the
    graph store, so the store accepts a proposal's label and reads it under its name. Routes check
    the case access level (Editor to propose, Author or the proposer to withdraw); a dataset's
    proposals are decided past the dataset's gate with `accept_types`, by its store reads that name
    the dataset; one with no dataset by `osprey-admin` through `get_authorized`, so another unit's
    is not found."""

    def __init__(
        self,
        store: LinkTypeProposalStore,
        ontology: OntologySchema,
        graph: _Schema,
        working_set: WorkingSetService,
        investigations: InvestigationStore,
        *,
        models: TargetModelStore | None = None,
    ) -> None:
        #: Each dataset's domain model (ADR-140 R12), where an accepted type is written; `None`
        #: only for a test of ADR-090's own rules, when nothing can be accepted.
        self._models = models
        self._store = store
        self._ontology = ontology
        self._base = ontology.model_copy(deep=True)
        self._graph = graph
        self._working_set = working_set
        self._investigations = investigations
        self._proposals: list[LinkTypeProposal] = []

    async def refresh(self) -> None:
        """Compose the ontology in force from the store and apply it."""
        self._proposals = await self._store.all()
        composed = compose_ontology(
            self._base, self._proposals, revision=await self._store.revision()
        )
        for field in ("edge_types", "storage_aliases", "overlay_revision"):
            setattr(self._ontology, field, getattr(composed, field))
        # ET-P (0.7.7): the graph store is also given each entity-type proposal's hidden storage
        # type; the shared ontology is not (`with_entity_overlay`).
        entities = await self._store.all(kind="entity")
        await self._graph.apply_schema(with_entity_overlay(self._ontology, entities))

    async def _current(self) -> None:
        """Another process may have decided since this one composed: catch up if so."""
        if await self._store.revision() != self._ontology.overlay_revision:
            await self.refresh()

    async def type_named(
        self, name: str, investigation_id: str, principal: Principal
    ) -> CaseType | None:
        """The type a link read as `name` has in this case, offered or not: one in the ontology;
        the latest of this case's own proposals its links read as (pending, rejected, withdrawn or
        retired); or a type accepted into the case's dataset's live model. Never another case's
        proposal (rule 3: its ends would show in a refusal, and a link could be written under its
        label; the independent review of L3.5, blocker 3). A link already of a type no longer
        offered can still be corrected in other ways (`link_changes.py`)."""
        found = self._ontology.edge_type(name)
        if found is not None and not found.hidden:
            return CaseType(definition=found, storage_name=name)
        own = [
            p for p in await self._store.named_in_case(investigation_id, None) if p.reads_as == name
        ]
        if own:
            proposal = own[-1]
            return CaseType(
                definition=proposal.definition(name),
                storage_name=proposal.storage_name,
                proposal_id=proposal.id if proposal.status is ProposalStatus.PENDING else None,
            )
        for accepted in await self._accepted_in_force(principal):
            if accepted.name == name:
                return CaseType(definition=accepted.in_force(), storage_name=accepted.storage_name)
        return None

    async def _model_link_types(self, dataset_id: str | None) -> tuple[set[str], set[str], int]:
        """The link-type extensions in force in the dataset's live model, those in its draft, and
        the draft's version (0 for none)."""
        if self._models is None or dataset_id is None:
            return set(), set(), 0
        live = await self._models.live(dataset_id)
        draft = await self._models.draft(dataset_id)

        def named(model: Any) -> set[str]:
            if model is None:
                return set()
            return {
                e.name for e in model.extensions if e.kind == "link_type" and e.retired_in is None
            }

        return named(live), named(draft), draft.version if draft is not None else 0

    async def _model_types_by_kind(
        self, dataset_id: str
    ) -> dict[str, tuple[set[str], set[str]]]:
        """ET-P (0.7.7; INT 033 point 3): for each kind of proposal, the names its extensions hold
        in the dataset's live model and in its draft: a link type's are `link_type` extensions, an
        entity type's `entity_type` ones. The Model tab reads each proposal against its own kind."""
        if self._models is None:
            return {"link": (set(), set()), "entity": (set(), set())}
        live = await self._models.live(dataset_id)
        draft = await self._models.draft(dataset_id)

        def named(model: Any, kind: str) -> set[str]:
            if model is None:
                return set()
            # INT 036: in any letter case, as `_accept_entity` compares names.
            return {
                e.name.lower() for e in model.extensions
                if e.kind == kind and e.retired_in is None
            }  # fmt: skip

        return {
            "link": (named(live, "link_type"), named(draft, "link_type")),
            "entity": (named(live, "entity_type"), named(draft, "entity_type")),
        }

    async def _accepted_in_force(self, principal: Principal) -> list[LinkTypeProposal]:
        """The accepted types of the datasets this case reads whose model version is live."""
        found: list[LinkTypeProposal] = []
        for dataset_id in _sources_of(principal):
            live, _, _ = await self._model_link_types(dataset_id)
            found += [
                p
                for p in await self._store.accepted_for_datasets([dataset_id])
                if p.status is ProposalStatus.ACCEPTED and p.name in live
            ]
        return found

    async def case_types(self, investigation_id: str, principal: Principal) -> dict[str, CaseType]:
        """Every type a link in this case may take: the ontology's (the OspreyFlow default
        dataset's); the types a data engineer accepted into the model of a dataset the case reads,
        once that version is live; then the proposals made in this case alone, pending or accepted
        and not yet live (ADR-143 decision 9; ADR-090 Amendment 4, "within the case"). Another case
        reading the same dataset is offered none of them (rule 3). A proposal made before ADR-099
        Amendment 3 names no dataset and keeps ADR-090's rule: also a case where one of its links
        is in view."""
        await self._current()
        offered = {
            t.name: CaseType(definition=t, storage_name=t.name)
            for t in self._ontology.edge_types
            if not t.hidden
        }
        for accepted in await self._accepted_in_force(principal):
            offered.setdefault(
                accepted.name,
                CaseType(definition=accepted.in_force(), storage_name=accepted.storage_name),
            )
        pending = list(await self._store.pending_for_cases([investigation_id]))
        pending += [
            p
            for p in await self._store.named_in_case(investigation_id, None)
            if p.status in _ACCEPTED_STATES and p.dataset_id is not None
        ]
        _, edges = await self._working_set.visible_membership(investigation_id, principal)
        in_view = sorted({e.type for e in edges} - set(offered))
        if in_view:
            pending += [p for p in await self._store.pending_named(in_view) if p.dataset_id is None]
        for proposal in pending:
            if proposal.name not in offered:
                offered[proposal.name] = CaseType(
                    definition=proposal.definition(),
                    storage_name=proposal.storage_name,
                    proposal_id=proposal.id,
                )
        return offered

    async def _model_entity_types(self, dataset_id: str | None) -> set[str]:
        """The entity-type extensions in force in the dataset's live model."""
        if self._models is None or dataset_id is None:
            return set()
        live = await self._models.live(dataset_id)
        if live is None:
            return set()
        return {e.name for e in live.extensions if e.kind == "entity_type" and e.retired_in is None}

    async def case_entity_types(
        self, investigation_id: str, principal: Principal
    ) -> dict[str, CaseEntityType]:
        """ET-P (0.7.7): every entity type this case may draw beyond the ontology's: those a data
        engineer accepted into the model of a dataset the case reads, once that version is live;
        then this case's own proposals, pending or accepted and not yet live. Another case reading
        the same dataset is offered none of the latter (rule 3; 007: never named, offered or
        counted outside its case)."""
        await self._current()
        offered: dict[str, CaseEntityType] = {}
        for dataset_id in _sources_of(principal):
            live = await self._model_entity_types(dataset_id)
            for p in await self._store.accepted_for_datasets([dataset_id], kind="entity"):
                if p.name in live and p.pole_class is not None:
                    offered.setdefault(p.name, CaseEntityType(
                        name=p.name, pole_class=p.pole_class,
                        storage_name=p.storage_name))  # fmt: skip
        own = await self._store.pending_for_cases([investigation_id], kind="entity")
        own += [
            p
            for p in await self._store.named_in_case(investigation_id, None, kind="entity")
            if p.status in _ACCEPTED_STATES
        ]
        for p in own:
            if p.name not in offered and p.pole_class is not None:
                offered[p.name] = CaseEntityType(
                    name=p.name, pole_class=p.pole_class, storage_name=p.storage_name,
                    proposal_id=p.id,
                )  # fmt: skip
        return offered

    async def propose_entity(
        self,
        investigation_id: str,
        principal: Principal,
        *,
        name: str,
        pole_class: str,
        reason: str,
    ) -> LinkTypeProposal:
        """ET-P (0.7.7; D-259): an entity type proposed in a case, with its POLE class and its
        reason, for a data engineer of the case's dataset to decide on the Model tab (or by a
        merge), as a link type is (ADR-143 decision 9). Refused in words: a name the ontology
        already has in any case, one that is no type name, the same name twice in the case, no
        reason, a class that is not one of the five, a case that reads no dataset."""
        await self._current()
        name = name.strip()
        if not _ENTITY_NAME.match(name):
            raise ProposalRefusedError(
                "A type name is a capital letter, then letters and digits, such as Drone or "
                "PatrolBoat, at most 48 characters."
            )
        listed = {t.name.lower(): t.name for t in self._ontology.entity_types if not t.hidden}
        if name.lower() in listed:
            raise ProposalRefusedError(
                f"{listed[name.lower()]} is already a type in the ontology: use it instead."
            )
        reason = reason.strip()
        if not reason or len(reason) > MAX_REASON_CHARS:
            raise ProposalRefusedError(
                f"Say why a new type is needed: a reason of at most {MAX_REASON_CHARS} characters."
            )
        if pole_class not in ("person", "object", "location", "event", "organisation"):
            raise ProposalRefusedError(
                "Choose what kind of thing it is: a person, an object, a location, an event or "
                "an organisation."
            )
        case = await self._investigations.get(investigation_id)
        offered = await self.case_entity_types(case.id, principal)
        if name.lower() in {n.lower() for n in offered}:
            raise ProposalRefusedError(f"{name} is already offered in this case: use it instead.")
        dataset_id = next(iter(_sources_of(principal)), None)
        if dataset_id is None:
            raise ProposalRefusedError(
                "This case reads no dataset, so a type proposed here has no data engineer to "
                "decide it: choose the case's dataset first."
            )
        await refuse_in_a_composite_case()
        if name in await self._model_entity_types(dataset_id):
            raise ProposalRefusedError(
                f"{name} is already in this dataset's domain model: use it instead."
            )
        proposal = LinkTypeProposal(
            id=new_id(), name=name, kind="entity", pole_class=PoleClass(pole_class),
            from_types=[], to_types=[], directed=False, investigation_id=case.id,
            owning_unit=case.owning_unit, dataset_id=dataset_id, proposed_by=principal.id,
            proposed_at=datetime.now(UTC), reason=reason,
        )  # fmt: skip
        await self._store.create(proposal)
        await self.refresh()
        return proposal

    def _check_name(self, name: str) -> None:
        if len(name) > MAX_NAME_CHARS or not _NAME.match(name) or len(name) < 3:
            raise ProposalRefusedError(
                "A type name is three or more capital letters, digits and single underscores, "
                f"such as KNOWN_TO, at most {MAX_NAME_CHARS} characters."
            )
        if self._ontology.edge_type(name) is not None:
            raise ProposalRefusedError(f"{name} is already a type in the ontology: use it instead.")

    async def propose(
        self,
        investigation_id: str,
        principal: Principal,
        *,
        name: str,
        from_types: list[str],
        to_types: list[str],
        directed: bool,
        colour: str | None,
        thickness: int | None,
        label: str | None,
        reason: str,
    ) -> LinkTypeProposal:
        await self._current()
        name = name.strip()
        self._check_name(name)
        reason = reason.strip()
        if not reason or len(reason) > MAX_REASON_CHARS:
            raise ProposalRefusedError(
                f"Say why no type fits: a reason of at most {MAX_REASON_CHARS} characters."
            )
        known = {t.name for t in self._ontology.entity_types}
        for ends in (from_types, to_types):
            if not ends or any(t not in known for t in ends):
                raise ProposalRefusedError(
                    "Each end names one or more entity types of the ontology."
                )
        case = await self._investigations.get(investigation_id)
        if name in await self.case_types(case.id, principal):
            raise ProposalRefusedError(f"{name} is already offered in this case: use it instead.")
        dataset_id = next(iter(_sources_of(principal)), None)
        if dataset_id is None:
            # A case that reads nothing has no dataset to decide it (ADR-143 Amendment 4).
            raise ProposalRefusedError(
                "This case reads no dataset, so a type proposed here has no data engineer to "
                "decide it: choose the case's dataset first."
            )
        await refuse_in_a_composite_case()
        # The live model alone: a draft is the data engineers' (`edit_target_model`), and naming
        # what it holds would tell this case of another's accepted proposal. A name only in the
        # draft is caught at acceptance instead.
        live, _, _ = await self._model_link_types(dataset_id)
        if name in live:
            raise ProposalRefusedError(
                f"{name} is already in this dataset's domain model: use it instead."
            )
        try:
            proposal = LinkTypeProposal(
                id=new_id(),
                name=name,
                label=(label or "").strip() or None,
                from_types=sorted(set(from_types)),
                to_types=sorted(set(to_types)),
                directed=directed,
                colour=colour,
                thickness=thickness,
                investigation_id=case.id,
                owning_unit=case.owning_unit,
                # Its case's source dataset, never the case's analyst layer (ADR-143 decision 9).
                dataset_id=dataset_id,
                proposed_by=principal.id,
                proposed_at=datetime.now(UTC),
                reason=reason,
            )
            proposal.definition()  # the colour and thickness rules of every type
        except ValidationError as error:
            raise ProposalRefusedError(str(error.errors()[0]["msg"])) from error
        await self._store.create(proposal)
        await self.refresh()
        return proposal

    async def withdraw(
        self,
        investigation_id: str,
        proposal_id: str,
        principal: Principal,
        *,
        reason: str,
        is_author: bool,
    ) -> LinkTypeProposal:
        """The proposer or an Author of its case withdraws a pending proposal, from its case alone:
        from another case, even one reading the same dataset, it is not found (rule 3)."""
        # The case is in the store's query: another case's proposal is never read (rule 3).
        proposal = await self._store.get_for_case(proposal_id, investigation_id)
        if proposal.status is not ProposalStatus.PENDING:
            raise ProposalNotFoundError(proposal_id)
        if proposal.proposed_by != principal.id and not is_author:
            raise ProposalRefusedError(
                "Only its proposer or an Author of the case may withdraw it."
            )
        await self._decide(proposal, ProposalStatus.WITHDRAWN, principal, reason)
        await self.refresh()
        return await self._store.get(proposal_id)

    async def case_proposals(
        self, investigation_id: str, proposal_ids: Sequence[str]
    ) -> dict[str, LinkTypeProposal]:
        """ET-S (0.7.7): these proposals of this case, by id, for its Submitted data to say each new
        type's class and why it was proposed. The case is in the store's query: another case's,
        or one gone, is left out (rule 3)."""
        wanted = list(dict.fromkeys(proposal_ids))
        if not wanted:
            return {}
        # One query for them all (INT's read of ET-S, item 5), not one per id.
        held = {p.id: p for p in await self._store.list_for_case(wanted, investigation_id)}
        return {pid: held[pid] for pid in wanted if pid in held}

    async def discard(self, investigation_id: str, proposal_id: str) -> None:
        """Take back a proposal this request has just made, when what it was made for could not be
        written (review2's M1: the board's new type whose submission or link failed). Pending and
        in its own case alone (the store's query); the revision rises so no process keeps offering
        it."""
        if await self._store.discard(proposal_id, investigation_id):
            await self._store.bump_revision()
        await self.refresh()

    async def proposals(self, principal: Principal) -> list[LinkTypeProposal]:
        """The administrator's list: their own unit's proposals that name no dataset, newest first,
        chosen in the store's query (L2.7)."""
        return await self._store.list_authorized(principal, without_dataset=True)

    async def _pending_for_decision(
        self, proposal_id: str, principal: Principal
    ) -> LinkTypeProposal:
        proposal = await self._store.get_authorized(proposal_id, principal)
        if proposal.dataset_id is not None:
            # ADR-090 Amendment 4: decided on its dataset's Model tab, never deployment-wide.
            raise ProposalRefusedError(
                "This type belongs to a dataset: a data engineer of that dataset decides it on "
                "the Ingest Studio's Model tab."
            )
        if proposal.status is not ProposalStatus.PENDING:
            raise ProposalRefusedError(f"This proposal is already {proposal.status.value}.")
        return proposal

    async def _decide(
        self,
        proposal: LinkTypeProposal,
        status: ProposalStatus,
        principal: Principal,
        reason: str,
        **fields: object,
    ) -> None:
        """Records a decision, only from the status `proposal` was read with, so a decision made
        meanwhile by someone else is never overwritten."""
        _check_reason(reason)
        written = await self._store.decide(
            proposal.id,
            status=status,
            by=principal.id,
            at=datetime.now(UTC),
            reason=reason.strip(),
            only_from=proposal.status,
            **fields,  # type: ignore[arg-type]
        )
        if not written:
            raise ProposalRefusedError("Someone decided this proposal a moment ago: read it again.")

    async def promote(
        self,
        proposal_id: str,
        principal: Principal,
        *,
        basis: Literal["direct", "probabilistic"],
        reason: str,
        rename_to: str | None = None,
    ) -> LinkTypeProposal:
        """Into the ontology for every case, under its name or `rename_to`, with the basis the
        administrator chooses; Direct only from now on (`direct_since`). A type of that name
        already promoted takes it as merged if its links fit, and is refused otherwise: rename it.
        Pending proposals of the same name in the unit whose links fit are merged into it."""
        await self._current()
        proposal = await self._pending_for_decision(proposal_id, principal)
        name = (rename_to or proposal.name).strip()
        existing = self._ontology.edge_type(name)
        if existing is not None and not existing.analyst_defined:
            raise ProposalRefusedError(f"{name} is an authored type: promote under another name.")
        now = datetime.now(UTC)
        if existing is not None:
            if not _fits(proposal, existing):
                raise ProposalRefusedError(
                    f"Its links do not all fit {name} as promoted: promote it under a new name."
                )
            await self._decide(
                proposal, ProposalStatus.MERGED, principal, reason, promoted_name=name
            )
        else:
            if rename_to is not None:
                self._check_name(name)
            await self._decide(
                proposal,
                ProposalStatus.PROMOTED,
                principal,
                reason,
                basis=basis,
                promoted_name=name,
                direct_since=now if basis == "direct" else None,
            )
            promoted = proposal.definition(name)
            for other in await self._store.pending_named([proposal.name]):
                # A proposal naming a dataset is its Model tab's alone (ADR-090 Amendment 4).
                if (
                    other.dataset_id is None
                    and unit_among(other.owning_unit, principal)
                    and _fits(other, promoted)
                ):
                    await self._decide(
                        other,
                        ProposalStatus.MERGED,
                        principal,
                        f"Merged into {name}: {reason}",
                        promoted_name=name,
                    )
        await self._store.bump_revision()
        await self.refresh()
        return await self._store.get(proposal_id)

    async def reject(
        self, proposal_id: str, principal: Principal, *, reason: str
    ) -> LinkTypeProposal:
        """No longer offered; its links keep reading as its name."""
        proposal = await self._pending_for_decision(proposal_id, principal)
        await self._decide(proposal, ProposalStatus.REJECTED, principal, reason)
        await self.refresh()
        return await self._store.get(proposal_id)

    async def retire(
        self, name: str, principal: Principal, *, reason: str
    ) -> list[LinkTypeProposal]:
        """A type the unit promoted, no longer offered anywhere; its links stay and read as it."""
        await self._current()
        promoted = [
            p
            for p in await self._store.list_authorized(principal)
            if p.status is ProposalStatus.PROMOTED and p.reads_as == name
        ]
        if not promoted:
            raise ProposalNotFoundError(name)
        for proposal in promoted:
            await self._decide(proposal, ProposalStatus.RETIRED, principal, reason)
        await self._store.bump_revision()
        await self.refresh()
        return [await self._store.get(p.id) for p in promoted]

    # --- ADR-143 decision 9: the Studio's Model tab, and what may be promoted ------------------

    async def reopen_after_a_failed_merge(
        self, dataset_id: str, before: dict[str, ProposalStatus], *, names: Sequence[str]
    ) -> list[str]:
        """FC11 (C-0919; review3's M2): each of the dataset's proposals a failed merge moved from
        pending (its own acceptance, and any it merged into it) is pending again, so it can be
        merged again. `before` is each proposal's status as the merge read it first; `names` the
        merge's own types (another's acceptance meanwhile is theirs: review3's third pass, S1).
        Answers the ids given back."""
        back = [
            p.id
            for p in await self._store.for_dataset(dataset_id)
            if p.name in names
            and before.get(p.id) is ProposalStatus.PENDING
            and p.status in (ProposalStatus.ACCEPTED, ProposalStatus.MERGED)
            and await self._store.reopen(p.id)
        ]
        if back:
            await self._store.bump_revision()
            await self.refresh()
        return back

    async def dataset_proposals(self, dataset_id: str) -> list[LinkTypeProposal]:
        """The Model tab's list: every proposal of this dataset, newest first. The route has
        passed the dataset's own gate; the store's query names the dataset (rule 3)."""
        return await self._store.for_dataset(dataset_id)

    async def dataset_proposal_views(
        self, dataset_id: str, *, may_read_words: bool = True
    ) -> list[ModelProposalView]:
        """The Model tab's list, each proposal with where its type stands in the dataset's model.
        A reader `may_read_proposal_words` refuses is told each proposal exists and is above their
        clearance, without its words (ADR-143 Amendment 4's *Open*, the strict reading)."""
        held = await self._model_types_by_kind(dataset_id)
        views = []
        for proposal in await self._store.for_dataset(dataset_id):
            live, drafted = held[proposal.kind]
            name = proposal.name.lower()
            where: Literal["live", "draft"] | None = (
                "live" if name in live else "draft" if name in drafted else None
            )
            view = ModelProposalView.of(proposal, in_model=where)
            views.append(view if may_read_words else view.without_words())
        return views

    async def dataset_proposal(self, dataset_id: str, proposal_id: str) -> LinkTypeProposal:
        """One proposal of this dataset (0.7.6 item 8.18r): the store's query names the dataset, so
        another's is `ProposalNotFoundError`, as a missing one (rule 3)."""
        return await self._store.get_for_dataset(proposal_id, dataset_id)

    async def open_proposal_count(self, dataset_id: str) -> int:
        """How many of this dataset's proposals are still to decide (pending, or accepted and lost
        from both the live model and the draft), as a number alone: *Needs you* asks it only for a
        reader `may_read_proposal_words` clears (L2.7), so no proposal leaves the service."""
        held = await self._model_types_by_kind(dataset_id)
        return sum(
            1 for p in await self._store.for_dataset(dataset_id)
            if p.status is ProposalStatus.PENDING
            or (p.status is ProposalStatus.ACCEPTED
                and p.name.lower() not in held[p.kind][0] | held[p.kind][1])
        )  # fmt: skip

    async def _decidable(self, dataset_id: str, proposal_id: str) -> LinkTypeProposal:
        """A proposal of this dataset still to decide: pending, or accepted and then lost from
        both the live model and the draft (the draft discarded, or saved without it), which may be
        added again rather than left stuck."""
        proposal = await self._store.get_for_dataset(proposal_id, dataset_id)
        if proposal.status is ProposalStatus.PENDING:
            return proposal
        live, drafted = (await self._model_types_by_kind(dataset_id))[proposal.kind]
        lost = proposal.name.lower() not in live | drafted
        if proposal.status is ProposalStatus.ACCEPTED and lost:
            return proposal
        word = _STATUS_WORDS.get(proposal.status, proposal.status.value)
        raise ProposalRefusedError(f"This proposal is already {word}.")

    async def accept(
        self,
        dataset_id: str,
        proposal_id: str,
        principal: Principal,
        *,
        basis: Literal["direct", "probabilistic"] | None,
        reason: str,
        may_read_words: bool = True,
        pole_class: str | None = None,
    ) -> tuple[LinkTypeProposal, int]:
        """*Add it to the draft model*, with the basis the data engineer chooses (ADR-090
        Amendment 4, decision 6 standing): a `link_type` extension in the dataset's draft (opened
        if there is none), made live with the next model version (ADR-140 R12). Never by its own
        proposer (ADR-145 decision 7). The proposal is claimed first, by a write that succeeds only
        from the status read, so an acceptance racing a decline or a withdrawal loses cleanly; the
        extension is then appended under the dataset's model lock (`add_extension`), so two
        acceptances at once both land; if that is refused, the claim is given back. Pending
        proposals of the dataset of the same name whose links fit are merged into it. Answers the
        proposal and the draft's version."""
        await self._current()
        _check_reason(reason)
        _refuse_unread(may_read_words)
        proposal = await self._decidable(dataset_id, proposal_id)
        if principal.id in _proposers(proposal):
            raise ProposalRefusedError(_PROPOSER_DECIDES_NOT)
        if self._models is None:
            raise ProposalRefusedError("This deployment keeps no domain models to add it to.")
        if proposal.kind == "entity":
            return await self._accept_entity(dataset_id, proposal, principal, reason, pole_class)
        if basis is None:
            raise ProposalRefusedError(
                "Choose what stands behind its links, Direct or Probabilistic, before adding it."
            )
        found = self._ontology.edge_type(proposal.name)
        live, drafted, _ = await self._model_link_types(dataset_id)
        if (found is not None and not found.hidden) or proposal.name in live | drafted:
            raise ProposalRefusedError(
                f"{proposal.name} is already in this dataset's domain model: decline this one, "
                "saying which type to use."
            )
        now = datetime.now(UTC)
        claimed = await self._store.decide(
            proposal.id,
            status=ProposalStatus.ACCEPTED,
            by=principal.id,
            at=now,
            reason=reason.strip(),
            basis=basis,
            promoted_name=proposal.name,
            direct_since=now if basis == "direct" else None,
            only_from=proposal.status,
        )
        if not claimed:
            raise ProposalRefusedError("Someone decided this proposal a moment ago: read it again.")
        try:
            draft = await self._models.add_extension(
                dataset_id, proposal.name, "link_type", principal
            )
        except BaseException:
            # Back to exactly what it was: every field the claim wrote, not the status alone.
            await self._store.give_back(proposal)
            raise
        accepted = proposal.definition()
        for other in await self._store.for_dataset(dataset_id):
            if (
                other.id != proposal.id
                and other.name == proposal.name
                and other.status is ProposalStatus.PENDING
                and _fits(other, accepted)
            ):
                await self._store.decide(
                    other.id,
                    status=ProposalStatus.MERGED,
                    by=principal.id,
                    at=now,
                    reason=f"Merged into {proposal.name}: {reason.strip()}",
                    promoted_name=proposal.name,
                    only_from=ProposalStatus.PENDING,
                )
        await self.refresh()
        return await self._store.get(proposal_id), draft.version

    async def _accept_entity(
        self,
        dataset_id: str,
        proposal: LinkTypeProposal,
        principal: Principal,
        reason: str,
        pole_class: str | None,
    ) -> tuple[LinkTypeProposal, int]:
        """ET-P (0.7.7): *Accept* an entity type into the dataset's draft model as an `entity_type`
        extension with its POLE class: the analyst's, or the one the data engineer chose first (the
        owner's answer 2 (a)). Claimed first, as a link type's acceptance is; the class kept on the
        proposal so the graph store's overlay follows it (the adapter keeps no class, so nothing
        stored is rewritten); every claim given back if the draft refuses it."""
        given = pole_class or proposal.pole_class
        if given not in ("person", "object", "location", "event", "organisation"):
            raise ProposalRefusedError(
                "Choose what kind of thing it is: a person, an object, a location, an event or "
                "an organisation."
            )
        # Typed where it enters (0.7.7, run 3's mypy): one of the five, from here on.
        chosen = PoleClass(given)
        listed = {t.name.lower() for t in self._ontology.entity_types if not t.hidden}
        in_model = set()
        if self._models is not None:
            for model in (
                await self._models.live(dataset_id), await self._models.draft(dataset_id)
            ):
                if model is not None:
                    in_model |= {e.name.lower() for e in model.extensions if e.retired_in is None}
        if proposal.name.lower() in listed | in_model:
            raise ProposalRefusedError(
                f"{proposal.name} is already in this dataset's domain model: turn this one down, "
                "saying which type to use."
            )
        now = datetime.now(UTC)
        claimed = await self._store.decide(
            proposal.id, status=ProposalStatus.ACCEPTED, by=principal.id, at=now,
            reason=reason.strip(), promoted_name=proposal.name, only_from=proposal.status,
        )  # fmt: skip
        if not claimed:
            raise ProposalRefusedError("Someone decided this proposal a moment ago: read it again.")
        try:
            assert self._models is not None
            draft = await self._models.add_extension(
                dataset_id, proposal.name, "entity_type", principal, pole_class=chosen
            )
        except BaseException:
            await self._store.give_back(proposal)
            raise
        # Only once the draft holds it, so a refused draft leaves the class as the analyst chose.
        if chosen != proposal.pole_class:
            await self._store.reclass(proposal.id, chosen)
        await self.refresh()
        return await self._store.get(proposal.id), draft.version

    async def decline(
        self,
        dataset_id: str,
        proposal_id: str,
        principal: Principal,
        *,
        reason: str,
        may_read_words: bool = True,
    ) -> LinkTypeProposal:
        """*Decline*, with a reason: no longer offered; its links stay in its case's layer for
        good and keep reading as its name. Only from pending, by a write that checks it. Never by
        its proposer, as *Accept* (013; INT 033 point 1: the *Super user* preset holds both
        `propose_types` and `accept_types`); they may withdraw it from its case instead."""
        _check_reason(reason)
        _refuse_unread(may_read_words)
        proposal = await self._store.get_for_dataset(proposal_id, dataset_id)
        if principal.id in _proposers(proposal):
            raise ProposalRefusedError(_PROPOSER_DECIDES_NOT)
        decided = proposal.status is ProposalStatus.PENDING and await self._store.decide(
            proposal.id,
            status=ProposalStatus.REJECTED,
            by=principal.id,
            at=datetime.now(UTC),
            reason=reason.strip(),
            only_from=ProposalStatus.PENDING,
        )
        if not decided:
            word = _STATUS_WORDS.get(proposal.status, proposal.status.value)
            raise ProposalRefusedError(f"This proposal is already {word}.")
        await self.refresh()
        return await self._store.get(proposal_id)

    async def promotion_refusals(
        self, investigation_id: str, principal: Principal, names: Sequence[str]
    ) -> dict[str, str | None]:
        """For each link type named, why its links cannot be promoted from this case into the
        case's source dataset, or `None` when they can (ADR-143 decisions 8 and 9). L3.4's
        promotion sheet calls this for every drawn link it lists. A type of the ontology is
        `None` here: whether the dataset's model holds it is the sheet's own check. A proposal of
        another case is answered exactly as a name that is no type at all (rule 3)."""
        await self._current()
        mine = await self._store.named_in_case(investigation_id, list(names))
        in_force = {p.name for p in await self._accepted_in_force(principal)}
        answers: dict[str, str | None] = {}
        for name in names:
            found = self._ontology.edge_type(name)
            if found is not None and not found.hidden:
                answers[name] = None
                continue
            own = [p for p in mine if p.reads_as == name]
            if not own:
                # No proposal of this case's own: only a type accepted and live in the case's
                # dataset, used here as the dataset's, may go.
                answers[name] = (
                    None if name in in_force else f"{name} is not a link type of this case."
                )
                continue
            # The case's own proposal decides, never another case's acceptance (the independent
            # review of L3.5, blocker 2), judged against the live model of the dataset it names.
            latest = own[-1]
            if latest.status not in _ACCEPTED_STATES:
                answers[name] = _why_not(name, latest.status)
                continue
            live, drafted, draft_version = await self._model_link_types(latest.dataset_id)
            if name in live:
                answers[name] = None
            elif name in drafted:
                answers[name] = (
                    f"{name} is accepted into the draft domain model, version {draft_version}: "
                    "its links can be promoted once that version is made live."
                )
            else:
                answers[name] = (
                    f"{name} is accepted but is not in the dataset's domain model in force or in "
                    "its draft: a data engineer of the dataset adds it again on the Model tab "
                    "before its links can be promoted."
                )
        return answers


_STATUS_WORDS = {ProposalStatus.REJECTED: "declined", ProposalStatus.ACCEPTED: "accepted"}
_ACCEPTED_STATES = (ProposalStatus.ACCEPTED, ProposalStatus.MERGED)


def _why_not(name: str, status: ProposalStatus) -> str:
    if status is ProposalStatus.PENDING:
        return (
            f"{name} is proposed, not yet accepted by a data engineer of the dataset: its links "
            "stay in the case's layer until it is."
        )
    if status is ProposalStatus.REJECTED:
        return f"{name} was declined: its links stay in the case's layer for good."
    return f"{name} was {status.value}: its links stay in the case's layer."


def may_read_proposal_words(reader: Principal, marking: str, scheme: HandlingScheme) -> bool:
    """Whether the Model tab shows a proposal's words (its name, label, meaning, proposer and the
    reasons given) to `reader`: text written in a case, shown to a data engineer who may hold no
    level on it. **The strict reading, until the owner rules** (ADR-143 Amendment 4's *Open*):
    only to one cleared for the case's marking, its dataset's highest allowed marking (the case's
    ceiling, ADR-143 Amendment 2 decision 3), or the scheme's highest where none is set. The
    owner's (a), "show it to every `accept_types` holder of the dataset", is `return True`."""
    return scheme.clears(reader.clearance, marking)


def _refuse_unread(may_read_words: bool) -> None:
    if not may_read_words:
        raise ProposalRefusedError(
            "This proposal is above your clearance: a data engineer of the dataset cleared for "
            "it decides it."
        )


def _check_reason(reason: str) -> None:
    reason = reason.strip()
    if not reason or len(reason) > MAX_REASON_CHARS:
        raise ProposalRefusedError(
            f"Say why: a reason of at most {MAX_REASON_CHARS} characters is required."
        )


def _sources_of(principal: Principal) -> list[str]:
    """The datasets a case-scoped principal reads, but the case's own analyst layer: a proposal
    joins its case's source dataset, never the layer (ADR-143 decisions 1 and 9). The layer is
    held beside the read set by `dataset_scope` for the request."""
    layer = analyst_layer()
    return [d for d in principal.datasets or [] if d != layer]


# --- The routes' bodies and answers ---------------------------------------------------------


class ProposeLinkTypeRequest(BaseModel):
    name: str
    label: str | None = None
    from_types: list[str]
    to_types: list[str]
    directed: bool = True
    colour: str | None = None
    thickness: int | None = None
    reason: str


class LinkTypeOption(BaseModel):
    """A type the change form offers in a case. `proposal_id` is set for one proposed and not yet
    decided, which the form marks as proposed. The label a link is stored under is never sent."""

    definition: EdgeTypeDef
    proposal_id: str | None = None


class CaseLinkTypesResponse(BaseModel):
    types: list[LinkTypeOption]


class LinkTypeDecisionRequest(BaseModel):
    reason: str


class AcceptLinkTypeRequest(BaseModel):
    """*Add it to the draft model*: what stands behind its links, no default (ADR-090 decision 6,
    standing for the accepting data engineer), and why. ET-P (0.7.7): an entity type takes no basis
    and may take the class the data engineer chose instead (`pole_class`); a link type's basis is
    still required, refused in words by the service when it is missing."""

    basis: Literal["direct", "probabilistic"] | None = None
    reason: str
    pole_class: str | None = None


class ProposalSubmission(BaseModel):
    """0.7.6 item 8.18r: the submission a proposal came in as (submitted data's *Added*,
    *Verified*, *Merged*): who added it and who verified it, as the submission store gives it to
    the reader (rule 3, in its query)."""

    state: str
    added_by: str
    added_at: datetime
    verified_by: str | None = None
    verified_at: datetime | None = None


class ProposalImpact(BaseModel):
    """0.7.6 item 8.18r: what making a proposal live would touch, as the reader may know it. `items`
    are the proposal's own links the reader can see (rule 7: never an unfiltered count); `pipelines`
    the deployed pipelines of the dataset the reader may see whose rows write the type. To a reader
    the proposal's words are withheld from, `withheld` and nothing else."""

    proposal_id: str
    items: int | None = None
    pipelines: list[str] = Field(default_factory=list)
    words: str = ""
    withheld: bool = False


class ModelProposalView(BaseModel):
    """A proposal as the Studio's Model tab shows it to a data engineer of its dataset (ADR-143
    decision 9): what it means and who proposed it, never the case it was proposed in (rule 3: the
    data engineer may be a member of none) nor the label its links are stored under (rule 7)."""

    id: str
    name: str
    label: str | None = None
    from_types: list[str]
    to_types: list[str]
    directed: bool
    proposed_by: str
    proposed_at: datetime | None = None
    reason: str
    status: ProposalStatus | None = None
    decided_by: str | None = None
    decided_at: datetime | None = None
    decision_reason: str | None = None
    basis: Literal["direct", "probabilistic"] | None = None
    #: Where its type stands in the dataset's model: `live`, in the `draft`, or neither (`None`:
    #: never added, or an accepted one lost from the draft, which may be added again).
    in_model: Literal["live", "draft"] | None = None
    #: ET-P (0.7.7): a relationship type's proposal (`link`) or an entity type's (`entity`), with
    #: the class it sits under, which the data engineer may change before *Accept* (*Sits under*).
    kind: Literal["link", "entity"] = "link"
    pole_class: str | None = None

    #: True when the reader is not cleared for the case's marking: the proposal's words (name,
    #: label, meaning, proposer, reasons) are left out and it cannot be decided by them.
    withheld: bool = False
    #: 0.7.6 item 8.18r, the fuller *From*: the submission it came in as, who added and who verified
    #: it; `None` when there is none the reader may view, and always when `withheld`.
    submission: ProposalSubmission | None = None

    def without_words(self) -> ModelProposalView:
        """That a proposal exists and is above the reader's clearance, and nothing else: no word
        written in its case, nor its ends, its date or where it stands (the independent review's
        item 8)."""
        return ModelProposalView(
            id=self.id, name="", from_types=[], to_types=[], directed=False, proposed_by="",
            reason="", withheld=True,
        )  # fmt: skip

    @classmethod
    def of(
        cls, proposal: LinkTypeProposal, in_model: Literal["live", "draft"] | None = None
    ) -> ModelProposalView:
        fields = proposal.model_dump(
            include=set(cls.model_fields) - {"in_model", "withheld", "submission"}
        )
        return cls.model_validate({**fields, "in_model": in_model})


class ModelProposalList(BaseModel):
    proposals: list[ModelProposalView]


def public_ontology(ontology: OntologySchema) -> OntologySchema:
    """The ontology as `/v1/ontology` answers it: no proposal's own labels, and no aliases."""
    return ontology.model_copy(
        update={
            "edge_types": [t for t in ontology.edge_types if not t.hidden],
            "storage_aliases": {},
        }
    )
