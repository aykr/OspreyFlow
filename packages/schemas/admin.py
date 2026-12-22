"""The Admin area's shapes (`06_DECISIONS.md` ADR-110 Amendment 1, ADR-112): people and their roles,
and dashboard identities. Generated into TypeScript for the Glass's Admin area."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .ingest import RunMetering
from .rights import Right

#: dfl 025: where a person's value comes from (`PersonAccount.clearance_source` and the others).
PersonValueSource = Literal["entra", "administrator", "default", "none"]


class PersonAccount(BaseModel):
    id: str
    username: str
    name: str
    enabled: bool
    roles: list[str]
    clearance: str | None = None
    #: D-192: the person's clearance is a retired marking of the list, and its label there. Filled
    #: by the route that lists people, from the markings list, never stored.
    clearance_retired: bool = False
    clearance_label: str | None = None
    org_unit: str | None = None
    #: R92 (D-130 answer 4; ADR-145 Amendment 26): every unit the person is in, `org_unit` first;
    #: empty where the directory holds one alone.
    org_units: list[str] = Field(default_factory=list)
    email: str | None = None
    receivable_handling_codes: list[str] = Field(default_factory=list)
    #: Invited or reset, and not yet signed in to choose their own password.
    must_set_password: bool = False
    #: An account OspreyFlow itself uses (the deploy's verify probes), not a person's: never
    #: removed or joined to an organisation account (ADR-112 Amendment 3).
    system_account: bool = False
    #: Joined to an account at the organisation's identity provider: signing in through the
    #: organisation lands here (ADR-112 Amendment 3 (b)).
    organisation_linked: bool = False
    #: Has signed in at least once (ADR-148 Amendment 8): on Entra ID, a person added by object id
    #: has not, and counts for nothing a sign-in proves (the lock-out's last manager among them).
    #: Always true on Keycloak, whose accounts are the directory's own.
    signed_in: bool = True
    #: On Entra ID, a guest (B2B) account, homed in another organisation's tenant, as their last
    #: sign-in's token said (ADR-148 Amendment 17). Never on Keycloak.
    guest: bool = False
    #: On Entra ID, when this person's clearance, unit and handling codes were last read from their
    #: token (ADR-148 Amendment 8); older than a day, they are not trusted to receive anything. None
    #: on Keycloak, whose directory attributes are current.
    access_read_at: datetime | None = None
    #: ADR-148 Amendment 24: the values this person holds none of their own for (no clearance or
    #: unit in the directory, their last token, or set by an administrator where the mapping says
    #: so). Counted by no lock-out check: such a person signs in only on the deployment's default.
    access_unset: list[Literal["clearance", "org_unit"]] = Field(default_factory=list)
    #: Of those, the ones the deployment's default gives them now, its value shown in `clearance`
    #: or `org_unit` ("Default (OFFICIAL)" in Admin › People). Filled by the route that lists
    #: people, never stored.
    access_from_default: list[Literal["clearance", "org_unit"]] = Field(default_factory=list)
    #: dfl 025: where each value this person holds now comes from: their Entra ID token
    #: ("entra"), set here by an administrator ("administrator"; on Keycloak every value is set on
    #: the person), the deployment's default ("default"), or nowhere ("none": they cannot sign
    #: in). Null where the directory sends no value to place (a system account).
    clearance_source: PersonValueSource | None = None
    org_unit_source: PersonValueSource | None = None
    handling_codes_source: PersonValueSource | None = None
    #: 8.17 (D-165): when this person last signed in, by the product's own record of sign-ins
    #: (SE8c: the page service's callback, or the Conduit's first sight of a session). Null where
    #: there is none ("Not yet"). Filled by the route that lists people for a holder of
    #: `manage_people`, never stored on the person.
    last_signed_in: datetime | None = None


#: A sign-in name the identity provider takes (measured: spaces and most punctuation are refused).
USERNAME_PATTERN = r"^[a-z0-9][a-z0-9._-]{1,62}$"
#: Enough to catch a slip; whether the address works is the mail server's to say.
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class AccessInput(BaseModel):
    """What a person may see (ADR-114 Amendment 5): clearance, unit and the handling codes they may
    receive — none above the administrator's own."""

    clearance: str = Field(min_length=1, max_length=40)
    #: The person's first unit.
    org_unit: str = Field(min_length=1, max_length=60)
    #: R92 (D-130 answer 4): every unit, the first being `org_unit` (which leads whatever order is
    #: sent); left out, the one unit alone. Each must be on the organisation's list.
    org_units: list[str] | None = None
    receivable_handling_codes: list[str] = Field(default_factory=list)

    @field_validator("receivable_handling_codes")
    @classmethod
    def _few_codes(cls, codes: list[str]) -> list[str]:
        # A bound, kept out of the field so the generated type stays a plain array.
        if len(codes) > 16:
            raise ValueError("at most 16 handling codes")
        return codes

    @field_validator("org_units")
    @classmethod
    def _few_units(cls, units: list[str] | None) -> list[str] | None:
        if units is not None and (len(units) > 20 or not all(u.strip() for u in units)):
            raise ValueError("at most 20 units, none empty")
        return units

    def units(self) -> list[str]:
        """Every unit given (R92: ADR-145 Amendment 26), `org_unit` first, none twice."""
        return list(dict.fromkeys([self.org_unit, *(self.org_units or [])]))


class PersonAccessInput(BaseModel):
    """Access for a person already here (`PUT /v1/admin/people/{id}/access`). On Keycloak, clearance
    and unit, and the codes (none when not given), as `AccessInput`. On Entra ID with the
    administrator fallback (ADR-148 Amendment 15), only the values this deployment sets: one not
    given is left as it is, and a value Entra sends is never given here."""

    clearance: str | None = Field(default=None, min_length=1, max_length=40)
    org_unit: str | None = Field(default=None, min_length=1, max_length=60)
    #: R92: every unit, the first being `org_unit`, as `AccessInput.org_units`.
    org_units: list[str] | None = None
    receivable_handling_codes: list[str] | None = None
    #: 0.7.6 item 5.2 (D-130 answer 9): a change of an existing person's units is a move, refused
    #: (409 `move_needs_confirming`, with its preview) until sent again with this set.
    move_confirmed: bool = False
    #: The owner's ruling D-192 (ADR-157 decision 6): the administrator chose "<marking> (retired):
    #: keep as it is". Accepted only with `clearance` the person's own, retired clearance, which is
    #: then kept unchanged (never newly given); audited as the choice made. Refused otherwise.
    keep_retired_clearance: bool = False

    def units(self) -> list[str]:
        """Every unit given, `org_unit` first, none twice; none when no unit is given."""
        if self.org_unit is None:
            return list(dict.fromkeys(self.org_units or []))
        return list(dict.fromkeys([self.org_unit, *(self.org_units or [])]))

    @field_validator("receivable_handling_codes")
    @classmethod
    def _few_codes(cls, codes: list[str] | None) -> list[str] | None:
        if codes is not None and len(codes) > 16:
            raise ValueError("at most 16 handling codes")
        return codes


