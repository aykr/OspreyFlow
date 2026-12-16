/**
 * Not the demo walkthrough panel (`walkthrough.ts`): this is the demo guide's written walkthrough.
 *
 * The Prison Intelligence walkthrough, in the product (the owner's documentation order, 13 December 2026; scenario WK):
 *
 *   GET  /help/walkthrough                 the walkthrough, part by part, each part and step at its own anchor
 *   GET  /help/walkthrough/picture?name=<name>.png   one of its annotated pictures
 *
 * One source: `DEMO_GUIDE.md` part 1, which `python -m tools.walkthrough_html --write` (the build tools) makes into
 * `views/guides/walkthrough.html`; this page shows that file as it is and writes none of its words. Its pictures are
 * `docs/images/walkthrough/`, copied beside the compiled service by `apps/pages/scripts/build.mjs`.
 *
 * Behind the session as every page is (an unsigned request is sent to sign-in), and like Help it names no right, makes no call
 * to the Conduit, reads nothing about a person and writes nothing: GET is the only method either route answers. A picture's
 * name is checked against one pattern before the disk is touched, and a name that is not a picture there is an unknown asset.
 */
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

import type { Request, Response } from "express";

import { assetNotFound } from "./assets.js";
import type { PageModule } from "./pages.js";
import { GUIDE_WALKTHROUGH_WORDS } from "./views/guideWalkthroughWords.js";

export const GUIDE_WALKTHROUGH_PATH = "/help/walkthrough";
const PICTURE = /^[a-z0-9][a-z0-9-]{0,80}\.png$/;
const PART = /<h2 id="(walkthrough-part-\d+)">([\s\S]*?)<\/h2>/g;

/** The fragment, read once: beside the compiled module (`dist/views`) or the source (`apps/pages/views`). */
let fragment: string | undefined;
function walkthroughHtml(): string {
  fragment ??= readFileSync(new URL("../views/guides/walkthrough.html", import.meta.url), "utf8");
  return fragment;
}

/** The parts, for the page's contents: each part's anchor and its words, as the fragment heads them. */
export function partsOf(html: string): { id: string; html: string }[] {
  return [...html.matchAll(PART)].map((m) => ({ id: m[1] as string, html: m[2] as string }));
}

/** The pictures' folder: the built service's copy, else the repository's (a test, or the service run from its source). */
function picturesFolder(): string | undefined {
  const here = fileURLToPath(new URL(".", import.meta.url));
  return [join(here, "..", "walkthrough", "images"), join(here, "..", "..", "..", "docs", "images", "walkthrough")].find((f) => existsSync(f));
}

function guideWalkthroughGet(_req: Request, res: Response): void {
  const body = walkthroughHtml();
  res.render("guide-walkthrough", { title: GUIDE_WALKTHROUGH_WORDS.title, page: "help-walkthrough", words: GUIDE_WALKTHROUGH_WORDS, parts: partsOf(body), body });
}

function pictureGet(req: Request, res: Response): void {
  const name = typeof req.query["name"] === "string" ? req.query["name"] : "";
  const folder = picturesFolder();
  if (!PICTURE.test(name) || folder === undefined) {
    assetNotFound(res);
    return;
  }
  let root: string;
  let real: string;
  try {
    root = realpathSync(folder);
    real = realpathSync(join(root, name));
  } catch {
    assetNotFound(res);
    return;
  }
  if (!real.startsWith(root + sep) || !statSync(real).isFile()) {
    assetNotFound(res);
    return;
  }
  res.sendFile(real.slice(root.length + 1), { root, dotfiles: "deny", headers: { "Content-Type": "image/png", "Cache-Control": "no-cache" } }, (error) => {
    if (error && !res.headersSent) assetNotFound(res);
  });
}

export const guideWalkthrough: PageModule = {
  id: "help-walkthrough",
  path: GUIDE_WALKTHROUGH_PATH,
  methods: ["GET"],
  trees: ["govuk"],
  handler: guideWalkthroughGet,
};

export const guideWalkthroughPictures: PageModule = {
  id: "help-walkthrough-pictures",
  path: `${GUIDE_WALKTHROUGH_PATH}/picture`,
  methods: ["GET"],
  trees: ["govuk"],
  handler: pictureGet,
};
