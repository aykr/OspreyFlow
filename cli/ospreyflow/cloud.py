"""`ospreyflow install --mode small --cloud aws|azure`, run on the operator's own machine
(`06_DECISIONS.md` ADR-114 Amendment 10 points 1, 3 and 4).

1. **Plan, then apply on confirmation**, with OpenTofu, the module for the cloud
   (`deploy/opentofu/small/<cloud>`); the state is kept in `.cloud/small-<cloud>/` of the checkout,
   readable only by its owner — on Azure it holds the database password, so it is a secret to keep.
2. **The server installs itself** on its first boot, from the answers OpenTofu wrote into it.
3. **DNS:** when the answers name a zone, OpenTofu made the record; otherwise the record to make is
   printed, and this waits until the name resolves to the server.
4. **The first administrator's one-time code** is read from the cloud's secret store once the
   server has put it there, shown once, and deleted from the store.

`ospreyflow install --mode enterprise --cloud aws|azure` (ADR-114 Amendment 19) builds the cluster
the same way (`deploy/opentofu/cluster/<cloud>`, state in `.cloud/enterprise-<cloud>/`), then runs
the cluster install from what OpenTofu made: the module's answers (the cluster's storage classes and
every managed service) joined to the operator's, a kubeconfig of the install's own in the state
folder (the operator's `~/.kube/config` is not touched), and the managed services' passwords and
keys read from the cloud's secret store into the cluster install's environment — never onto a
command line, into `osprey.yaml` or onto the screen.

Nothing here holds a cloud credential: OpenTofu and the cloud's own command line use whatever the
operator is signed in as.
"""

from __future__ import annotations

import dataclasses
import json
import os
import socket
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from typing import TYPE_CHECKING, Any

import yaml

from .home import CommandRefused
from .run import StepFailed

if TYPE_CHECKING:
    import argparse

    from .answers import Answers
    from .main import _Context
    from .screen_model import Session

#: How long to wait for the name to resolve and for the server to answer (its first boot pulls
#: images and starts every service).
DNS_WAIT_SECONDS = 60 * 60
SERVER_WAIT_SECONDS = 45 * 60
POLL_SECONDS = 15
#: What the server's first boot leaves in the secret store until the code is there.
PENDING = "pending"
#: INS-2 part 7: each wait, as the stage the screen draws it in, how it says itself and the limit
#: the code holds it to (`screen_cloud.wait_lines` reads the limit from here).
WAIT_STAGES: dict[str, tuple[str, int]] = {
    "wait for the address": ("waiting", DNS_WAIT_SECONDS),
    "wait for the server": ("working", SERVER_WAIT_SECONDS),
    "collect the one-time code": ("waiting", SERVER_WAIT_SECONDS),
}


class CloudRefused(CommandRefused):
    """The cloud build cannot go on; the message says why and what to do."""


#: Azure's 403 to an address its network rules do not name, as OpenTofu prints it.
_AZURE_REFUSALS = "ForbiddenByFirewall, AuthorizationFailure or 'Client address is not authorized'"
#: What the operator runs to add an address to a store's network rules. The rules are Azure's
#: management side, which no store rule refuses; OpenTofu, run again first, reads the vault's
#: secrets from the refused address and stops before it reaches them.
_VAULT_RULE = (
    "az keyvault network-rule add --resource-group <resource-group> --name <key-vault> "
    "--ip-address <your-address>/32"
)
_MEDIA_RULE = (
    "az storage account network-rule add --resource-group <resource-group> "
    "--account-name <media-account> --ip-address <your-address>"
)