class PersonMovePreview(BaseModel):
    """`GET /v1/admin/people/{id}/move` (5.2, D-130 answer 9): what moving a person touches, before
    it is done: the units they leave and join, and how many cases of the units they leave they hold
    a grant on, which end (as R208). Counts, never which cases."""

    units_before: list[str]
    units_after: list[str]
    units_left: list[str]
    units_joined: list[str]
    grants_ending: int


class DatasetMoveInput(BaseModel):
    """`POST /v1/admin/datasets/{id}/move` (5.2, D-130 answers 8 and 9): the unit to move to, and
    the confirmation, sent after the preview (`GET …/move?to=`)."""

    model_config = ConfigDict(extra="forbid")

    unit: str = Field(min_length=1, max_length=60)
    confirmed: bool = False


class DatasetMoveUnits(BaseModel):
    """`GET /v1/admin/datasets/{id}/move/units` (5.2): the units a dataset may move to, by name, in
    the list's order: every unit on the organisation's list but its own (R89: chosen, never
    typed)."""

    units: list[str]


class DatasetMovePreview(BaseModel):
    """What moving a dataset touches, before it is done (D-130 answer 9): its unit before and after,
    how many cases move with it, how many people of the old unit (not of the new) lose them, and
    how many Postgres records are rewritten, by table. The graph store's records and the analytics
    store's events are rewritten too, and counted when the move is made. Counts, never which."""

    unit_before: str
    unit_after: str
    cases: int
    people_losing: int
    records: dict[str, int]


class DatasetMoved(BaseModel):
    """What a dataset's move changed: the preview's counts as written, and the graph store's and the
    analytics store's (nodes, links, events), and how many graph records another dataset also holds,
    left in their unit."""

    unit_before: str
    unit_after: str
    cases: int
    records: dict[str, int]
    graph_nodes: int
    graph_edges: int
    graph_shared: int
    events: int


class InviteInput(AccessInput):
    """A new person (ADR-114 Amendment 5): signed in by an emailed link when the deployment has a
    mail server, else by a one-time code shown once to the administrator."""

    username: str = Field(pattern=USERNAME_PATTERN)
    first_name: str = Field(default="", max_length=60)
    last_name: str = Field(default="", max_length=60)
    email: str | None = Field(default=None, pattern=EMAIL_PATTERN, max_length=254)
    roles: list[str] = Field(default_factory=list, max_length=64)


class OrganisationArrival(BaseModel):
    """Someone the organisation's sign-in refused because an OspreyFlow account already holds their
    email address (ADR-114 Amendment 33, "Step 28 (e)"), not yet joined to any account — read from
    the identity provider's record of the refusal (ADR-112 Amendment 3 (b))."""

    #: The organisation's own id for the person (its tokens' `sub`): what a join is made with.
    subject: str
    #: Their name at the organisation (its tokens' `preferred_username`); empty when it gave none.
    provider_username: str
    last_refused: datetime
    #: How many times they were refused while the identity provider keeps its record (seven days).
    attempts: int


class OrganisationLinkInput(BaseModel):
    """`POST /v1/admin/people/{user_id}/organisation-link`: the refused arrival to join to this
    account, by the organisation's id for them (an `OrganisationArrival`'s `subject`)."""

    subject: str = Field(min_length=1, max_length=255)


class SignInDelivery(BaseModel):
    """How the person signs in next: by the identity provider's own emailed link, or by the one-time
    code in this answer — shown once, never stored by OspreyFlow, changed at first sign-in."""

    person: PersonAccount
    delivery: Literal["email", "one_time_code"]
    one_time_code: str | None = None


class DashboardIdentity(BaseModel):
    client_id: str
    #: The identity's account id — what Admin › Dashboards chooses cases for (ADR-052 Amendment
    #: 14).
    account_id: str
    #: Its name, a slug: on Keycloak what follows `osprey-dashboard-` in its client id; on Entra ID
    #: the name it was registered by, one a tenant (ADR-148 Amendment 10).
    name: str | None = None
    clearance: str | None = None
    org_unit: str | None = None
    #: The handling codes the identity may receive — a viewer of its embedded board must hold
    #: every one (ADR-111 Amendment 3).
    receivable_handling_codes: list[str] = Field(default_factory=list)
    #: From the reporting mart (ADR-111 Amendment 2): when `report-sync` last truly pulled for this
    #: dashboard, its standing failure in words and when, and how many cases it pulls. Absent —
    #: never pulled — when reporting is off or the dashboard has no case yet.
    last_pulled: datetime | None = None
    last_failure: str | None = None
    failed_at: datetime | None = None
    cases_pulled: int = 0
    #: The identity's removal is under way: it was stamped in the Admin and the identity provider
    #: has not yet finished deleting it, so the four figures above are left out (they would be
    #: worked out from rows the stamp hides). Removing it again finishes it.
    removal_pending: bool = False
    #: The live cases chosen for it to read (ADR-052 Amendment 14), by name only, newest first, for
    #: an administrator of its own unit; None for another unit's dashboard, which says neither which
    #: cases it reads nor how many (FE10; rules 3 and 7). Never a case id.
    cases_read: list[str] | None = None


class RegisteredDashboard(BaseModel):
    dashboard: DashboardIdentity
    #: Shown once, at registration; OspreyFlow keeps no copy. None on Entra ID (ADR-148 Amendment
    #: 10), where the identity's own app registration holds its secret.
    secret: str | None = None


class RolesInput(BaseModel):
    """A person's roles, set whole: the four roles, `right:<name>` grants, the old role names."""

    roles: list[str] = Field(max_length=64)


class SignInKind(BaseModel):
    """`GET /v1/admin/sign-in`: how this deployment's people sign in (ADR-148 Amendment 8), so
    Admin › People offers what it can do: invite on Keycloak; add by object id on Entra
    ID, where Entra holds the accounts."""

    kind: Literal["keycloak", "entra"]
    #: ADR-148 Amendment 15: on Entra ID, the values Admin › People sets here (the poc shape's
    #: fallback); none means Entra sends every one, and Access is not offered.
    administrator_sets: list[Literal["clearance", "org_unit", "handling_codes"]] = Field(
        default_factory=list
    )


