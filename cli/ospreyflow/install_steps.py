"""The install's seven steps, and which of today's stages belongs to which (0.7.7 INS-1 point 3).

The owner's drawings (D-389, D-393) show an install as seven steps: check this computer, build the
service, start it, download the AI models, load the demonstration, build the map, final checks. The
install's own stages (`progress.py`: `harness.apply`'s, the packs', the map's) are finer than that.
This table is the one place that says which stage is in which step; a test reads the stage ids out
of the code that begins them, so a new stage cannot be left without a step.

A step that does not apply (no demonstration chosen, no map asked for) is left out, and the total
falls with it.

The steps only go forward (the adviser's 030 point 3): `harness.apply` sets up the demonstration
accounts and rebuilds the search index (step 3) before it waits for the models (step 4), and the
command registers the sign-in (step 7) after the demonstration (5) and the map (6). A stage whose
step comes before the one the install is in never takes it back
(`tests/cli/test_install_steps.py`). The map's fonts and planetiler are fetched before the build
begins, so they are in step 2.

`SPANS` names the stage the command runs that holds several steps: `harness.apply`, whose own
stages reach the command only on the screen (`--progress-events`, never in plain mode). In plain
mode its steps are said together ("Steps 2 to 4 of 7: done in …").

Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Step:
    key: str
    #: The step's name as the drawings say it; `{demo}` and `{region}` are filled by `plan`.
    name: str
    #: Its name when the install builds the service's images rather than fetching a release's
    #: (`main._apply_argv`; 046 point 1): empty where the name is the same either way.
    built: str = ""


STEPS = (
    Step("check", "Check this computer"),
    Step("build", "Build the service"),
    Step("start", "Start the service"),
    Step("models", "Download the AI models"),
    Step("demo", "Load {demo}"),
    Step("map", "Build the map of {region}"),
    Step("final", "Final checks"),
)

#: The stage the command begins around the doctor's checks of a Lite install (step 1).
CHECK_STAGE = "check this computer"

#: Which stage is in which step: each pattern must match a stage id whole, and no two may match one.
STAGE_STEPS: tuple[tuple[str, str], ...] = (
    # Step 1. The doctor's checks, before anything is written (`main._install_once` begins it).
    (r"check this computer", "check"),
    # Step 2. The deployment rendered and checked (`preflight`, before anything is built), a
    # release's signed images verified (an install from a release), the map's fonts and builder
    # fetched, then each owned image built (`build 2 of 4: api`).
    (r"render", "build"),
    (r"preflight", "build"),
    (r"verify the release's images", "build"),
    (r"scripts\.fetch_(basemap_glyphs|planetiler)", "build"),
    (r"build \d+ of \d+: .+", "build"),
    (r"build and start the deployment", "build"),
    # Step 3. The containers up and healthy, the demonstration accounts' passwords and the search
    # index made again (before the models: see the note above).
    (r"start", "start"),
    (r"demo accounts", "start"),
    (r"search rebuild", "start"),
    # Step 4. The local models' download (`model download: <sizes>`).
    (r"model download.*", "models"),
    # Step 5. A demonstration's pack, loaded into its own case.
    (r"pack:.+", "demo"),
    # Step 6. The basemap, built in the Conduit.
    (r"build the .+ basemap", "map"),
    # Step 7. The sign-in registered.
    (r"register the sign-in", "final"),
)

#: The steps whose failure does not stop the install: a demonstration's pack (0.7.7 item 0.3) and
#: the map (R207). The rest of the install goes on without them; the end says what is left.
OPTIONAL = frozenset({"demo", "map"})


@dataclass(frozen=True)
class Failure:
    """What a failure screen says of a stage that failed (INS-1 point 8, part 3): `happened`, one
    plain phrase after "What happened" (the code error goes to the log only), and `works`, the
    lines above it that say what works now."""

    happened: str
    works: tuple[str, ...]


_NOTHING_RUNS = ("Nothing is running yet.",)
_RUNNING = "OspreyFlow is running. You can sign in now."

#: The words for each stage of `STAGE_STEPS`, by its pattern: a test reads the table and fails for
#: a stage without them (`tests/cli/test_install_failure_screen.py`).
FAILURES: dict[str, Failure] = {
    r"check this computer": Failure(
        "this computer does not have what OspreyFlow needs", ("Nothing was installed.",)
    ),
    r"render": Failure("the settings could not be written out for the service", _NOTHING_RUNS),
    r"preflight": Failure(
        "a check before the build found a problem, such as a port in use", _NOTHING_RUNS
    ),
    r"verify the release's images": Failure(
        "the release's images could not be verified as its own", _NOTHING_RUNS
    ),
    r"scripts\.fetch_(basemap_glyphs|planetiler)": Failure(
        "the map's fonts or its builder could not be fetched", _NOTHING_RUNS
    ),
    r"build \d+ of \d+: .+": Failure("a part of the service could not be built", _NOTHING_RUNS),
    r"build and start the deployment": Failure(
        "the service could not be built and started", ("OspreyFlow did not finish starting.",)
    ),
    r"start": Failure(
        "the service's parts did not all start in time",
        ("The service is built, but did not finish starting.",),
    ),
    r"demo accounts": Failure(
        "the demonstration accounts' passwords could not be set",
        ("The service is running, but sign-in is not ready.",),
    ),
    r"search rebuild": Failure(
        "the search index could not be made again",
        ("The service is running, but search is not ready.",),
    ),
    r"model download.*": Failure(
        "the AI models could not be downloaded",
        (_RUNNING, "The AI models and the steps after them did not finish."),
    ),
    r"pack:.+": Failure(
        "the demonstration's data could not be loaded",
        (_RUNNING, "Only the demonstration did not finish."),
    ),
    r"build the .+ basemap": Failure(
        "the background map could not be built", (_RUNNING, "Only the map did not finish.")
    ),
    r"register the sign-in": Failure(
        "the sign-in could not be registered with the sign-in service",
        ("OspreyFlow is running.", "Only the final checks did not finish."),
    ),
}

#: Found in what a demonstration's load said when it lost its graph store: 0.7.7 item 0.2's own
#: words (`scripts.seed_support.GRAPH_STORE_LOST_WORDS`, which this command cannot import: it keeps
#: to the standard library). A test holds the two together.
GRAPH_STORE_LOST_MARK = "the load lost its connection to the graph store (ArcadeDB)"
#: What the install says when a demonstration's load lost its graph store AND there is evidence that
#: memory was the cause (Docker has less than the load needs at the store's heap: the doctor's own
#: comparison, `doctor.pack_memory_check`). The owner's words (D-389, 23 December 2026); the
#: technical detail (the graph store, the heap, the comparison) goes to install.log.
GRAPH_STORE_LOST_MEMORY = (
    "Docker ran short of memory, so the demonstration could not load. Give Docker more memory, "
    "then try again."
)
#: And when the store was lost but the cause is not known.
GRAPH_STORE_LOST = (
    "The demonstration stopped loading because its database stopped. Try again. If it stops "
    "again, run ospreyflow doctor."
)


@dataclass(frozen=True)
class RouteTables:
    """One route's table of steps and stages (0.7.7 INS-2 point 1): the steps it shows, which stage
    is in which, which steps may fail without stopping the install, the stages that hold several
    steps, and the words of each stage failing. Lite's is the module's own (`LITE`); a server, a
    cloud server and a cluster each have theirs in `install_routes.py`. Every function below that
    reads the table takes one, and Lite's by default, so an INS-1 caller is unchanged."""

    key: str
    steps: tuple[Step, ...]
    stage_steps: tuple[tuple[str, str], ...]
    optional: frozenset[str]
    spans: dict[str, tuple[str, str]]
    failures: dict[str, Failure]
    #: Steps that are a phase of the install, not a numbered step of it (a cloud's plan).
    unnumbered: frozenset[str] = frozenset()

    def failure(self, stage: str) -> Failure | None:
        for pattern, _step in self.stage_steps:
            if re.fullmatch(pattern, stage):
                return self.failures.get(pattern)
        return None

    def what_happened(
        self, stage: str, lines: Sequence[str] = (), *, memory_short: bool = False
    ) -> str:
        if stage.startswith("pack:") and any(GRAPH_STORE_LOST_MARK in line for line in lines):
            return GRAPH_STORE_LOST_MEMORY if memory_short else GRAPH_STORE_LOST
        found = self.failure(stage)
        return found.happened if found is not None else f"the stage '{stage}' did not finish"

    def what_works(self, stage: str) -> tuple[str, ...]:
        found = self.failure(stage)
        return found.works if found is not None else ("OspreyFlow did not finish installing.",)

    def steps_of(self, stage_id: str) -> list[str]:
        return [step for pattern, step in self.stage_steps if re.fullmatch(pattern, stage_id)]

    def step_of(self, stage_id: str) -> str:
        found = self.steps_of(stage_id)
        if len(found) != 1:
            raise LookupError(f"the stage {stage_id!r} is in {len(found)} steps, not one")
        return found[0]

    def plan(
        self, *, demo: str | None, map_region: str | None, release: bool = True
    ) -> list[Planned]:
        """The steps this install has, numbered: a demonstration's step only if `demo` names one,
        the map's only if `map_region` does. `release`: a release's images are fetched and
        verified (a checkout at a release tag, without `--build`); otherwise they are built, and a
        step named for either is named for the path taken (one table, 046 point 1)."""
        planned: list[Planned] = []
        for step in self.steps:
            if step.key in self.unnumbered:
                continue
            if (step.key == "demo" and not demo) or (step.key == "map" and not map_region):
                continue
            named = step.built if step.built and not release else step.name
            name = named.format(demo=demo or "", region=region_words(map_region or ""))
            planned.append(Planned(len(planned) + 1, step.key, name))
        return planned