def _azure_refused(failed: StepFailed, setting: str, ranges: tuple[str, ...]) -> CloudRefused:
    """The failure as it was (the step and its exit code), and what to do if Azure refused the
    address this machine works from. `setting` is the answers' setting the stores take: Small's
    media account and key vault take `operator_cidrs`, Enterprise's key vault `api_cidrs`."""
    small = setting == "operator_cidrs"
    stores = "the media account's and the key vault's" if small else "the key vault's"
    rules = f"\n  {_VAULT_RULE}\n  {_MEDIA_RULE}\n" if small else f"\n  {_VAULT_RULE}\n"
    names = "az keyvault list and az storage account list" if small else "az keyvault list"
    return CloudRefused(
        f"{failed} If OpenTofu's error above says {_AZURE_REFUSALS}, Azure refused the address "
        "this machine works from (the error names it as the client address): it is not in the "
        f"answers' cloud {setting} (now {', '.join(ranges)}). Adding it there alone is not "
        "enough once the vault holds its secrets: run again, OpenTofu first reads them from the "
        f"refused address and stops the same way. First add the address to {stores} rules "
        "with Azure's command line (<resource-group> is ospreyflow unless you renamed it; "
        f"{names} with --resource-group name the rest):{rules}"
        f"then add it to cloud.{setting}, take out the address you no longer use, and run the "
        "install again. This is untried against a real Azure deployment"
        + ("; section 5.1 of the administration guide says more." if small else ".")
    )


def _resolve(name: str) -> set[str]:
    try:
        found = socket.getaddrinfo(name, 443, proto=socket.IPPROTO_TCP)
        return {str(info[4][0]) for info in found}
    except OSError:
        return set()


def _answers(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=10) as response:  # noqa: S310 - https, our name
            return bool(response.status < 500)
    except (urllib.error.URLError, OSError):
        return False


_sleep: Callable[[float], None] = time.sleep
_now: Callable[[], float] = time.monotonic


def _wait(what: str, ready: Callable[[], bool], seconds: int) -> None:
    deadline = _now() + seconds
    while not ready():
        if _now() >= deadline:
            raise CloudRefused(f"gave up waiting for {what} after {seconds // 60} minutes")
        _sleep(POLL_SECONDS)


def _waited(ctx: _Context, stage: str, what: str, ready: Callable[[], bool]) -> None:
    """A wait as a stage of its own (INS-2 part 7): begun and ended for the screen, which draws the
    time so far and the limit (`WAIT_STAGES`); a plain run says what it waits for, as before."""
    from .progress import StageBegan, StageEnded

    _, seconds = WAIT_STAGES[stage]
    began = time.monotonic()
    ctx.report(StageBegan(stage, stage, screen_only=True))
    try:
        _wait(what, ready, seconds)
    except BaseException:
        ctx.report(StageEnded(stage, stage, time.monotonic() - began, "failed", screen_only=True))
        raise
    ctx.report(StageEnded(stage, stage, time.monotonic() - began, "done", screen_only=True))


def _said_after(ctx: _Context, line: str) -> None:
    """A line the person must see: printed, or under the screen said on the terminal once the
    screen has gone (`main._cloud_on_the_screen`), where its log would fold it away."""
    if ctx.on_screen:
        ctx.said_after.append(line)
    else:
        print(line)


def _plan_json(ctx: _Context, chdir: str, plan_file: str, env: dict[str, str]) -> Any:
    """OpenTofu's own plan, as `tofu show -json` gives it on the saved plan file; None when it does
    not say it."""
    code, said = ctx.capture(["tofu", chdir, "show", "-json", plan_file], env=env)
    if code != 0:
        return None
    try:
        return json.loads(said)
    except json.JSONDecodeError:
        return None


def _decided(
    ctx: _Context,
    args: argparse.Namespace,
    session: Session | None,
    chdir: str,
    plan_file: str,
    env: dict[str, str],
    provider: str,
) -> bool:
    """Whether to make what the plan says (D-393; seat 1's 060). `--yes`: yes, as always.
    Without the screen: the counts, then the typed question, no unless said. On the screen: the
    plan screen, and **"Make it" alone makes anything**: "Stop here", Esc, "Show the full plan"
    left with no choice, a closed screen or a lost terminal (whatever the screen's call raises)
    make nothing."""
    if args.yes:
        return True
    if session is None:
        _plan_said(ctx, chdir, plan_file, env, provider)
        return ctx.ask("Build this in your cloud account? (yes/no)", "no") == "yes"
    from .screen_model import PlanAsk

    _, text = ctx.capture(["tofu", chdir, "show", "-no-color", plan_file], env=env)
    ask = PlanAsk(_plan_json(ctx, chdir, plan_file, env), provider, tuple(text.splitlines()))
    try:
        answer = session.ask_plan(ask)
    except BaseException:  # noqa: BLE001 - the screen closed or the terminal went: nothing is made
        return False
    return answer == "make"