class GuestSignIn(BaseModel):
    """`GET|PUT /v1/admin/sign-in/guests` (ADR-148 Amendment 17): whether this deployment admits
    guest (B2B) accounts on Entra ID, off until an administrator of people turns it on; who last
    changed it, and when (none, never)."""

    admitted: bool
    changed_by: str | None = None
    changed_at: datetime | None = None


class GuestSignInInput(BaseModel):
    """`PUT /v1/admin/sign-in/guests`: admit guests, or no longer."""

    model_config = ConfigDict(extra="forbid")

    admitted: bool


#: Where a value comes from (ADR-148 Amendment 24; dfl 024): a claim or a group table of the Entra
#: token, set in OspreyFlow by an administrator, or (Keycloak) the directory's own attribute.
AccessSourceKind = Literal["entra_claim", "entra_group", "administrator", "keycloak_attribute"]
AccessField = Literal["clearance", "org_unit", "handling_codes"]


class AccessGroupValue(BaseModel):
    """One row of a group table: the Entra group's id and what it grants (one value for clearance
    and unit, the codes for handling codes)."""

    group: str
    values: list[str]


class AccessFieldSource(BaseModel):
    """`GET /v1/admin/access-sources`: where one value comes from."""

    source: AccessSourceKind
    claim: str | None = None
    #: Read-only in 0.7.5: the install's table (the prototype's "Values from Entra ID groups stay
    #: as set at install").
    group_table: list[AccessGroupValue] | None = None


class AccessUnit(BaseModel):
    """A unit a default may be (dfl 025): the declared list is keyed by name, so `id` is the name,
    and the default unit is stored and sent as the name."""

    id: str
    name: str


class AccessSources(BaseModel):
    """`GET|PUT /v1/admin/access-sources` (ADR-148 Amendment 24; dfl 023 and 024): where each
    person's clearance, unit and handling codes come from, and what someone with none gets. Behind
    `manage_people`."""

    version: int
    provider: Literal["entra", "keycloak"]
    #: False on Keycloak, whose values are each person's directory attributes: the page shows the
    #: sources read-only, with `locked_reason`. The defaults can be set on either.
    editable: bool
    locked_reason: str | None = None
    fields: dict[AccessField, AccessFieldSource]
    default_clearance: str | None = None
    default_unit: str | None = None
    #: The levels a default may be: the handling scheme's, up to the deployment's highest marking.
    levels: list[str]
    #: The units a default may be: the declared list.
    units: list[AccessUnit]
    changed_by: str | None = None
    changed_at: datetime | None = None


class AccessFieldChoice(BaseModel):
    """A field's new source in a change: a claim (named, or the install's), the install's group
    table, or set by the administrator."""

    model_config = ConfigDict(extra="forbid")

    source: Literal["entra_claim", "entra_group", "administrator"]
    claim: str | None = Field(default=None, min_length=1, max_length=200)


class AccessSourcesInput(BaseModel):
    """`PUT /v1/admin/access-sources` and its preview: the fields named change source, the others
    keep theirs; a default key left out keeps its value, one given as null refuses sign-in."""

    model_config = ConfigDict(extra="forbid")

    expected_version: int
    fields: dict[AccessField, AccessFieldChoice] = Field(default_factory=dict)
    #: dfl 025: the fields switched to `administrator` here whose people's last Entra value is
    #: copied into the value set here (overwriting what was set there before). A field named here
    #: that is not being switched to `administrator` is refused (`copy_not_switching`).
    copy_from_entra: list[AccessField] = Field(default_factory=list)
    default_clearance: str | None = Field(default=None, min_length=1, max_length=60)
    default_unit: str | None = Field(default=None, min_length=1, max_length=60)


class AccessSourcesPreview(BaseModel):
    """`POST /v1/admin/access-sources/preview`: what the change would do, written nowhere."""

    #: People who have signed in here, enabled, who after the change hold no value of their own.
    people_needing: dict[AccessField, int]
    #: Of those, the ones the proposed default gives a value (never handling codes).
    covered_by_default: dict[AccessField, int]
    #: People whose current Entra value would be copied into the value set here.
    copied: dict[AccessField, int]
    administrators_who_could_still_sign_in: int
    #: The change's refusal in words, and its error, or none.
    refused: str | None = None
    refused_error: str | None = None


class AddPersonInput(BaseModel):
    """A person added to Admin › People by their Entra object id, ahead of their first
    sign-in (ADR-148 Amendment 8). Only on Entra ID sign-in; Graph gives the object id."""

    object_id: str = Field(
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
        description="The person's Entra object id, in lower case",
    )


class DashboardInput(BaseModel):
    """A dashboard identity to register: a name, and the clearance and unit it reads with — no
    higher than the registering administrator's own clearance."""

    name: str = Field(min_length=1, max_length=60)
    clearance: str = Field(min_length=1)
    org_unit: str = Field(min_length=1)
    #: ADR-148 Amendment 10: on Entra ID, the identity's own app registration's application id
    #: (required there; refused on Keycloak, where OspreyFlow creates the client).
    application_id: str | None = Field(
        default=None,
        pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
        description="On Entra ID: the dashboard's app registration's application id, lower case",
    )


class ComponentHealth(BaseModel):
    """One part of the running deployment, asked just now: whether it answered, and how fast."""

    name: str
    ok: bool
    millis: int = Field(ge=0)
    detail: str | None = None
    #: What to do about it, in words, shown in place of "not answering" (ADR-114 Amendment 36):
    #: a part that answered and is wrong is not a part that did not answer.
    notice: str | None = None


class ModelRoleStatus(BaseModel):
    """One model role and where it runs (ADR-114 decision 11, Amendment 6)."""

    role: Literal["extraction", "ask", "vision", "transcription", "embedding"]
    #: The model the role uses for material that may be sent; the local one otherwise.
    model: str
    #: "this deployment", or the client's provider by name.
    runs_at: str
    local_model: str | None = None


