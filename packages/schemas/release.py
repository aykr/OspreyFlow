"""A dataset's release between environments, as YAML (`06_DECISIONS.md` ADR-140 Amendment 9
decision 4; the owner's ruling D4 of 7 November 2026).

*Export* in Studio › Releases writes one bundle: a manifest (`DatasetRelease`), following
Kubernetes' conventions (`apiVersion`, `kind`, `metadata`, `spec`) so it can sit in a ConfigMap or
be applied by a GitOps tool; one YAML file each for the domain model, each pipeline and each
reference list's definition; and a small list's rows as a CSV named by its checksum. The manifest
names every file with its SHA-256, so a script or CI can check a bundle against
`release.schema.json`, which is generated from `DatasetRelease` and published beside this module.

**Never in a bundle:** credentials, loaded data, case membership, owners, or the rows of a licensed
screening list. The file models below have no field that could hold one: a connection appears by
name only, a pipeline carries no owner, schedule owner, case or publisher, and a list's rows are
named only when the list is a dataset's own `reference` list (`services/ingest/release.py` writes
them; a `screening` list's rows never leave). **Importing lands everything as a draft**: *Make live*
stays a person's audited step.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .dataset_model import ModelExtension, ReferenceListKind
from .monitoring import ListSchedule

RELEASE_API_VERSION = "ospreyflow.io/v1"
RELEASE_KIND = "DatasetRelease"

#: A Kubernetes object name (RFC 1123 subdomain, lower case), so the manifest can be a ConfigMap's.
_K8S_NAME = r"^[a-z0-9]([-a-z0-9.]{0,251}[a-z0-9])?$"
_SHA256 = r"^[0-9a-f]{64}$"
#: A bundle's file path: relative, forward slashes, at most four parts, none starting with a dot (so
#: never `..`), no leading slash.
_SEGMENT = r"[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}"
_BUNDLE_PATH = rf"^{_SEGMENT}(/{_SEGMENT}){{0,3}}$"

ReleaseFileRole = Literal["domain_model", "pipeline", "reference_list", "list_rows", "run_order"]


class ReleaseMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(pattern=_K8S_NAME)
    #: The release's own version, as the person exporting names it (`1`, `2026.11.10`).
    version: str = Field(min_length=1, max_length=64)


class ReleaseFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(pattern=_BUNDLE_PATH)
    role: ReleaseFileRole
    sha256: str = Field(pattern=_SHA256)


class ReleaseSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: The domain model's file.
    domain_model: str = Field(pattern=_BUNDLE_PATH)
    #: The starter packs the model pins, each at its version.
    packs: dict[str, int] = Field(default_factory=dict)
    pipelines: list[str] = Field(default_factory=list)
    #: The dataset's run order among the pipelines the bundle carries (IS6a; ADR-141 Amendment 2
    #: point 6), or `None` when none of them runs after another. A bundle without the field is
    #: one written before it, and reads as having no order.
    run_order: str | None = Field(default=None, pattern=_BUNDLE_PATH)
    reference_lists: list[str] = Field(default_factory=list)
    #: The connections the pipelines' sources read through, **by name only**: the receiving
    #: environment has its own of that name, with its own secret.
    connections: list[str] = Field(default_factory=list)
    #: Every file of the bundle but the manifest, with its SHA-256.
    files: list[ReleaseFile] = Field(default_factory=list)


class DatasetRelease(BaseModel):
    """The manifest (`release.yaml`). Its JSON schema is `packages/schemas/release.schema.json`."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    api_version: Literal["ospreyflow.io/v1"] = Field(alias="apiVersion")
    kind: Literal["DatasetRelease"]
    metadata: ReleaseMetadata
    spec: ReleaseSpec


class ReleasedDomainModel(BaseModel):
    """The domain model's file: what a draft is made of, never who made it or when it went live."""

    model_config = ConfigDict(extra="forbid")

    #: The version it was exported from, for the record; an import makes a draft of its own number.
    exported_version: int = Field(ge=1)
    packs: dict[str, int] = Field(default_factory=dict)
    extensions: list[ModelExtension] = Field(default_factory=list)
    reference_lists: list[str] = Field(default_factory=list)


class ReleasedPipeline(BaseModel):
    """One pipeline's file: its definition as it was published. No owner, publisher, schedule
    owner, case, dataset id or run is in it; the load node's dataset is the receiving one."""

    model_config = ConfigDict(extra="forbid")

    pipeline_id: str = Field(min_length=1)
    exported_version: int = Field(ge=1)
    label: str
    connector_profile: str | None = None
    source_location: str | None = None
    handling: dict[str, Any] = Field(default_factory=dict)
    legal_basis: str | None = None
    row_template: dict[str, Any] | None = None
    deduplicate: dict[str, Any] | None = None
    pack_versions: dict[str, int] | None = None
    #: `schemas.ingest.PipelineGraph`, as `services.api.studio_staging.pipeline_yaml` writes it.
    pipeline: dict[str, Any] | None = None