def _plan_said(
    ctx: _Context, chdir: str, plan_file: str, env: dict[str, str], provider: str
) -> None:
    """INS-2 part 6: what the plan would make, counted from OpenTofu's own plan (`tofu show -json`
    on the saved plan file), said before the question. Nothing is said when OpenTofu will not show
    it: its own text is above."""
    from .screen_cloud import plan_lines

    code, said = ctx.capture(["tofu", chdir, "show", "-json", plan_file], env=env)
    if code != 0:
        return
    try:
        plan = json.loads(said)
    except json.JSONDecodeError:
        return
    print()
    # The counts alone: the plain path asks its own question below, not the screen's three choices.
    for line in plan_lines(plan, provider)[:-4]:
        print(line)


def tofu_variables(
    answers: Answers, *, repository: str, release: str | None, provider: str = "aws"
) -> list[str]:
    cloud = answers.cloud
    for needed in ("region", "domain"):
        if not cloud.get(needed):
            raise CloudRefused(f"the answers give no cloud {needed}; a Small server needs one")
    if provider == "azure" and not answers.operator_cidrs:
        raise CloudRefused(
            "the answers give no cloud operator_cidrs: the public addresses this machine works "
            "from (such as [203.0.113.7/32]), the only ones besides the server that the media "
            "account and the key vault will answer"
        )
    if provider != "azure" and answers.operator_cidrs:
        raise CloudRefused(
            "cloud operator_cidrs is for Small on Azure; take it out of the answers for "
            f"--cloud {provider}"
        )
    values: dict[str, str] = {
        "region": cloud["region"],
        "domain": cloud["domain"],
        "repository": repository,
        "release": release or "",
        "dns_zone": cloud.get("dns_zone", ""),
        "admin_email": cloud.get("admin_email", ""),
    }
    if answers.operator_cidrs:
        values["operator_cidrs"] = json.dumps(list(answers.operator_cidrs))
    if cloud.get("size"):
        values["size"] = cloud["size"]
    return [f"-var={key}={value}" for key, value in values.items()]


def _code_commands(provider: str, outputs: dict[str, Any]) -> tuple[list[str], list[str]]:
    """How to read, and then delete, the first administrator's code from the secret store."""
    if provider == "aws":
        secret, region = outputs["first_admin_secret"], outputs["region"]
        return (
            ["aws", "secretsmanager", "get-secret-value", "--secret-id", secret, "--region",
             region, "--query", "SecretString", "--output", "text"],
            ["aws", "secretsmanager", "delete-secret", "--secret-id", secret, "--region", region,
             "--force-delete-without-recovery"],
        )  # fmt: skip
    vault = outputs["key_vault"]
    return (
        ["az", "keyvault", "secret", "show", "--vault-name", vault, "--name", "first-admin-code",
         "--query", "value", "--output", "tsv"],
        ["az", "keyvault", "secret", "delete", "--vault-name", vault, "--name",
         "first-admin-code"],
    )  # fmt: skip