def _failure(stage: str) -> Failure | None:
    for pattern, _step in STAGE_STEPS:
        if re.fullmatch(pattern, stage):
            return FAILURES.get(pattern)
    return None


def what_happened(stage: str, lines: Sequence[str] = (), *, memory_short: bool = False) -> str:
    """The plain phrase for the stage `stage` failing, from `FAILURES`; for a demonstration's load
    whose own `lines` say it lost its graph store, the owner's two messages: Docker's memory where
    `memory_short` (the evidence: Docker has less than the load needs at the store's heap), else
    the database that stopped. A stage the table does not know is said by its id."""
    if stage.startswith("pack:") and any(GRAPH_STORE_LOST_MARK in line for line in lines):
        return GRAPH_STORE_LOST_MEMORY if memory_short else GRAPH_STORE_LOST
    found = _failure(stage)
    return found.happened if found is not None else f"the stage '{stage}' did not finish"


def what_works(stage: str) -> tuple[str, ...]:
    """What works after the stage `stage` failed, in the screen's words."""
    found = _failure(stage)
    return found.works if found is not None else ("OspreyFlow did not finish installing.",)


def steps_of(stage_id: str) -> list[str]:
    """Every step the stage `stage_id` belongs to: one, for a stage the table knows; none, for one
    it does not."""
    return [step for pattern, step in STAGE_STEPS if re.fullmatch(pattern, stage_id)]