class ReleasedRunOrderLink(BaseModel):
    """One pipeline and the pipelines it runs after, each by its `pipeline_id` in this bundle."""

    model_config = ConfigDict(extra="forbid")

    pipeline: str = Field(min_length=1)
    after: list[str] = Field(min_length=1)


class ReleasedRunOrder(BaseModel):
    """The run order's file: the links among the bundle's own pipelines, never who saved it or
    when. An import writes it as a new version of the receiving dataset's order, its pipelines
    mapped to the drafts the import makes."""

    model_config = ConfigDict(extra="forbid")

    #: The number of the stored order it was exported from, for the record.
    exported_version: int = Field(ge=1)
    runs_after: list[ReleasedRunOrderLink] = Field(min_length=1)


class ReleasedReferenceList(BaseModel):
    """One reference list's definition, and its rows' file when they travel."""

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str = Field(min_length=1)
    kind: ReferenceListKind
    key_column: str = Field(min_length=1)
    version: int = Field(ge=1)
    schedule: ListSchedule | None = None
    #: The CSV of its rows, named by its SHA-256; `None` for a screening list (licensed rows never
    #: travel) or one too large to carry.
    rows: str | None = Field(default=None, pattern=_BUNDLE_PATH)


ReleaseImportAction = Literal["new_draft", "replaces_draft"]


class ReleaseImportItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: ReleaseFileRole
    name: str
    action: ReleaseImportAction


class ReleaseImportPlan(BaseModel):
    """What an import writes, or with `--dry-run` would write: always drafts. `refused` names in
    words why a bundle cannot be imported; nothing is written when it is not empty."""

    model_config = ConfigDict(extra="forbid")

    dry_run: bool
    release: ReleaseMetadata | None = None
    items: list[ReleaseImportItem] = Field(default_factory=list)
    refused: list[str] = Field(default_factory=list)
    #: Connections the bundle names that the receiving environment has none of, by name.
    missing_connections: list[str] = Field(default_factory=list)
    #: What an import leaves to a person, in words: a screening list to subscribe to here, a
    #: large list's rows to import here.
    notes: list[str] = Field(default_factory=list)
    #: The import replaces the importer's own in-progress draft of the domain model: refused until
    #: they confirm it (`replace_own_draft`), then written. Another person's draft is never
    #: offered to confirm: it is refused in words naming them (CARRIES row 90).
    replaces_own_draft: bool = False
    #: The version of the importer's own open draft the plan saw: the confirmation names it
    #: (`replace_own_draft=<version>`), so a draft discarded and opened again since is not replaced
    #: on a confirmation given for another (the orchestrator's review of the carries step, item 5).
    own_draft_version: int | None = Field(default=None, ge=1)


class ModelPackChange(BaseModel):
    """A starter pack the release carries at another version than the live model's."""

    model_config = ConfigDict(extra="forbid")

    pack: str
    from_version: int
    to_version: int


class ModelChanges(BaseModel):
    """0.7.6 item 8.16: what importing a release would change in the domain model, against the live
    one (the import makes a draft of the release's packs and types; nothing goes live)."""

    model_config = ConfigDict(extra="forbid")

    #: The live model's version here; `None` when the dataset has no live model yet.
    live_version: int | None = None
    #: The version the release was exported at, in the environment it came from.
    exported_version: int
    packs_added: dict[str, int] = Field(default_factory=dict)
    packs_removed: list[str] = Field(default_factory=list)
    packs_changed: list[ModelPackChange] = Field(default_factory=list)
    #: Types and properties in force in the release and not here (a property as `Type.property`).
    types_added: list[str] = Field(default_factory=list)
    #: Types and properties in force here that the release does not carry: the draft would not
    #: have them.
    types_gone: list[str] = Field(default_factory=list)


class PipelineHere(BaseModel):
    """A pipeline of the same name already in the dataset, as the reader may see it."""

    model_config = ConfigDict(extra="forbid")

    version: int
    status: str


class PipelineChange(BaseModel):
    """A pipeline the release carries: it lands as a new draft. `already_here` names the version of
    one of the same name the reader may see in the dataset; `None` when there is none they may see
    (never said apart from one they may not: rule 3)."""

    model_config = ConfigDict(extra="forbid")

    label: str
    exported_version: int
    already_here: PipelineHere | None = None