def build_small(
    ctx: _Context, args: argparse.Namespace, answers: Answers, session: Session | None = None
) -> int:
    provider = str(args.cloud)
    module = ctx.product / "deploy" / "opentofu" / "small" / provider
    if not module.is_dir():
        raise CloudRefused(f"this checkout has no OpenTofu module for {provider} ({module})")
    state = ctx.product / ".cloud" / f"small-{provider}"
    state.mkdir(parents=True, exist_ok=True)
    os.chmod(state, 0o700)
    code, remote = ctx.capture(["git", "-C", str(ctx.product), "remote", "get-url", "origin"])
    repository = remote.strip() if code == 0 else ""
    if not repository:
        raise CloudRefused(
            "the checkout has no `origin` remote, so the server would have nothing to install from"
        )
    from .main import _release_at_head

    variables = tofu_variables(
        answers, repository=repository, release=_release_at_head(ctx), provider=provider
    )
    tofu_env = {"TF_DATA_DIR": str(state / ".terraform")}
    chdir = f"-chdir={module}"
    state_file = f"-state={state / 'terraform.tfstate'}"
    plan_file = str(state / "plan.bin")

    def tofu(name: str, *argv: str) -> None:
        try:
            ctx.step(name, ["tofu", chdir, *argv], env=tofu_env)
        except StepFailed as failed:
            if provider != "azure" or argv[0] == "init":
                raise
            # Azure answers a request from an address its rules do not name with a 403, which
            # OpenTofu prints as it is; say what it means here.
            raise _azure_refused(failed, "operator_cidrs", answers.operator_cidrs) from failed

    tofu("prepare OpenTofu", "init", "-input=false")
    tofu("plan the server", "plan", "-input=false", state_file, f"-out={plan_file}", *variables)
    if not _decided(ctx, args, session, chdir, plan_file, tofu_env, provider):
        if ctx.on_screen:
            _said_after(
                ctx, "Nothing was built. Run the install again to see the plan and build it."
            )
        else:
            print("Nothing was built. The plan is above; run the install again to build it.")
        return 0
    tofu("build the server", "apply", "-input=false", state_file, plan_file)
    code, said = ctx.capture(["tofu", chdir, "output", state_file, "-json"], env=tofu_env)
    if code != 0:
        raise CloudRefused("OpenTofu built the server but would not say what it built")
    outputs = {key: value["value"] for key, value in json.loads(said).items()}
    address, domain = str(outputs["address"]), str(outputs["domain"])

    if not answers.cloud.get("dns_zone"):
        if ctx.on_screen:
            from .progress import ToDo
            from .screen_cloud import address_lines

            ctx.report(
                ToDo(tuple(address_lines(domain, address, [f"id.{domain}"])))
            )
        print(f"\nPoint your name at the server: an A record for {domain}, value {address}.")
        print("Waiting for it to resolve (it can take a few minutes after you make it)…")
        _waited(ctx, "wait for the address", f"{domain} to resolve to {address}",
                lambda: address in _resolve(domain))  # fmt: skip
        if ctx.on_screen:
            from .progress import ToDo

            ctx.report(ToDo(()))
    print(f"Waiting for the server to install itself and answer at https://{domain} …")
    _waited(ctx, "wait for the server", f"https://{domain} to answer",
            lambda: _answers(f"https://{domain}/"))  # fmt: skip

    read, delete = _code_commands(provider, outputs)
    holder: dict[str, str] = {}

    def code_ready() -> bool:
        status, value = ctx.capture(read)
        holder["code"] = value.strip()
        return status == 0 and holder["code"] not in ("", PENDING)

    _waited(ctx, "collect the one-time code", "the first administrator's code", code_ready)
    # INS-2 part 3: held in memory and said once, at the end (`main._end_the_codes`), never a line
    # a screen would keep in its log. Held before the store's removal, not after (055): if the
    # removal fails, the code that was read is still said (it is then still in the store too).
    ctx.one_time_codes.append(("admin", holder.pop("code")))
    ctx.step("remove the code from the secret store", delete)
    end = (
        f"OspreyFlow is installed at https://{domain}",
        "The first administrator's code is gone from the secret store.",
        f"OpenTofu's state is in {state}: keep it, privately — it is how the server is changed.",
    )
    if ctx.on_screen:
        from . import install_routes
        from .main import _end_codes
        from .progress import Finished, ServerReady

        # Seat 1's 065: the server's Ready screen (S shows the code once; Enter forgets it); a
        # code never shown is said on the terminal once the screen has gone
        # (`main._cloud_on_the_screen`).
        steps = [s for s in install_routes.CLOUD.plan(demo=None, map_region=None) if s.number]
        ready = ServerReady(
            origin=f"https://{domain}",
            names=(),
            port=443,
            sign_in_as="admin",
            steps=len(steps),
            codes=_end_codes(ctx),
            cloud_folder=str(state.relative_to(ctx.product)),
        )
        ctx.report(Finished(end, ready=ready))
    else:
        print()
        for line in end:
            print(line)
    if not ctx.on_screen:
        # Under the screen it is said once the screen has gone (`main._cloud_on_the_screen`).
        from .main import _end_the_codes

        _end_the_codes(ctx)
    return 0


