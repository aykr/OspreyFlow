"""The deployment's reporting component (`06_DECISIONS.md` ADR-111 Amendment 2): `report-sync`, a
container of its own with its own memory limit, off by default (`reporting:` in `osprey.yaml`). Kept
apart from `render.py` so each piece — the compose stanza, the non-secret settings and the
apply-time secrets — is a pure function with its own tests.

`report-sync` runs the Conduit's own image with another command — the same code, not a second copy.
Superset, which read the mart it fills, left the product in 0.7.6 (ADR-156).
"""

from __future__ import annotations

import secrets

from schemas.deployment import OspreyConfig


def reporting_services(config: OspreyConfig, *, api_image: str) -> dict[str, object]:
    """The compose stanza for the report sync, when `osprey.yaml` switches it on: it runs the
    Conduit's own image, `api_image`."""
    reporting = config.reporting
    services: dict[str, object] = {}
    if reporting.sync:
        services["report-sync"] = {
            "restart": "unless-stopped",
            "image": api_image,
            # The image's own entrypoint is the Conduit's uvicorn, and its healthcheck the
            # Conduit's `/healthz`: both replaced, or the sync never starts nor turns healthy.
            "entrypoint": ["python", "-m", "services.report_sync"],
            "healthcheck": {
                "test": ["CMD", "python", "-m", "services.report_sync", "--health"],
                "interval": "30s",
                "timeout": "5s",
                "retries": 3,
                "start_period": "60s",
            },
            "env_file": ["deployment.env"],
            "mem_limit": reporting.sync_memory,
            "depends_on": {
                name: {"condition": "service_healthy"}
                for name in ("api", "postgres", "valkey", "keycloak")
            },
        }
    return services


def reporting_env(config: OspreyConfig, *, realm: str = "osprey") -> list[str]:
    """The settings the reporting components read that are not secrets."""
    reporting = config.reporting
    lines: list[str] = []
    if not reporting.sync:
        return lines
    lines += ["", "# Reporting (ADR-111 Amendment 2): the mart's reader; the report sync.",
              "REPORT_MART_READER=osprey_reports_reader"]  # fmt: skip
    if reporting.sync:
        lines += [
            f"REPORT_SYNC_TOKEN_URL=http://keycloak:8080/realms/{realm}"
            "/protocol/openid-connect/token",
            "REPORT_SYNC_CONDUIT_URL=http://api:8000",
            f"REPORT_SYNC_INTERVAL_SECONDS={reporting.sync_interval_seconds}",
        ]
    return lines


def reporting_secrets(config: OspreyConfig) -> str:
    """Minted at apply time, only for the component switched on — never derived from the
    repository, never printed. A dashboard's own secret is not here: it is registered in the Admin
    area and added to `REPORT_SYNC_DASHBOARDS` by whoever registered it."""
    reporting = config.reporting
    lines: list[str] = []
    if reporting.sync:
        lines.append(f"REPORT_MART_READER_PASSWORD={secrets.token_urlsafe(24)}")
        lines.append("REPORT_SYNC_DASHBOARDS=[]")
    return "".join(f"{line}\n" for line in lines)