class EngineStatus(BaseModel):
    """One model engine as the Admin area's System screen shows it (ADR-135 decision 5): its models,
    the roles it is the default for, and whether its key is present — never the key."""

    #: `local`, or the provider's name.
    name: str
    label: str
    #: Each role it has a model for, with the model.
    models: dict[str, str]
    #: The roles `osprey.yaml` names it the default for (a default with no key runs locally).
    default_for: list[str]
    #: Always true for `local`; for a provider, whether `deployment.env` holds its key.
    key_present: bool
    #: ADR-136 decision 1: the deployment's organisation holds a data-processing agreement with the
    #: provider covering this key. Always false for `local`, which sends nothing anywhere.
    privacy_contract: bool = False
    #: The agreement's reference, in words — never a secret.
    contract_reference: str | None = None


#: ADR-136 decision 2: where a dataset's material may go. `none` (the default): never to a hosted
#: engine; `contracted`: only to a provider marked `privacy_contract: true`; `any`: to any enabled
#: provider. The handling code must still be sendable.
DatasetEgress = Literal["none", "contracted", "any"]

#: ADR-145 Amendment 4 decision 6: the kinds Admin › Datasets shows (*Source*, *Composite*,
#: *Drawn*).
AdminDatasetKind = Literal["source", "composite", "drawn"]

#: ADR-145 decision 8: *Author promotes*, or *Second person reviews*.
PromotionPolicy = Literal["author_promotes", "second_person_reviews"]


class AdminDataset(BaseModel):
    """One dataset as the Admin area's Datasets screen shows it (ADR-136 decision 2): its name, the
    unit that holds it, and its egress."""

    id: str
    name: str
    owning_unit: str
    egress: DatasetEgress
    #: The highest marking the dataset may hold (ADR-145 decision 8, Amendment 3; ADR-143 Amendment
    #: 2 decision 3). Set when the dataset is made: a drawn dataset's maker chooses it within their
    #: own clearance; every other dataset has the deployment's highest marking, which the Conduit
    #: fills in (L3.1b step 5); `None` until then, read as that. Read by the Glass's Admin ›
    #: Datasets column *Highest marking it may hold* (L2.4 part 2); enforced on what is written
    #: into the dataset and its cases' layers by L3.3.
    highest_marking: str | None = None
    #: ADR-145 Amendment 4 decision 6: what kind of dataset this is. An analyst layer is never a
    #: row of its own; it is counted under the case it belongs to (`AdminLinkedCase`).
    kind: AdminDatasetKind = "source"
    #: ADR-145 decision 8: how a drawn item is promoted into the dataset. Enforced by the
    #: promotion itself (L3.4); set here, audited.
    promotion_policy: PromotionPolicy = "author_promotes"


class DatasetPromotionPolicyInput(BaseModel):
    """`PUT /v1/admin/datasets/{dataset_id}/promotion-policy`: an administrator's change,
    audited."""

    model_config = ConfigDict(extra="forbid")

    promotion_policy: PromotionPolicy


class DatasetAuthor(BaseModel):
    """One of a dataset's Authors, as Admin › Datasets shows them: the account and its name."""

    id: str
    #: The directory's name for the account; `None` when the directory has none to give.
    name: str | None = None
    #: Holds `review_promotions` (ADR-112 Amendment 4), so may approve another's promotion when
    #: the policy is *Second person reviews*.
    approves: bool = False


class AdminDatasetAuthors(BaseModel):
    """A dataset's Authors (ADR-145 Amendment 4 decision 3): its home case's Authors. Names and
    accounts only, never the home case's contents."""

    dataset_id: str
    #: `False` until the dataset's first *Make live* made its home case, which names the first
    #: Authors; *Change owner…* changes them after that.
    has_home_case: bool
    people: list[DatasetAuthor] = Field(default_factory=list)
    #: A team (ADR-112 Amendment 5), when teams are built; `None` until then.
    team: str | None = None


class AdminLinkedCase(BaseModel):
    """One case linked to a dataset, as an administrator sees it (ADR-143 Amendment 2 decision 2):
    its name, its state and its layer as counts. Never the layer's contents: no item, label or
    property (rule 7). An open and a removed case carry exactly the same fields."""

    model_config = ConfigDict(extra="forbid")

    investigation_id: str
    name: str
    state: Literal["open", "removed"]
    #: The dataset's own home case (ADR-145 Amendment 4 decision 2).
    home_case: bool = False
    #: The composite the case reads this dataset through; `None` when it chose this dataset.
    through: str | None = None
    #: The layer's live items and links, counted by the graph store.
    items: int = Field(ge=0)
    links: int = Field(ge=0)
    #: The bytes the layer holds: its items' and links' stored properties and their pictures,
    #: counted by the stores (the owner's ruling of 8 November 2026, Q1 (a)).
    size_bytes: int = Field(ge=0)


class AdminDatasetCases(BaseModel):
    dataset_id: str
    cases: list[AdminLinkedCase]


#: ADR-143 Amendment 2 decision 1: what may happen to a removed case's layer.
LayerAction = Literal["merge", "delete"]


class LayerDryRun(BaseModel):
    """A removed case's *Merge into the dataset* or *Delete*, run dry: what it would touch, in
    counts, and nothing written. The action itself is the promotion's (L3.4)."""

    model_config = ConfigDict(extra="forbid")

    investigation_id: str
    action: LayerAction
    items: int = Field(ge=0)
    links: int = Field(ge=0)
    size_bytes: int = Field(ge=0)
    #: What the action would do, in words.
    would: str
    #: A delete's alone (the security batch's S8, AD3j): what Admin's *Delete* must name, made for
    #: this dataset, case, layer, its counts and the person who ran the dry run. Absent for a merge.
    confirm: str | None = None


class LayerDeleteInput(BaseModel):
    """`POST /v1/admin/datasets/{dataset_id}/cases/{investigation_id}/delete`: the delete dry run's
    `confirm` (the security batch's S8, AD3j). Anything else is refused as no dry run."""

    model_config = ConfigDict(extra="forbid")

    confirm: str = ""


class DatasetEgressInput(BaseModel):
    """`PUT /v1/admin/datasets/{dataset_id}/egress`: an administrator's change, audited."""

    egress: DatasetEgress


class UpdateNotice(BaseModel):
    """The last `ospreyflow update --check` (ADR-114 Amendment 8 point 2), as it wrote it."""

    current: str
    checked_at: str
    latest: str | None
    update_available: bool
    #: The release's changelog section.
    notes: str | None
    url: str | None
    #: Why the check could not answer, in words; then nothing is offered.
    problem: str | None


class ConvertedViews(BaseModel):
    """ADR-144 decision 6 on *Admin › System*: how many cases made from another became views, in how
    many cases; the migration's dry-run report names any it did not place. Counted in the
    administrator's own unit only (rule 7)."""

    views: int = 0
    cases: int = 0
    #: Said in words when the count could not be read, so the screen never draws nothing for it.
    problem: str | None = None