# ---- Enterprise: the cluster (ADR-114 Amendment 19) --------------------------------------------


def cluster_variables(answers: Answers) -> list[str]:
    cloud = answers.cloud
    for needed in ("region", "domain"):
        if not cloud.get(needed):
            raise CloudRefused(f"the answers give no cloud {needed}; a cluster needs one")
    if not answers.api_cidrs:
        raise CloudRefused(
            "the answers give no cloud api_cidrs: the addresses this machine and the other "
            "operators work from, the only ones the cluster's API will answer"
        )
    values: dict[str, str] = {
        "region": cloud["region"],
        "domain": cloud["domain"],
        "namespace": answers.cluster.get("namespace", "ospreyflow"),
        "admin_email": cloud.get("admin_email", ""),
        "api_cidrs": json.dumps(list(answers.api_cidrs)),
    }
    if cloud.get("size"):
        values["size"] = cloud["size"]
    return [f"-var={key}={value}" for key, value in values.items()]


def _check_cluster_answers(provider: str, answers: Answers) -> None:
    given = answers.cloud.get("provider")
    if given and given != provider:
        raise CloudRefused(
            f"the answers' cloud provider is {given}, but --cloud {provider} was given; "
            "they must agree"
        )
    if answers.external:
        raise CloudRefused(
            "with --cloud, OpenTofu makes the managed services and names them itself: take "
            "external: out of the answers (or leave out --cloud to install onto services of "
            "your own)"
        )
    made = sorted({"storage_class", "shared_storage_class"} & set(answers.cluster))
    if made:
        raise CloudRefused(
            f"with --cloud, OpenTofu makes the storage classes: take {', '.join(made)} out of "
            "cluster: in the answers"
        )


def _secret_commands(provider: str, outputs: dict[str, Any]) -> dict[str, tuple[str, list[str]]]:
    """Each environment variable the cluster install reads, with the secret it comes from and the
    command that reads that secret's value."""
    if provider == "aws":
        region = str(outputs["region"])

        def read(secret: str) -> list[str]:
            return ["aws", "secretsmanager", "get-secret-value", "--secret-id", secret,
                    "--region", region, "--query", "SecretString", "--output", "text"]  # fmt: skip

        names = {"OSPREY_POSTGRES_PASSWORD": "database_password_secret",
                 "VALKEY_PASSWORD": "valkey_token_secret"}  # fmt: skip
    else:

        def read(secret: str) -> list[str]:
            return ["az", "keyvault", "secret", "show", "--id", secret, "--query", "value",
                    "--output", "tsv"]  # fmt: skip

        names = {"OSPREY_POSTGRES_PASSWORD": "database_password_secret",
                 "VALKEY_PASSWORD": "valkey_token_secret",
                 "AZURE_STORAGE_KEY": "media_key_secret"}  # fmt: skip
    return {env: (str(outputs[key]), read(str(outputs[key]))) for env, key in names.items()}


def _read_secrets(ctx: _Context, provider: str, outputs: dict[str, Any]) -> dict[str, str]:
    values: dict[str, str] = {}
    for env, (secret, argv) in _secret_commands(provider, outputs).items():
        code, said = ctx.capture(argv)
        value = said.strip() if code == 0 else ""
        if value and provider == "aws" and env == "OSPREY_POSTGRES_PASSWORD":
            # RDS keeps its password as JSON: {"username": …, "password": …}.
            try:
                held = json.loads(value)
                value = str(held["password"]) if isinstance(held, dict) else ""
            except (ValueError, KeyError):
                value = ""
        if not value:
            raise CloudRefused(
                f"could not read {env}'s value from {secret}: check this machine's signed-in "
                "identity may read it, and run the install again (OpenTofu will change nothing)"
            )
        values[env] = value
    return values


