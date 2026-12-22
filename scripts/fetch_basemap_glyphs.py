"""The map's place-name glyphs, kept with the basemap — the part of the tier-1 local basemap
`scripts/build_local_basemap.py` does not build (`spec/02_GLASS_FRONTEND.md` §3.4).

The bundled MapLibre style asks the Glass's origin for `/fonts/{fontstack}/{range}.pbf`; the
workspace's nginx serves them from the tiles folder's `fonts/`, mounted read-only by the renderer
(`harness/render.py`, `GLYPHS_CONTAINER_PATH`). Without them the Glass draws the map unlabelled
(`glyphsServed`). Found 9 October 2026, when every map in the deck had no names on it.

The glyphs come from the OpenMapTiles fonts release, pinned by version and SHA-256, and only the
fonts the style names are installed. Noto Sans is under the SIL Open Font License 1.1 (the licence
register, `spec/00_ARCHITECTURE.md`). Self-hosted, never a CDN: the deployment serves them itself.

    python -m scripts.fetch_basemap_glyphs --tiles-root ../OspreyFlow_Data/basemap
    python -m scripts.fetch_basemap_glyphs --tiles-root <dir> --from-zip <downloaded v2.0.zip>
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
import tempfile
import urllib.error
import zipfile
from pathlib import Path, PurePosixPath

from scripts import pinned_download
from scripts.pinned_download import DownloadBrokeOff, DownloadTooSlow

#: The OpenMapTiles fonts release, pinned. Checked when installed; a different file is refused.
RELEASE_URL = "https://github.com/openmaptiles/fonts/releases/download/v2.0/v2.0.zip"
RELEASE_SHA256 = "3a7a6c2dcd940a840aa6ffac8f39758252a667a0b329945b071fb44bf00e7f47"

#: The fonts the bundled style names in its `text-font` (`apps/workspace/src/map/style.ts`).
STYLE_FONTS: tuple[str, ...] = ("Noto Sans Regular",)


class GlyphFetchError(Exception):
    """The glyphs could not be installed; nothing was written."""


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def install_glyphs(
    archive: Path, tiles_root: Path, *, expected_sha256: str = RELEASE_SHA256
) -> int:
    """Install the style's fonts from `archive` into `<tiles_root>/fonts`; the number of glyph
    files installed. The archive's checksum is checked first, each member must lie inside its
    font's folder, and the fonts are written beside the destination and moved into place only
    when complete, so a refused or broken release leaves nothing behind."""
    if _sha256(archive) != expected_sha256:
        raise GlyphFetchError(f"{archive.name}: checksum does not match the pinned release")
    with zipfile.ZipFile(archive) as zf:
        members = {
            font: [
                name
                for name in zf.namelist()
                if PurePosixPath(name).parts[:1] == (font,)
                and len(PurePosixPath(name).parts) == 2
                and name.endswith(".pbf")
            ]
            for font in STYLE_FONTS
        }
        missing = [font for font, names in members.items() if not names]
        if missing:
            raise GlyphFetchError(f"the release has no glyphs for {', '.join(missing)}")
        destination = tiles_root / "fonts"
        # The folders this makes, so a write that fails after the checksum (a full disk) takes them
        # away again: the tiles folder is left as it was (the review of 246b75b2a, S7).
        made = pinned_download.folders_to_make(destination)
        tiles_root.mkdir(parents=True, exist_ok=True)
        staging = Path(tempfile.mkdtemp(prefix=".fonts-", dir=tiles_root))
        try:
            installed = 0
            for font, names in members.items():
                (staging / font).mkdir()
                for name in names:
                    target = staging / font / PurePosixPath(name).name
                    target.write_bytes(zf.read(name))
                    installed += 1
            destination.mkdir(exist_ok=True)
            _swap_in(staging, destination)
        except BaseException:
            # Staging first (keeping old fonts that could not be put back), then the folders this
            # made, which are taken away only once empty.
            _clear_all_but_the_old(staging)
            pinned_download.remove_made(made)
            raise
        else:
            # The old fonts were replaced: the ones moved aside go with the staging folder.
            shutil.rmtree(staging, ignore_errors=True)
    return installed


def _clear_all_but_the_old(staging: Path) -> None:
    """After a failed update: the staging folder taken away, except old fonts moved aside that could
    not be put back (`OldFontsKept` names where), which are never deleted."""
    aside = staging / ".old"
    if aside.is_dir() and any(aside.iterdir()):
        for child in staging.iterdir():
            if child.name != ".old":
                shutil.rmtree(child, ignore_errors=True)
        return
    shutil.rmtree(staging, ignore_errors=True)


class OldFontsKept(OSError):
    """A font update failed and some old fonts could not be moved back: they are kept, never
    deleted, in the folder this names."""


def _swap_in(staging: Path, destination: Path) -> None:
    """Each new font moved into `destination`, the font it replaces moved aside first (into the
    staging folder, which is removed after), so the update is all or nothing: if any move fails,
    the new fonts already in are taken out and every old one is put back, and the error goes on."""
    aside = staging / ".old"
    aside.mkdir()
    moved_aside: list[str] = []
    placed: list[str] = []
    try:
        for font in STYLE_FONTS:
            if (destination / font).exists():
                (destination / font).rename(aside / font)
                moved_aside.append(font)
            (staging / font).rename(destination / font)
            placed.append(font)
    except BaseException as failed:
        for font in reversed(placed):
            shutil.rmtree(destination / font, ignore_errors=True)
        not_back: list[str] = []
        for font in reversed(moved_aside):
            try:
                (aside / font).rename(destination / font)
            except OSError:
                not_back.append(font)
        if not_back:
            raise OldFontsKept(
                f"the font update failed ({failed}), and the old fonts "
                f"{', '.join(sorted(not_back))} could not be moved back into {destination}: they "
                f"are kept, whole, in {aside}. "
                "Move them back yourself, then fetch the fonts again."
            ) from failed
        raise


def download_release(directory: Path) -> Path:
    """The pinned release, downloaded into `directory`."""
    return pinned_download.fetch(RELEASE_URL, directory / "openmaptiles-fonts-v2.0.zip")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--tiles-root",
        type=Path,
        required=True,
        help="the deployment's tiles folder (components.storage.tiles)",
    )
    parser.add_argument("--from-zip", type=Path, help="a release zip already downloaded")
    args = parser.parse_args(argv)
    # The exit code is the install's to read (R207): 0 fetched, 1 refused (the whole release arrived
    # and is not the pinned one), 2 the download could not be reached, did not answer, or was too
    # slow (an offline or slow install), 3 the download broke off before it was whole, 4 an update
    # failed and old fonts that could not be put back are kept aside (its words name where).
    # Nothing is written but on 0 (`scripts.pinned_download`; the review of 246b75b2a, S2 and S7).
    try:
        with tempfile.TemporaryDirectory() as tmp:
            archive = args.from_zip or download_release(Path(tmp))
            count = install_glyphs(archive, args.tiles_root, expected_sha256=RELEASE_SHA256)
    except GlyphFetchError as refused:
        print(f"refused: {refused}. Nothing was written.", file=sys.stderr)
        return 1
    except DownloadTooSlow as slow:
        print(
            f"the map fonts were too slow to download: {slow}. Nothing was written.",
            file=sys.stderr,
        )
        return 2
    except DownloadBrokeOff as broke:
        print(
            f"the map fonts' download broke off before it was whole: {broke}. Nothing was written.",
            file=sys.stderr,
        )
        return 3
    except urllib.error.URLError as unreachable:
        print(f"the map fonts could not be reached ({unreachable.reason}).", file=sys.stderr)
        return 2
    except TimeoutError:
        print(
            f"the map fonts could not be reached (the server did not answer within "
            f"{pinned_download.DOWNLOAD_TIMEOUT_SECONDS} seconds).",
            file=sys.stderr,
        )
        return 2
    except OldFontsKept as kept:
        # On standard output: the install reads only that (`subprocess_capture`), and must pass
        # these words on, since they name the folder the person must move the fonts back from.
        print(f"the map fonts were not updated: {kept}")
        return 4
    except OSError as failed:
        print(f"the map fonts could not be fetched or written ({failed}).", file=sys.stderr)
        return 2
    print(f"installed {count} glyph files into {args.tiles_root / 'fonts'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
