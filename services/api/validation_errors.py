"""One app-wide answer for a request the validator refuses (0.7.6 item 018).

FastAPI's default 422 handler puts each error's `input` back into its JSON answer. A NaN or an
Infinity in a float field is refused by the validator, and then cannot be written back (`Out of
range float values are not JSON compliant`), so the answer was a 500. This handler keeps the
default's shape (`{"detail": [{"type", "loc", "msg", "input", "ctx"}…]}`) and writes a non-finite
number as its text (`"NaN"`, `"Infinity"`, `"-Infinity"`), wherever in the error it sits. Nothing
else about the answer changes.
"""

from __future__ import annotations

import math
from typing import Any

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def _as_text(value: Any) -> Any:
    """`value` with every non-finite float, at any depth, written as text."""
    if isinstance(value, float) and not math.isfinite(value):
        return "NaN" if math.isnan(value) else ("Infinity" if value > 0 else "-Infinity")
    if isinstance(value, dict):
        return {key: _as_text(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_as_text(item) for item in value]
    return value


async def request_validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    detail = _as_text(jsonable_encoder(exc.errors()))
    return JSONResponse(status_code=422, content={"detail": detail})