class ReleasePreview(BaseModel):
    """0.7.6 item 8.16: `POST …/release/preview`, what an import of the bundle would change, judged
    as the import judges it and written nowhere. `refused` names in words why it could not be
    imported (the import's own words); empty when it could."""

    model_config = ConfigDict(extra="forbid")

    release: ReleaseMetadata | None = None
    model: ModelChanges | None = None
    pipelines: list[PipelineChange] = Field(default_factory=list)
    #: The dataset's own reference lists the import would add, by name.
    lists: list[str] = Field(default_factory=list)
    refused: list[str] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
    missing_connections: list[str] = Field(default_factory=list)


class ReleaseBundleInput(BaseModel):
    """A bundle sent to the import route: each file's text by its path (`release.yaml` the
    manifest), or (0.7.6 item 8.16) the release as one file (`DatasetReleaseFile`), never both.
    Bounded so an upload cannot be unbounded."""

    model_config = ConfigDict(extra="forbid")

    files: dict[str, str] = Field(default_factory=dict, max_length=500)
    #: The release as one file, as `GET …/release/file` gives it: unpacked to its bundle.
    file: str | None = Field(default=None, max_length=64 * 1024 * 1024)

    @model_validator(mode="after")
    def _one_or_the_other(self) -> ReleaseBundleInput:
        if self.file is not None and self.files:
            raise ValueError("send the release as its files or as one file, not both")
        return self


class DatasetReleaseFile(BaseModel):
    """0.7.6 item 8.16: a release as one YAML file, to download and to import. It holds the bundle
    exactly as Export writes it, each file's text by its path, the manifest (`release.yaml`) with
    its checksums among them; so it unpacks to that bundle, which is then read and checked as any
    bundle is. Its `metadata` repeats the manifest's, so a file can be named and checked without
    opening it."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    api_version: Literal["ospreyflow.io/v1"] = Field(alias="apiVersion")
    kind: Literal["DatasetReleaseFile"]
    metadata: ReleaseMetadata
    files: dict[str, str] = Field(max_length=500)


class ReleaseExport(BaseModel):
    """*Export*'s answer: the bundle's files as text by path, and nothing more. How many
    published pipelines were left out, being marked above the exporter's view, is not said: a
    count would tell the exporter of what they may not view (rule 3; the security batch's S9,
    batch 1's item 3). Rule 2 is kept in words, the same whatever was left out: Studio ›
    Releases and `ospreyflow release export` each say that any published pipeline marked above
    what the person may view is not in the bundle. The export ledger, read by compliance alone,
    still records whether any was (`withheld`)."""

    model_config = ConfigDict(extra="forbid")

    files: dict[str, str]


ALL_MODELS: list[type[BaseModel]] = [
    DatasetReleaseFile,
    ModelPackChange,
    ModelChanges,
    PipelineHere,
    PipelineChange,
    ReleasePreview,
    ReleaseMetadata,
    ReleaseFile,
    ReleaseSpec,
    DatasetRelease,
    ReleasedDomainModel,
    ReleasedPipeline,
    ReleasedReferenceList,
    ReleasedRunOrderLink,
    ReleasedRunOrder,
    ReleaseImportItem,
    ReleaseImportPlan,
    ReleaseBundleInput,
    ReleaseExport,
]


ReleaseDirection = Literal["exported", "imported"]


class ReleasedPipelineName(BaseModel):
    """A pipeline in a release, as the list of releases names it: its label and its version."""

    model_config = ConfigDict(extra="forbid")

    label: str
    version: int = Field(ge=1)


class DatasetReleaseRecord(BaseModel):
    """0.7.6 item 8.15: one release exported from a dataset or imported into it, as the list of the
    dataset's releases keeps it (`services/api/release_ledger.py`). What the release was (its name
    and version, the domain model's version, the pipelines in it), who and when, and where it came
    from in words. `marking` is the highest of its pipelines' markings (`None` when it holds no
    pipeline), by which a reader is filtered (rule 3)."""

    model_config = ConfigDict(extra="forbid")

    id: str
    dataset_id: str
    direction: ReleaseDirection
    name: str
    version: str
    recorded_by: str
    recorded_at: datetime
    #: For an export, the live model's version it carried; for an import, the version the bundle
    #: was exported at.
    model_version: int | None = None
    pipelines: list[ReleasedPipelineName] = Field(default_factory=list)
    origin: str
    marking: str | None = None


class DatasetReleaseList(BaseModel):
    """`GET /v1/datasets/{d}/releases`: the dataset's releases the reader may see, newest first, and
    whether any was left out, as a yes or no, never how many (rule 7)."""

    model_config = ConfigDict(extra="forbid")

    releases: list[DatasetReleaseRecord] = Field(default_factory=list)
    withheld: bool = False

ALL_MODELS.extend([ReleasedPipelineName, DatasetReleaseRecord, DatasetReleaseList])