class SystemStatus(BaseModel):
    """The Admin area's *System* screen (ADR-110 Amendment 1): each component, asked as the screen
    opens — what the harness's preflight showed before launch, for a running deployment."""

    version: str | None = None
    components: list[ComponentHealth]
    #: ADR-114 decision 11: each role's model and where it runs; never a key.
    models: list[ModelRoleStatus] = Field(default_factory=list)
    #: ADR-135: each engine, its defaults, and whether its key is present; never a key.
    engines: list[EngineStatus] = Field(default_factory=list)
    #: Said whenever a role runs at the client's provider: what case content leaves, and to whom.
    model_notice: str | None = None
    #: ADR-114 Amendment 8: the last update check; none when there has been none.
    update: UpdateNotice | None = None
    #: ADR-144 decision 6: what the migration made of cases made from another, in the
    #: administrator's own unit; none when the case views' store is not reachable.
    converted_views: ConvertedViews | None = None
    #: ADR-148 decision 10: the highest marking this deployment may hold; a load or an import marked
    #: above it is refused. None only from a Conduit that predates the setting.
    highest_marking: str | None = None
    #: The owner's word of 18 December 2026 (D-159): the party who implements and supports this
    #: installation, as the install recorded it (`governance.implementation_party`); a name only.
    #: None when none was recorded, which the page says as "Not recorded".
    implementation_party: str | None = None
    #: D-217 (hand-off 060): the markings mode the install chose, `off` (one marking, labelled
    #: `marking_label`); None when the install named none (a deployment from before, a test, CI).
    markings_mode: Literal["off"] | None = None
    marking_label: str | None = None


class DemoPackStatus(BaseModel):
    """A demo pack as the Admin area shows it (ADR-114 Amendment 5, "Show and explain"): what it
    shows, its licence and credit, whether it is loaded — only in a case the administrator can open
    — and the command that adds it on the host. The Conduit never runs it."""

    id: str
    title: str
    shows: str
    delivery: Literal["seed", "download"]
    licence: str
    attribution: str | None = None
    case_name: str
    loaded_case_id: str | None = None
    command: str
    source_page: str | None = None
    size_bytes: int | None = None
    #: Real people's data, not generated (ADR-114 Amendment 23 point 4): said wherever it is listed.
    real_data: bool = False


class ScheduleRunView(BaseModel):
    """One row of the run ledger as the Admin area shows it (ADR-110 decisions 6 and 8). Where the
    reader may not view the source, `withheld` is set and the counts and the failure's words are
    left out: a count of what a load wrote is a read (rule 3)."""

    run_id: str
    trigger: Literal[
        "manual", "schedule", "watch", "release", "source_refresh", "external", "dataset_load"
    ]
    slot: datetime | None = None
    started_at: datetime
    finished_at: datetime | None = None
    #: `waiting` (ADR-140 Amendment 31): stopped before it committed, past its dataset's change
    #: limit; `failure` says so in words, and `size_allowed_by` who started it again, if anyone has.
    outcome: Literal[
        "running", "succeeded", "failed", "refused", "blocked", "skipped", "missed", "waiting"
    ]
    run_as: str
    withheld: bool = False
    rows_read: int | None = None
    nodes_created: int | None = None
    nodes_referenced: int | None = None
    edges_created: int | None = None
    rows_rejected: int | None = None
    rows_held: int | None = None
    load_id: str | None = None
    failure: str | None = None
    #: 0.7.6 item 8.14 (INT-010): the run was undone, by whom and when (a person's id, as `run_as`
    #: is, never a count); `None` while it stands. Its outcome stays what the run itself did.
    undone_by: str | None = None
    undone_at: datetime | None = None
    #: 077 (D-284): why it was undone, in the undoer's words, said with who and when; `None` while
    #: it stands, and for a run undone before the reason was kept.
    undo_reason: str | None = None
    #: ADR-110 Amendment 4: the name of the file a watched run took; withheld like the counts.
    file: str | None = None
    #: ADR-110 Amendment 6 point 9: what the run cost; withheld like the counts.
    metering: RunMetering | None = None
    #: FC15 part 2: the links the run merged into and the rows a full snapshot withdrew; withheld
    #: like the counts, and `None` for a run recorded before them (not recorded, never 0).
    links_merged: int | None = None
    rows_withdrawn: int | None = None
    #: ADR-140 Amendment 31: the rows a full snapshot kept and marked "no longer in the source";
    #: withheld like the counts, `None` before it. And who started a waiting run again allowing its
    #: size, and when: a person's id, as `run_as` is, never a count.
    rows_marked_gone: int | None = None
    size_allowed_by: str | None = None
    size_allowed_at: datetime | None = None
    #: 0.7.6 item 8.12 (ADR-110 Amendment 22): Added (the items and links the run created), Changed
    #: (the existing items and links it merged into, and the rows a full snapshot marked "no longer
    #: in the source") and Removed (the rows a full snapshot withdrew); withheld like the counts,
    #: and
    #: `None` for a run recorded before them or not finished (not recorded, never 0).
    items_added: int | None = None
    items_changed: int | None = None
    items_removed: int | None = None
    #: The run's number among its pipeline's runs, from 1 ("Prison records, run 12"): a label, not a
    #: count of what it wrote, so never withheld; numbered per pipeline, never across the dataset.
    run_number: int | None = None


class AdminSchedule(BaseModel):
    """A scheduled recipe in the Admin area's *Schedules and runs* (ADR-110 decision 8)."""

    recipe_id: str
    label: str
    case_id: str | None = None
    #: `None` for a recipe run only by its folder watch.
    cron: str | None = None
    #: ADR-110 Amendment 4: the filename pattern its dataset's folder is watched for.
    watch: str | None = None
    timezone: str
    #: The schedule in words: "every weekday at 06:00 (Europe/London)", and the watch's.
    schedule: str
    owner: str | None = None
    next_run: datetime | None = None
    paused: bool = False
    paused_reason: str | None = None
    #: The ontology changed since it was published: due slots are blocked until it is again.
    flagged: bool = False
    last_run: ScheduleRunView | None = None


class DataFeed(BaseModel):
    """A pipeline feeding a case's datasets, as the Glass's *Data feeds* shows it (ADR-110
    decision 9): how fresh the case's data is. `schedule` is `None` for a recipe run only by
    hand."""

    recipe_id: str
    label: str
    schedule: str | None = None
    next_run: datetime | None = None
    paused: bool = False
    flagged: bool = False
    last_run: ScheduleRunView | None = None


