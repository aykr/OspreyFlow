"""One pinned release fetched over HTTP for the install (R207).

The map fonts (`scripts.fetch_basemap_glyphs`) and planetiler (`scripts.fetch_planetiler`) both
download through here, so they give up alike (the review of 246b75b2a, S2 and S7):

- A server that does not answer is given up on after `DOWNLOAD_TIMEOUT_SECONDS`, at connecting and
  at each read (`urllib`'s own timeout, raised as `URLError` or `TimeoutError`).
- A download that keeps answering but never ends (a trickle, each read inside that timeout) is given
  up on at `DOWNLOAD_LIMIT_SECONDS` for the whole download: `DownloadTooSlow`.
- A download that ends before the length the server gave, or that the HTTP layer breaks off
  (`http.client.IncompleteRead` and the rest of `HTTPException`), is `DownloadBrokeOff`. It is never
  left to fail the release's checksum, which would say "not the release this version pins" of a
  file that only arrived in part.

Each script turns these into its exit code: 2 for a server not reached, not answering or too slow
(the install says so and goes on), 3 for a download that broke off (its own words; the install goes
on too).
"""

from __future__ import annotations

import http.client
import threading
import time
import urllib.request
from collections.abc import Callable
from pathlib import Path

#: How long a download waits for the network, at connecting and at each read.
DOWNLOAD_TIMEOUT_SECONDS = 60
#: How long a whole download may take, however steadily it answers: about 50 kB/s for planetiler's
#: 90 MB jar, the slowest a working link gives, and no longer, so a trickle never holds an install.
DOWNLOAD_LIMIT_SECONDS = 1800
#: `read1` returns what one read of the network gave, so the limit is checked as the bytes arrive.
_CHUNK = 1 << 16


class DownloadTooSlow(Exception):
    """The download was still going at the limit; what arrived is not kept."""


class DownloadBrokeOff(Exception):
    """The download ended before the whole release arrived; what arrived is not kept."""


def folders_to_make(folder: Path) -> list[Path]:
    """Every folder from `folder` up that is not there yet, outermost first: what a `mkdir` with
    parents would make."""
    missing = [f for f in (folder, *folder.parents) if not f.exists()]
    return missing[::-1]


def remove_made(made: list[Path]) -> None:
    """The folders a failed fetch made, innermost first, each only if it is empty now: one that was
    there before is not in `made`, and one holding anything the fetch did not write stays."""
    for folder in reversed(made):
        try:
            folder.rmdir()
        except OSError:
            pass


def fetch(url: str, target: Path, *, clock: Callable[[], float] = time.monotonic) -> Path:
    """`url` downloaded to `target`, whole; or this module's errors, or `urllib`'s own for a server
    not reached. The one limit bounds the whole fetch, the start of the reply and the name lookup
    included (neither is covered by a socket timeout), so the download runs in a worker the caller
    gives up on at the limit. The worker stops as soon as it next looks, never makes the file once
    given up on, and takes away what it wrote."""
    deadline = clock() + DOWNLOAD_LIMIT_SECONDS
    cancelled = threading.Event()
    outcome: dict[str, BaseException | None] = {}

    def work() -> None:
        try:
            _download(url, target, deadline, clock, cancelled)
            outcome["error"] = None
        except BaseException as error:  # noqa: BLE001 - handed to the caller to raise
            outcome["error"] = error

    worker = threading.Thread(target=work, daemon=True, name="pinned-download")
    worker.start()
    worker.join(timeout=max(0.0, deadline - clock()))
    if worker.is_alive() and "error" not in outcome:
        cancelled.set()
        minutes = DOWNLOAD_LIMIT_SECONDS / 60
        said = f"{minutes:g} minutes" if minutes >= 1 else f"{DOWNLOAD_LIMIT_SECONDS} seconds"
        raise DownloadTooSlow(f"it had not arrived whole after {said}")
    error = outcome.get("error")
    if error is not None:
        raise error
    return target


def _download(
    url: str,
    target: Path,
    deadline: float,
    clock: Callable[[], float],
    cancelled: threading.Event,
) -> None:
    received = 0
    length: str | None = None
    try:
        response = urllib.request.urlopen(url, timeout=DOWNLOAD_TIMEOUT_SECONDS)  # noqa: S310
        if cancelled.is_set():
            # Given up on while waiting for the reply: the caller may have cleaned up already, so
            # the file is never made again.
            response.close()
            return
        given_up = False
        with response, target.open("wb") as out:
            length = response.headers.get("Content-Length")
            while True:
                if cancelled.is_set():
                    given_up = True
                    break
                if clock() > deadline:
                    minutes = DOWNLOAD_LIMIT_SECONDS // 60
                    raise DownloadTooSlow(
                        f"it was still arriving after {minutes} minutes ({received} bytes)"
                    )
                try:
                    chunk = response.read1(_CHUNK)
                except TimeoutError:
                    raise  # the server stopped answering: said as not reached, not as broken off
                except OSError as reset:
                    # A reset part way through the body (the write to `out` is not in this try, so
                    # a full disk stays what it is).
                    raise DownloadBrokeOff(
                        f"the connection broke off after {received} bytes ({type(reset).__name__})"
                    ) from reset
                if not chunk:
                    break
                out.write(chunk)
                received += len(chunk)
        if given_up or cancelled.is_set():
            # The caller has given up: what arrived is taken away, not kept beside its failure.
            target.unlink(missing_ok=True)
            return
    except http.client.HTTPException as broke:
        raise DownloadBrokeOff(
            f"the connection broke off after {received} bytes ({type(broke).__name__})"
        ) from broke
    if length is not None and length.isdigit() and received != int(length):
        raise DownloadBrokeOff(f"the connection broke off: {received} of {length} bytes arrived")
