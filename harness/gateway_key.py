"""The model gateway keys that were once committed, known by digest alone (pen test PT 027, K-05).

The list itself is `conduit_common.retired_gateway_keys`' (in `packages/`, so the api image, which
has no `harness/`, can ask it at its
start: 0.7.6 item 0.3); this module is the harness's name for it. Standard library only, so
`scripts/dev_gateway_key.py` runs before any
environment is set up.
"""

from __future__ import annotations

import hashlib

from conduit_common.retired_gateway_keys import RETIRED_GATEWAY_MASTER_SHA256

__all__ = ["RETIRED_GATEWAY_MASTER_SHA256", "is_retired"]


def is_retired(value: str) -> bool:
    """Whether `value` is a gateway key that was once committed."""
    return hashlib.sha256(value.encode()).hexdigest() in RETIRED_GATEWAY_MASTER_SHA256