def step_of(stage_id: str) -> str:
    found = steps_of(stage_id)
    if len(found) != 1:
        raise LookupError(f"the stage {stage_id!r} is in {len(found)} steps, not one")
    return found[0]


@dataclass(frozen=True)
class Planned:
    """A step of this install: its number among those that apply, its key and its name."""

    number: int
    key: str
    name: str


def region_words(region: str) -> str:
    return region.replace("-", " ").title()


def plan(*, demo: str | None, map_region: str | None) -> list[Planned]:
    """The steps this install has, numbered. `demo` is the demonstration's name (None: none is
    loaded, so its step is left out); `map_region` the region of the map (None: no map)."""
    planned: list[Planned] = []
    for step in STEPS:
        if (step.key == "demo" and not demo) or (step.key == "map" and not map_region):
            continue
        name = step.name.format(demo=demo or "", region=region_words(map_region or ""))
        planned.append(Planned(len(planned) + 1, step.key, name))
    return planned


#: A stage the command runs that holds several steps, from the first to the last named.
SPANS: dict[str, tuple[str, str]] = {"build and start the deployment": ("build", "models")}

#: Lite's own tables, as one route's (`RouteTables`): what every function here reads by default.
LITE = RouteTables("lite", STEPS, STAGE_STEPS, OPTIONAL, SPANS, FAILURES)


def duration_words(seconds: float) -> str:
    """A time as the drawings say it: "47 s", "1 min 43 s", "1 h 5 min"."""
    whole = int(round(seconds))
    if whole < 60:
        return f"{whole} s"
    if whole < 3600:
        return f"{whole // 60} min {whole % 60} s"
    return f"{whole // 3600} h {whole % 3600 // 60} min"


