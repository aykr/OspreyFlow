"""The model gateway keys that were once committed, known by digest alone (pen test PT 027, K-05;
0.7.6 item 0.3).

Standard library only, and in `packages/`, which every image carries: the Conduit's and the
worker's start ask it
(`adapters.model_litellm.client.refuse_a_retired_key`) in the api image, which has no `harness/`,
and the harness (the install, the
developer stack's `scripts/dev_gateway_key.py`) imports it through `harness.gateway_key`, never the
other way round (INT's `0.3_red.md`).
"""

from __future__ import annotations

import hashlib

#: The SHA-256 of each gateway master key that was ever committed to the repository (the developer
#: stack's fixed key, which v0.4.x
#: renders also used), never the key itself. Such a key is public:
#: `harness.apply.keep_existing_secrets` does not keep one (K-05),
#: `scripts.dev_gateway_key` replaces one, and a start with one is refused.
#: `test_no_committed_gateway_key.py` fails if one is
#: committed again.
RETIRED_GATEWAY_MASTER_SHA256 = frozenset(
    {
        "6b722b2dfa6a92a776bf4661b8ca2286626474f1dc2783864ddd3dc46baf702b",
    }
)


def is_retired(value: str) -> bool:
    """Whether `value` is a gateway key that was once committed."""
    return hashlib.sha256(value.encode()).hexdigest() in RETIRED_GATEWAY_MASTER_SHA256