class ChangeScheduleInput(BaseModel):
    """The Admin area's *Change schedule* (ADR-110 Amendment 3): a new time, the owner kept."""

    cron: str
    timezone: str | None = None


class PauseScheduleInput(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


# --- Roles, teams and Disable (ADR-145 decisions 6-7, Amendments 4 and 5; ADR-112 Amendments 4 and
# 5; ADR-146 Amendment 1) ------------------------------------------------------------------------


class BuiltInRole(BaseModel):
    """A built-in role or the *Super user* preset (ADR-145 decision 7): listed with its rights,
    copied into a custom role, never edited. A preset is given as the roles it names."""

    id: str
    label: str
    rights: list[Right]
    #: The roles the preset gives together (`SUPER_USER_PRESET`); empty for a role.
    gives: list[str] = Field(default_factory=list)


class TeamInput(BaseModel):
    """*Make this role a team* (ADR-112 Amendment 5 decision 3): a display name and a contact
    mailbox, a distribution list that is a contact, never a sign-in."""

    display_name: str = Field(min_length=1, max_length=80)
    mailbox: str = Field(pattern=EMAIL_PATTERN, max_length=254)


class TeamMember(BaseModel):
    id: str
    name: str | None = None


class Team(BaseModel):
    """A team: a custom role's holders (the owner's L2.5 Q4 (a)), its lead, and a cover until a
    date. `acting_lead` is the cover while the cover lasts, else the lead: the shape ADR-146
    Amendment 1's queue tools read (rules' L2.10, `services/api/teams.py::acting_lead`)."""

    role_id: str
    display_name: str
    mailbox: str
    lead: str | None = None
    cover: str | None = None
    #: The last day the cover acts (inclusive); after it, the lead acts again with no action.
    cover_until: date | None = None
    acting_lead: str | None = None
    members: list[TeamMember] = Field(default_factory=list)


class CustomRoleInput(BaseModel):
    """A custom role (ADR-112 Amendment 4): a name and a set of existing rights. Refused at the
    route: a name already used, no rights, a right the giver does not hold, a forbidden pair
    (ADR-145 decision 7), and a change that leaves no enabled person holding `manage_people`
    (ADR-145 Amendment 5)."""

    name: str = Field(min_length=1, max_length=60)
    rights: list[str] = Field(max_length=64)


class CustomRoleVersion(BaseModel):
    version: int
    name: str
    rights: list[Right]
    changed_by: str
    changed_at: datetime


class CustomRole(BaseModel):
    """A custom role's current version, held in the token as `role:<id>`."""

    id: str
    name: str
    version: int
    rights: list[Right]
    changed_by: str
    changed_at: datetime
    #: How many people hold it now.
    holders: int = 0
    team: Team | None = None


class RolesCatalogue(BaseModel):
    """`GET /v1/admin/roles`: the built-in roles, the preset and every custom role."""

    built_in: list[BuiltInRole]
    custom: list[CustomRole]


class TeamLeadInput(BaseModel):
    """Name a team's lead, or hand the role over (ADR-112 Amendment 5 decision 4): a member."""

    lead: str = Field(min_length=1, max_length=200)


class TeamCoverInput(BaseModel):
    """Name a cover until a date (inclusive), a member other than the lead; `cover: null` ends
    it."""

    cover: str | None = Field(default=None, min_length=1, max_length=200)
    until: date | None = None


OwnedKind = Literal[
    "case_author",
    "home_case_author",
    "team_lead",
    "hotlist",
    "monitor",
    "saved_pattern",
    "typology_rule",
    "pipeline_schedule",
    "list_schedule",
    # L2.5b: the kinds L3.8's ownership route reads (`person_ownership.py`, ADR-145 Amendment 8).
    "view",
    "board",
    "link_type_proposal",
    "drawn_watch",
]


class OwnedItem(BaseModel):
    """One thing a person answers for, as *Disable…* lists it (ADR-145 decision 6): each needs a
    *Transfer to…* before *Transfer and disable* is accepted."""

    kind: OwnedKind
    id: str
    #: What it is, in words ("Kestrel (case)"), only what the administrator may already see.
    label: str
    #: The case a view, a board, a proposed type or a watch is in (L3.8's items); none otherwise.
    investigation_id: str | None = None
    #: The marking its recipient must clear (ADR-145 Amendment 9): a view's or a board's case's
    #: highest, a proposal's or a watch's dataset's; *Transfer to…* offers only people who do.
    needs_clearance: str | None = None


class DisablePlan(BaseModel):
    """`GET /v1/admin/people/{user_id}/disable-plan`: everything the person owns today, and the
    kinds not yet listed because their owner route is not built (L2.5b, L3.8's ownership route)."""

    person: str
    items: list[OwnedItem]
    not_yet_listed: list[str] = Field(default_factory=list)


class OwnedTransfer(BaseModel):
    kind: OwnedKind
    id: str
    to: str = Field(min_length=1, max_length=200)


class DisableInput(BaseModel):
    """*Transfer and disable*: a recipient for every item of the plan; refused, in words, while any
    item has none (409 `untransferred`), nothing changed."""

    transfers: list[OwnedTransfer] = Field(default_factory=list, max_length=2000)


class PersonCaseLevel(BaseModel):
    """One of a person's case levels, as their row says it (R3): "Author of Kestrel"; `through`
    names the team that gives it, when a team does."""

    investigation_id: str
    name: str
    level: Literal["viewer", "editor", "author"]
    through: str | None = None


class AdminPersonRow(BaseModel):
    """`GET /v1/admin/people/rows` (R3): each person's case levels and the cases with no Author
    (R1), only of cases in the administrator's own unit (ADR-052)."""

    id: str
    levels: list[PersonCaseLevel] = Field(default_factory=list)


class CaseWithoutAuthor(BaseModel):
    investigation_id: str
    name: str


class AdminPeopleRows(BaseModel):
    rows: list[AdminPersonRow]
    without_author: list[CaseWithoutAuthor]


#: ADR-145 decision 10 (O2): which record an Audit entry is held in. `case_and_admin` is the audit
#: stream every route writes (`audit_log`: the case audit, the people, roles and dataset audits, and
#: loads); `rules` the case's rule audit (ADR-109 ruling 1, read as its own read withholds it);
#: `models` the engines' history (ADR-112 Amendment 7 decision 7).
AuditRecord = Literal["case_and_admin", "rules", "models"]
#: Decision 10's kinds, with the rule audit's and the engines' history as kinds of their own, and
#: every other action (reads, refusals) as `reads_and_other`. `ask_safeguards` is the Ask watch's
#: (0.7.6 item 4.4): read by every reader of Audit, its words shown to a holder of `watch_ask`.
AuditKind = Literal[
    "assertions", "loads_and_promotions", "types", "people_and_roles", "access_sources", "datasets",
    "rules", "models", "ask_safeguards", "reads_and_other",
]  # fmt: skip


class AuditSectionEntry(BaseModel):
    """One entry of Admin › Audit, read under the reader's own principal (rule 3). `detail` holds
    the entry's words only where the reader's own read of that record would show them; otherwise it
    is null and `words_withheld` says so, and the entry's count is withheld with them."""

    recorded_at: datetime
    #: Who acted, by name, or fixed words where the identity provider gives none: never an
    #: account's id (rule 7, ADR-106 Amendment 1).
    who: str
    action: str
    kind: AuditKind
    held_in: AuditRecord
    investigation_id: str | None = None
    case_name: str | None = None
    detail: dict[str, Any] | None = None
    words_withheld: bool = False
    result_cardinality: int | None = None


class AuditSectionPage(BaseModel):
    """`GET /v1/admin/audit`: a page, newest first, with the total of what this reader may see under
    these filters. An entry withheld from them is neither on the page nor in the total."""

    entries: list[AuditSectionEntry] = Field(default_factory=list)
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
    #: What this record leaves out and why, said rather than left silent (rule 2).
    note: str | None = None
    #: The person picker's choices: the names of everyone who wrote an entry of this record the
    #: reader may read, whatever the other filters; a filter by person sends one of these back.
    people: list[str] = Field(default_factory=list)


class PromotionAlertSetting(BaseModel):
    """Admin › Operations' *Alert the reviewers and administrators after N days* (ADR-145
    decision 9; default 3)."""

    model_config = ConfigDict(extra="forbid")

    alert_after_days: int = Field(default=3, ge=1, le=90)


class AgeingRule(BaseModel):
    """One thing that ages in Operations (O3), and what happens when it does, in words."""

    what: str
    after_days: int
    then: str


class WaitingPromotion(BaseModel):
    """A promotion waiting for review (ADR-143 decision 10), as Operations lists it: named by its
    load and dataset, never by what it adds (rule 7)."""

    promotion_id: str
    load_id: str
    dataset_id: str
    dataset_name: str
    #: The proposer by name, or fixed words where there is none: never an account's id (rule 7).
    proposed_by_name: str
    proposed_at: datetime
    age_days: int = Field(ge=0)
    overdue: bool


class OperationsAgeing(BaseModel):
    """`GET /v1/admin/operations/ageing`: what ages and when, and the promotions waiting."""

    alert_after_days: int
    rules: list[AgeingRule]
    waiting: list[WaitingPromotion] = Field(default_factory=list)
    #: False until promotions are recorded (case's L3.4): none can wait, and the screen says so.
    promotions_recorded: bool = False


class PromotionOverdueAlert(BaseModel):
    """*Promotions overdue* (ADR-145 Amendment 4 decision 11, R7), raised once per promotion at N
    days to the dataset's Authors holding `review_promotions` and to administrators. Its words name
    the load and the dataset, never the promotion's contents (rule 7)."""

    promotion_id: str
    load_id: str
    dataset_id: str
    raised_at: datetime
    recipients: list[str]
    words: str


class PromotionOverdueNotice(BaseModel):
    """One *Promotions overdue* alert as its recipient reads it (L2.7's *Needs you*): the alert
    without its recipients, since who else was alerted is not that person's to read."""

    promotion_id: str
    load_id: str
    dataset_id: str
    raised_at: datetime
    words: str


class NeedsYouProposals(BaseModel):
    """One dataset's proposed link types in the reader's *Needs you* (ADR-145 decision 11, A2;
    ADR-090 Amendment 4): how many the reader may read and decide. A dataset whose proposals the
    reader is not cleared to read is not listed at all, not even as having one open (ADR-143
    Amendment 4's *Open*, the strict reading; the orchestrator's ruling at L2.7's review)."""

    dataset_id: str
    dataset_name: str
    to_decide: int


class ScheduleNoticeEntry(BaseModel):
    """One scheduled load's notice in its owner's *Needs you* (ADR-110 Amendment 19): a run of their
    schedule that failed or was refused, in its own words. Only ever its owner's (the read is
    filtered by owner in the query); it names the recipe, never another person."""

    notice_id: str
    recipe_id: str
    raised_at: datetime
    words: str


class PrivateRuleToPause(BaseModel):
    """0.7.6 item 5.23 (ADR-146 Amendment 10): a private ("just me") rule of a case of the
    administrator's unit, as the pause lists it: the case and the rule's owner, never the rule's
    name, sentence or parameters."""

    rule_id: str
    investigation_id: str
    case_name: str
    owner_id: str
    status: Literal["active", "paused"]
    paused_at: datetime | None = None


class PrivateRulesToPause(BaseModel):
    rules: list[PrivateRuleToPause]


class PausedRuleNotice(BaseModel):
    """0.7.6 item 5.23: the owner's own rule paused by an administrator, told in *Needs you* in
    fixed words (the rule's name is the owner's own); never who paused it."""

    rule_id: str
    investigation_id: str
    paused_at: datetime
    words: str


class NeedsYou(BaseModel):
    """The reader's *Needs you* (L2.7): their overdue promotions, served only while they are still a
    recipient (Amendment 4 decision 11), and the proposed link types of the datasets their cases
    load into, for a holder of `accept_types`; and their own scheduled loads' notices of the last
    seven days, newest first, at most twenty with the total said (ADR-110 Amendment 19)."""

    promotions_overdue: list[PromotionOverdueNotice]
    proposals: list[NeedsYouProposals]
    schedule_notices: list[ScheduleNoticeEntry] = []
    #: How many of the reader's notices the window holds, the listed ones included: more than
    #: `schedule_notices` lists is said, never cut silently (rule 2).
    schedule_notices_total: int = 0
    #: 0.7.6 item 5.23: the reader's own private rules an administrator paused, newest first.
    rules_paused: list[PausedRuleNotice] = []


class UndoRunRequest(BaseModel):
    """077 (D-284; v9's "Why are you undoing it?"): why the run is undone, kept in the audit and on
    the run's record and shown to the analysts. Trimmed, 1 to 500 characters; the route says the
    page's own sentence for anything else, so the field is taken as sent and judged there."""

    reason: object = None


class RunUndone(BaseModel):
    """0.7.6 item 8.14: a run undone through the Conduit (`POST …/runs/{run_id}/undo`). Its id,
    when, and what was done, in words: never a count or an element's id, since the revert's counts
    include other cases' alerts and working sets (rule 7)."""

    run_id: str
    undone_at: datetime
    words: str


class AdminMarking(BaseModel):
    """One marking of the deployment's managed list (0.7.6 item UX16; ADR-157): its code (stored,
    never changed), its label (shown, renamable), its place lowest first, whether it is retired
    (offered nowhere) and whether it has been used (it can then not be moved or deleted)."""

    code: str
    label: str
    position: int
    retired: bool
    used: bool


class AdminMarkings(BaseModel):
    """`GET /v1/admin/markings`: the whole list, lowest first, retired markings included, and the
    starting profiles the page may offer to apply (UX24)."""

    markings: list[AdminMarking]
    profiles: list[str] = Field(default_factory=list)


class MarkingAddInput(BaseModel):
    """A new marking, just above the marking `above` (never below the lowest)."""

    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=60)
    above: str = Field(min_length=1, max_length=80)


