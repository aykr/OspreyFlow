"""The managed PostgreSQL's connections on the cloud-platform profile: the least it must allow and
what its RDS parameter group sets (R1 on kind, finding 15; the owner's decisions of 13 November
2026). Read by the Terraform (`terraform.py`) and the install runbook (`runbooks.py`);
`tests/harness/test_cloud_platform_poc.py` counts the least a second time, so a term dropped here is
red."""

from __future__ import annotations

#: The Conduit's figures are ADR-114 Amendment 43's (`harness.profiles`, where a running Conduit's
#: own pools hold them; `test_cloud_platform_poc.py` holds these equal to them): one Conduit's pools
#: at their `max_size`, and the one connection each running load holds outside them.
CONDUIT_POOL_CEILING = 245
RUNNING_LOADS_ALLOWED = 15
GATEWAY_POOL_MAX = 10
OPERATOR_RESERVE = 20
#: The report sync's copies (its mart pool of 4, doubled by an upgrade's overlap), counted here
#: until it left in 0.7.7 (item 8.3; D-372, D-380), as Superset's were until 0.7.6 (ADR-156).
#: Without them every shape's least is the same; the parameter group's figure below is unchanged.
#: What the RDS parameter group sets in every shape (the owner's figure, 13 November 2026): above
#: each shape's least, with room for what it does not count (a third Conduit while a pod is
#: rescheduled, a slow drain).
POSTGRES_MAX_CONNECTIONS = 1000


def least_connections() -> int:
    """The least the managed PostgreSQL must allow, 810 in every shape: two Conduits (an update's
    old and new) and the worker opening the same stores, the gateway, and an operator's reserve."""
    return (
        3 * (CONDUIT_POOL_CEILING + RUNNING_LOADS_ALLOWED)
        + GATEWAY_POOL_MAX
        + OPERATOR_RESERVE
    )