def _kubeconfig_steps(provider: str, outputs: dict[str, Any], path: str) -> list[list[str]]:
    name = str(outputs["cluster_name"])
    if provider == "aws":
        return [["aws", "eks", "update-kubeconfig", "--name", name, "--region",
                 str(outputs["region"]), "--kubeconfig", path]]  # fmt: skip
    return [
        ["az", "aks", "get-credentials", "--name", name, "--resource-group",
         str(outputs["resource_group"]), "--file", path, "--overwrite-existing"],
        # AKS here has no local accounts: kubectl signs in as the operator's own Entra ID identity.
        ["kubelogin", "convert-kubeconfig", "-l", "azurecli", "--kubeconfig", path],
    ]  # fmt: skip


def build_enterprise(
    ctx: _Context, args: argparse.Namespace, answers: Answers, session: Session | None = None
) -> int:
    provider = str(args.cloud)
    _check_cluster_answers(provider, answers)
    variables = cluster_variables(answers)
    module = ctx.product / "deploy" / "opentofu" / "cluster" / provider
    if not module.is_dir():
        raise CloudRefused(f"this checkout has no OpenTofu module for {provider} ({module})")
    state = ctx.product / ".cloud" / f"enterprise-{provider}"
    state.mkdir(parents=True, exist_ok=True)
    os.chmod(state, 0o700)
    tofu_env = {"TF_DATA_DIR": str(state / ".terraform")}
    chdir = f"-chdir={module}"
    state_file = f"-state={state / 'terraform.tfstate'}"
    plan_file = str(state / "plan.bin")

    def tofu(name: str, *argv: str) -> None:
        try:
            ctx.step(name, ["tofu", chdir, *argv], env=tofu_env)
        except StepFailed as failed:
            if provider != "azure" or argv[0] == "init":
                raise
            # Azure answers a request from an address its rules do not name with a 403, which
            # OpenTofu prints as it is; say what it means here.
            raise _azure_refused(failed, "api_cidrs", answers.api_cidrs) from failed

    tofu("prepare OpenTofu", "init", "-input=false")
    tofu("plan the cluster", "plan", "-input=false", state_file, f"-out={plan_file}", *variables)
    if not _decided(ctx, args, session, chdir, plan_file, tofu_env, provider):
        if ctx.on_screen:
            _said_after(
                ctx, "Nothing was built. Run the install again to see the plan and build it."
            )
        else:
            print("Nothing was built. The plan is above; run the install again to build it.")
        return 0
    tofu("build the cluster", "apply", "-input=false", state_file, plan_file)
    code, said = ctx.capture(["tofu", chdir, "output", state_file, "-json"], env=tofu_env)
    if code != 0:
        raise CloudRefused("OpenTofu built the cluster but would not say what it built")
    outputs = {key: value["value"] for key, value in json.loads(said).items()}

    made = yaml.safe_load(str(outputs["install_answers"])) or {}
    answers = dataclasses.replace(
        answers,
        cluster={**answers.cluster, **{k: str(v) for k, v in made.get("cluster", {}).items()}},
        external=made.get("external", {}),
    )
    kubeconfig = str(state / "kubeconfig")
    for argv in _kubeconfig_steps(provider, outputs, kubeconfig):
        ctx.step("point the install at the cluster", argv)
    environ = {"KUBECONFIG": kubeconfig, **_read_secrets(ctx, provider, outputs)}

    from .main import _install_on_cluster

    _install_on_cluster(ctx, args, answers, env=environ)
    end = (
        f"OpenTofu's state is in {state}: keep it, privately — it is how the cluster is changed,",
        "and it holds secrets. kubectl reaches the cluster with KUBECONFIG=" + kubeconfig + ".",
    )
    if ctx.on_screen:
        from .progress import Finished

        namespace = answers.cluster.get("namespace", "ospreyflow")
        ctx.report(
            Finished(
                (
                    f"OspreyFlow is installed on the cluster, in the namespace {namespace}.",
                    "Point its names at the cluster's load balancer: the address and the",
                    "names are at the end of the install's log (kubectl get service proxy",
                    "says the address).",
                    *end,
                )
            )
        )
    else:
        for line in end:
            print(line)
    return 0