class StepLines:
    """The lines that say the steps in typed (plain) output, as the drawings' last box does: "Step
    2 of 7: Build the service" when a step begins, "Step 2 of 7: done in 1 min 43 s" when the next
    one does (or when the last step's stage ends), "Stopped at step 2 of 7: Build the service" and
    "What happened: …" (the failure screen's words, `FAILURES`) when a stage that stops the install
    fails, said once. Fed each stage as it begins and ends; returns what to say. A stage of a step
    before the current one, or of a step this install does not have, says nothing: the steps only
    go forward. A demonstration's pack (0.7.7 item 0.3) or the map (R207) that fails does not stop
    the install (`OPTIONAL`), so its step ends "not all done", and the end of the install says
    which."""

    def __init__(self, plan: list[Planned], tables: RouteTables | None = None) -> None:
        self.plan = plan
        self.tables = tables if tables is not None else LITE
        self._at: Planned | None = None
        self._seconds: dict[str, float] = {}
        self._failed: set[str] = set()
        self._closed: set[str] = set()
        #: The span open now (its stage id, its first and last step), and whether any of its own
        #: stages has been seen.
        self._span: tuple[str, str, str] | None = None
        self._inside = False
        self._stopped = False

    def _planned(self, key: str) -> Planned | None:
        return next((p for p in self.plan if p.key == key), None)

    def _of(self, planned: Planned) -> str:
        return f"{planned.number} of {len(self.plan)}"

    def _close(self, planned: Planned) -> list[str]:
        if planned.key in self._closed:
            return []
        self._closed.add(planned.key)
        took = duration_words(self._seconds.get(planned.key, 0.0))
        if planned.key in self._failed:
            return [f"Step {self._of(planned)}: not all done, in {took}; the end says what"]
        return [f"Step {self._of(planned)}: done in {took}"]

    def _enter(self, key: str) -> list[str]:
        planned = self._planned(key)
        if planned is None or (self._at is not None and planned.number <= self._at.number):
            return []
        lines = self._close(self._at) if self._at is not None else []
        self._at = planned
        return [*lines, f"Step {self._of(planned)}: {planned.name}"]

    def _stop(self, planned: Planned, stage: str) -> list[str]:
        """The install stopped at `planned`, in `stage`: said once (on the screen a stage inside
        apply fails, then apply itself), with the innermost stage's words."""
        if self._stopped:
            return []
        self._stopped = True
        lines = [
            f"Stopped at step {self._of(planned)}: {planned.name}",
            f"What happened: {self.tables.what_happened(stage)}",
        ]
        later = [p.name for p in self.plan if p.number > planned.number]
        if later:
            lines.append("Not done: " + "; ".join(later) + ".")
        return lines

    def began(self, stage: str) -> list[str]:
        if stage in self.tables.spans:
            first, last = self.tables.spans[stage]
            self._span, self._inside = (stage, first, last), False
            return self._enter(first)
        found = self.tables.steps_of(stage)
        if not found:
            return []
        if self._span is not None:
            self._inside = True
        return self._enter(found[0])

    def ended(self, stage: str, seconds: float, outcome: str) -> list[str]:
        if self._span is not None and stage == self._span[0]:
            _, first, last = self._span
            self._span = None
            if outcome == "failed":
                return self._stop(self._at, stage) if self._at else []
            if self._inside:
                return []
            start, end = self._planned(first), self._planned(last)
            if start is None or end is None:
                return []
            self._at = end
            self._closed |= {p.key for p in self.plan if start.number <= p.number <= end.number}
            return [
                f"Steps {start.number} to {end.number} of {len(self.plan)}: done in "
                f"{duration_words(seconds)}"
            ]
        found = self.tables.steps_of(stage)
        planned = self._planned(found[0]) if found else None
        if planned is None:
            return []
        self._seconds[planned.key] = self._seconds.get(planned.key, 0.0) + seconds
        if outcome == "failed":
            if planned.key in self.tables.optional:
                self._failed.add(planned.key)
                return []
            return self._stop(planned, stage)
        if planned is self._at and planned.number == len(self.plan):
            return self._close(planned)
        return []
