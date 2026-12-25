"""The install's steps for every route (0.7.7 INS-2 point 1; the owner's drawings, D-393).

INS-1 (`install_steps.py`) says which of the install's stages is in which step for Lite. This module
gives the same table to the other three routes, so that one set of top lines, one bar, one log and
one failure screen draw all four, and a stage cannot be left without a step on any of them:

- `SERVER`: a server the organisation provides (`main._install_on_server`, seven steps, then a
  demonstration's step if one was asked for);
- `CLOUD`: a new cloud server (`cloud.build_small`, four steps after a plan screen);
- `CLUSTER`: a cluster (`cloud.build_enterprise`, then `main._install_on_cluster`, five steps after
  a plan screen).

**What a route calls.** Every route draws with the same functions, handing them its tables:

- `install_routes.route(key)`: the `RouteTables` of `"lite"`, `"server"`, `"cloud"` or `"cluster"`;
- `RouteTables.plan(demo=…, map_region=…)`: the numbered steps this install has (the plan phase of
  a cloud or cluster install is not a numbered step);
- `RouteTables.steps_of(stage)`, `.step_of(stage)`, `.what_happened(stage, lines)`,
  `.what_works(stage)`: which step a stage is in, and the failure screen's words for it;
- `install_steps.StepLines(plan, tables)`: the typed lines ("Step 2 of 7: …", "Stopped at step …");
- `screen_steps.install_lines`, `.step_rows`, `.ready_lines`, `.failure_lines`, `.failure_choices`:
  the screen's own text, read from the tables of the `ScreenModel` it is given
  (`ScreenModel.tables`, set by the install's `StepsPlanned(steps, route)`; Lite's by default).

**What seat 1 adds on top** (INS-2 parts 3, 6 and 7), by these names so that the two branches join:
`screen_code.code_lines` (the one-time code, shown on S, once), `screen_cloud.plan_lines` (the plan
screen's counts), `screen_cloud.wait_lines` (a wait's time so far, its limit, the records to make).

Standard library only (ADR-114 decision 3).
"""

from __future__ import annotations

from .install_steps import LITE, Failure, RouteTables, Step

_NOTHING_MADE = ("Nothing was made.",)
_SERVER_NOT_UP = ("Nothing is running yet.",)

# ---- A server the organisation provides ---------------------------------------------------------

SERVER_STEPS = (
    Step("check", "Check this server"),
    # 046 point 1: "Fetch and verify the release" from a release at the checkout; a checkout not at
    # one, or `--build`, builds the images itself (`main._apply_argv`), and the step says so.
    Step("fetch", "Fetch and verify the release", built="Build the service"),
    Step("start", "Start the service"),
    Step("models", "Download the AI models"),
    Step("signin", "Set up sign-in"),
    Step("admin", "Make the first administrator"),
    Step("demo", "Load {demo}"),
    Step("final", "Final checks"),
)

SERVER_STAGE_STEPS: tuple[tuple[str, str], ...] = (
    # Step 1. The server's own checks (`doctor._server_checks`), before anything is written.
    (r"check this server", "check"),
    # Step 2. The release fetched and verified, or the images built: `harness.apply`'s early
    # stages, and the map's fonts and builder, all inside the "build and start" stage.
    (r"render", "fetch"),
    (r"preflight", "fetch"),
    (r"verify the release's images", "fetch"),
    (r"scripts\.fetch_(basemap_glyphs|planetiler)", "fetch"),
    (r"build \d+ of \d+: .+", "fetch"),
    (r"build and start the deployment", "fetch"),
    # Step 3. The containers up and healthy, and the search index made (no demonstration accounts
    # on a server).
    (r"start", "start"),
    (r"search rebuild", "start"),
    # Step 4. The local models.
    (r"model download.*", "models"),
    # Step 5. The identity provider's settings beyond its realm import.
    (r"configure the sign-in", "signin"),
    # Step 6. The one first administrator, or the install's own people (D-222).
    (r"make the first administrator", "admin"),
    (r"add the install's people", "admin"),
    # The demonstration's pack, if one was asked for (the administrator named admin its Author).
    (r"pack:.+", "demo"),
    (r"final checks", "final"),
)

SERVER_FAILURES: dict[str, Failure] = {
    r"check this server": Failure(
        "this server does not have what OspreyFlow needs", ("Nothing was installed.",)
    ),
    r"render": Failure("the settings could not be written out for the service", _SERVER_NOT_UP),
    r"preflight": Failure(
        "a check before the build found a problem, such as a port in use", _SERVER_NOT_UP
    ),
    r"verify the release's images": Failure(
        "the release's images could not be verified as its own", _SERVER_NOT_UP
    ),
    r"scripts\.fetch_(basemap_glyphs|planetiler)": Failure(
        "the map's fonts or its builder could not be fetched", _SERVER_NOT_UP
    ),
    r"build \d+ of \d+: .+": Failure("a part of the service could not be built", _SERVER_NOT_UP),
    r"build and start the deployment": Failure(
        "the service could not be built and started", ("OspreyFlow did not finish starting.",)
    ),
    r"start": Failure(
        "the service's parts did not all start in time",
        ("The service is built, but did not finish starting.",),
    ),
    r"search rebuild": Failure(
        "the search index could not be made",
        ("The service is running, but search is not ready.",),
    ),
    r"model download.*": Failure(
        "the AI models could not be downloaded",
        ("The service is running.", "The AI models and the steps after them did not finish."),
    ),
    r"configure the sign-in": Failure(
        "the sign-in could not be set up with the identity provider",
        ("The service is running, but nobody can sign in yet.",),
    ),
    r"make the first administrator": Failure(
        "the first administrator could not be made",
        ("The service is running, but nobody can sign in yet.",),
    ),
    r"add the install's people": Failure(
        "the people named in the answers could not all be made",
        ("The service is running, but not everyone can sign in yet.",),
    ),
    r"pack:.+": Failure(
        "the demonstration's data could not be loaded",
        ("OspreyFlow is running. You can sign in now.", "Only the demonstration did not finish."),
    ),
    r"final checks": Failure(
        "the last checks of the install did not pass",
        ("OspreyFlow is running.", "Only the final checks did not finish."),
    ),
}