class MarkingRenameInput(BaseModel):
    """A marking's new label; its code is unchanged."""

    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=60)


class MarkingsOrderInput(BaseModel):
    """The whole list in its new order, lowest first: only unused markings move."""

    model_config = ConfigDict(extra="forbid")

    codes: list[str] = Field(min_length=1, max_length=200)


class MarkingsProfileInput(BaseModel):
    """A starting profile to apply: its markings the list does not hold are added."""

    model_config = ConfigDict(extra="forbid")

    profile: str = Field(min_length=1, max_length=60)


class MarkingsProfileApplied(BaseModel):
    """What applying a profile added, in order, and the list as it now stands."""

    added: list[str]
    markings: list[AdminMarking]


class AdminGradingScheme(BaseModel):
    """Admin › Markings and grading's grading scheme (0.7.6 item UX23): the one every new grade is
    given in, the install's own, and what may be chosen."""

    chosen: str
    installed: str
    choices: list[str]


class GradingSchemeInput(BaseModel):
    """The grading scheme every new grade is given in from now on; given grades keep theirs."""

    model_config = ConfigDict(extra="forbid")

    scheme: str = Field(min_length=1, max_length=60)


class SystemMapTable(BaseModel):
    """One story of Admin › System map as a table (0.7.6 item WM-1; D-185): its column headings
    and its rows, each cell a word or a count. The table is the story for a keyboard, a screen
    reader and a page with scripts off."""

    columns: list[str]
    rows: list[list[str | int]]


