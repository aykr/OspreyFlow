"""The developer stack's model gateway key, generated and never committed (pen test PT 027, K-05).

    python -m scripts.dev_gateway_key        # from OspreyFlow_Core, before `make dev-up`

Writes a line giving `LITELLM_API_KEY` a key minted here into `deploy/compose/.env`, which is
gitignored, written `600`, and read by Compose for `deploy/compose/dev.yaml` (the gateway's
`LITELLM_MASTER_KEY` is `${LITELLM_API_KEY:?…}`, so `make dev-up` stops without it). The Conduit
and the model suites read the same name, so a developer gives them the key with
`set -a; . deploy/compose/.env; set +a`.

Minted once and then kept, as a deployment's own is by `harness.apply.keep_existing_secrets`; a file
holding a retired, once-committed key (`harness.gateway_key`) is given a new one. Standard library
only, so it runs before any environment is set up. The key is never printed: what is said is which
of the three happened.
"""

from __future__ import annotations

import secrets
import sys
from pathlib import Path

from harness.atomic import replace_whole
from harness.gateway_key import is_retired

#: The file Compose reads beside `dev.yaml` (its project folder).
ENV_FILE = Path(__file__).resolve().parents[1] / "deploy" / "compose" / ".env"
#: One name for the gateway's key and the Conduit's (`adapters/model_litellm/client.py`).
NAME = "LITELLM_API_KEY"


def ensure(path: Path = ENV_FILE) -> str:
    """The key in `path`, minted if it holds none or a retired one; every other line kept. Returns
    what happened, in words, never the key."""
    lines = path.read_text(encoding="utf-8").splitlines() if path.is_file() else []
    held = next((line.partition("=")[2] for line in lines if line.startswith(f"{NAME}=")), "")
    if held and not is_retired(held):
        path.chmod(0o600)
        return f"the developer gateway's key is kept in {path}"
    minted = f"{NAME}=sk-{secrets.token_urlsafe(32)}"
    kept = [line for line in lines if not line.startswith(f"{NAME}=")]
    replace_whole(path, ("\n".join([*kept, minted]) + "\n").encode("utf-8"), mode=0o600)
    if held:
        return f"the developer gateway's key in {path} was a retired, published one: a new one made"
    return f"the developer gateway's key is made in {path}"


def main() -> int:
    print(ensure())
    return 0


if __name__ == "__main__":
    sys.exit(main())