SERVER = RouteTables(
    key="server",
    steps=SERVER_STEPS,
    stage_steps=SERVER_STAGE_STEPS,
    optional=frozenset({"demo"}),
    spans={"build and start the deployment": ("fetch", "models")},
    failures=SERVER_FAILURES,
)

# ---- A new cloud server -------------------------------------------------------------------------

CLOUD_STEPS = (
    # The plan phase is shown by the plan screen, not as a numbered step ("Nothing has been made
    # yet"): its stages are in `unnumbered`.
    Step("plan", "Plan"),
    Step("make", "Make the server and services"),
    Step("address", "Point the address at it"),
    Step("server", "The server installs itself"),
    Step("code", "Collect the one-time code"),
)

CLOUD_STAGE_STEPS: tuple[tuple[str, str], ...] = (
    (r"prepare OpenTofu", "plan"),
    (r"plan the server", "plan"),
    (r"build the server", "make"),
    # The waits are stages of their own, so that the screen shows each one's time and limit
    # (`cloud._wait`): the address resolving, and the server answering.
    (r"wait for the address", "address"),
    (r"wait for the server", "server"),
    (r"collect the one-time code", "code"),
    (r"remove the code from the secret store", "code"),
)

CLOUD_FAILURES: dict[str, Failure] = {
    r"prepare OpenTofu": Failure("OpenTofu could not be made ready", _NOTHING_MADE),
    r"plan the server": Failure("OpenTofu could not plan the server", _NOTHING_MADE),
    r"build the server": Failure(
        "OpenTofu could not make the server and its services",
        ("Some of it may have been made. Run the same command again, or look at the plan.",),
    ),
    r"wait for the address": Failure(
        "the address did not start pointing at the server in time",
        (
            "The server is made and costs money until it is removed.",
            "Run the same command again once the records are made.",
        ),
    ),
    r"wait for the server": Failure(
        "the server did not answer in time",
        (
            "The server is made and costs money until it is removed.",
            "Run the same command again to keep waiting.",
        ),
    ),
    r"collect the one-time code": Failure(
        "the first administrator's code was not found in the secret store",
        ("The server is installed, but nobody has a code to sign in with yet.",),
    ),
    r"remove the code from the secret store": Failure(
        "the code could not be removed from the secret store",
        ("The server is installed.", "The code is still in the secret store: remove it."),
    ),
}

CLOUD = RouteTables(
    key="cloud",
    steps=CLOUD_STEPS,
    stage_steps=CLOUD_STAGE_STEPS,
    optional=frozenset(),
    spans={},
    failures=CLOUD_FAILURES,
    unnumbered=frozenset({"plan"}),
)

# ---- A cluster ----------------------------------------------------------------------------------

CLUSTER_STEPS = (
    Step("plan", "Plan"),
    Step("make", "Make the cluster and services"),
    Step("install", "Install onto the cluster"),
    Step("signin", "Set up sign-in"),
    Step("admin", "Make the first administrator"),
    Step("final", "Final checks"),
)

CLUSTER_STAGE_STEPS: tuple[tuple[str, str], ...] = (
    (r"prepare OpenTofu", "plan"),
    (r"plan the cluster", "plan"),
    (r"build the cluster", "make"),
    (r"point the install at the cluster", "make"),
    # One stage holds three steps (`harness.cluster_install`: the chart, the identity provider and
    # the first administrator), as `harness.apply` holds several of Lite's.
    (r"install onto the cluster", "install"),
    (r"final checks", "final"),
)

CLUSTER_FAILURES: dict[str, Failure] = {
    r"prepare OpenTofu": Failure("OpenTofu could not be made ready", _NOTHING_MADE),
    r"plan the cluster": Failure("OpenTofu could not plan the cluster", _NOTHING_MADE),
    r"build the cluster": Failure(
        "OpenTofu could not make the cluster and its services",
        ("Some of it may have been made. Run the same command again, or look at the plan.",),
    ),
    r"point the install at the cluster": Failure(
        "this computer could not be pointed at the new cluster",
        ("The cluster is made and costs money until it is removed.",),
    ),
    r"install onto the cluster": Failure(
        "OspreyFlow could not be installed onto the cluster",
        (
            "The cluster is made and costs money until it is removed.",
            "Run the same command again to install again.",
        ),
    ),
    r"final checks": Failure(
        "the last checks of the install did not pass",
        ("OspreyFlow is installed.", "Only the final checks did not finish."),
    ),
}

CLUSTER = RouteTables(
    key="cluster",
    steps=CLUSTER_STEPS,
    stage_steps=CLUSTER_STAGE_STEPS,
    optional=frozenset(),
    spans={"install onto the cluster": ("install", "admin")},
    failures=CLUSTER_FAILURES,
    unnumbered=frozenset({"plan"}),
)

ROUTES: dict[str, RouteTables] = {t.key: t for t in (LITE, SERVER, CLOUD, CLUSTER)}


def route(key: str) -> RouteTables:
    """The tables of `"lite"`, `"server"`, `"cloud"` or `"cluster"`."""
    return ROUTES[key]