class SystemMapStory(BaseModel):
    """A story of the map (the whole system, who calls what, background work, where access is
    checked, this release)."""

    id: str
    title: str
    message: str
    table: SystemMapTable


class SystemMapSummary(BaseModel):
    """`GET /v1/admin/system-map` (0.7.6 item WM-1; D-185): the map of the code the release
    shipped, read from the file the release step wrote. It is a map of the code: routes, pages,
    ports and stores by name, never a deployment's host, setting, secret or data. `shipped` is
    false in a build with no map (a developer's checkout): the page says so in words."""

    shipped: bool
    #: The release the map was made for (`v0.7.6`), its commit, and when it was made; none when
    #: no map shipped.
    release: str | None = None
    commit: str | None = None
    generated: str | None = None
    #: The version this deployment was rendered with (Admin › System's own), set beside the map's.
    build_version: str | None = None
    #: The release the shipped diff compares against; none when no diff shipped.
    previous: str | None = None
    routes: int = 0
    pages: int = 0
    links: int = 0
    stories: list[SystemMapStory] = Field(default_factory=list)


class SystemMapLink(BaseModel):
    """One link of the map at a level: from a box to a box, its kind (read, write, push,
    background) and how many calls."""

    source: str
    source_kind: str
    target: str
    target_kind: str
    kind: str
    count: int


class SystemMapLinks(BaseModel):
    """`GET /v1/admin/system-map/links` (0.7.6 item WM-1): the links table, one level and one
    profile at a time, a page at a time. `total` is every link at that level, so the page says
    which of them it shows (rule 2: never a silent cut)."""

    shipped: bool
    level: int
    profile: Literal["lite", "cluster"]
    offset: int
    total: int
    links: list[SystemMapLink] = Field(default_factory=list)

ALL_MODELS: list[type[BaseModel]] = [
    PersonAccount, DashboardIdentity, RegisteredDashboard, RolesInput, AddPersonInput,
    SignInKind, GuestSignIn, GuestSignInInput, DashboardInput,
    AccessUnit, AccessSources, AccessSourcesInput, AccessSourcesPreview,
    ComponentHealth, UpdateNotice, ConvertedViews, SystemStatus,
    AccessInput, PersonAccessInput, PersonMovePreview, DatasetMoveInput, DatasetMoveUnits,
    DatasetMovePreview,
    DatasetMoved, InviteInput, SignInDelivery, DemoPackStatus,
    ModelRoleStatus, EngineStatus, ScheduleRunView, AdminSchedule, PauseScheduleInput, DataFeed,
    RunUndone, UndoRunRequest,
    ChangeScheduleInput, AdminDataset, DatasetEgressInput, OrganisationArrival,
    OrganisationLinkInput, DatasetPromotionPolicyInput, DatasetAuthor, AdminDatasetAuthors,
    AdminLinkedCase, AdminDatasetCases, LayerDryRun, LayerDeleteInput,
    BuiltInRole, TeamInput, TeamMember, Team, CustomRoleInput, CustomRoleVersion, CustomRole,
    RolesCatalogue, TeamLeadInput, TeamCoverInput, OwnedItem, DisablePlan, OwnedTransfer,
    DisableInput, PersonCaseLevel, AdminPersonRow, CaseWithoutAuthor, AdminPeopleRows,
    AuditSectionEntry, AuditSectionPage, PromotionAlertSetting, AgeingRule, WaitingPromotion,
    OperationsAgeing, PromotionOverdueAlert, PromotionOverdueNotice, NeedsYouProposals,
    ScheduleNoticeEntry, NeedsYou,
    AdminMarking, AdminMarkings, MarkingAddInput, MarkingRenameInput, MarkingsOrderInput,
    MarkingsProfileInput, MarkingsProfileApplied, AdminGradingScheme, GradingSchemeInput,
    SystemMapTable, SystemMapStory, SystemMapSummary, SystemMapLink, SystemMapLinks,
]  # fmt: skip
