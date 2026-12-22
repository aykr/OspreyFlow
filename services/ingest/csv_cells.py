"""A CSV cell a spreadsheet never reads as a formula (005 B5-5; P-04's guard, OWASP's rule), for
every CSV the Conduit writes that carries text from case data: the report feed's and a dataset
release's reference-list rows.

`guard` writes a text cell beginning `=`, `+`, `-`, `@`, a tab or a carriage return behind a `'`.
Where the CSV is read back by us (a release's rows, at import), `unguard` takes it off again, so
every value comes back exactly: a cell that itself began with `'` before one of those characters,
or before another `'`, is written with one more `'`, and `unguard` takes off just one. Numbers are
never passed here: a number is a number.
"""

from __future__ import annotations

#: The characters that make a spreadsheet read a cell as a formula (OWASP: CSV injection).
FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")
_QUOTE = "'"


def _needs_quote(value: str) -> bool:
    if value.startswith(FORMULA_STARTS):
        return True
    # One already beginning with the quote before a formula character or another quote gets one
    # more, so `unguard` is exact.
    return len(value) > 1 and value[0] == _QUOTE and value[1] in (*FORMULA_STARTS, _QUOTE)


def guard(value: str) -> str:
    """The cell as written: behind a `'` when a spreadsheet would read it as a formula."""
    return f"{_QUOTE}{value}" if _needs_quote(value) else value


def unguard(value: str) -> str:
    """The cell as it was before `guard`: exactly one `'` taken off where `guard` put one."""
    if (
        len(value) > 1
        and value[0] == _QUOTE
        and (value[1:].startswith(FORMULA_STARTS) or value[1] == _QUOTE)
    ):
        return value[1:]
    return value
