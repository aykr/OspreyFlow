/**
 * Load data › Runs and schedules › Releases, on the GOV.UK tree (sol2 001; the frozen prototype's `R.releases`; FUNCTIONS row
 * `studio-releases`). The prototype draws a list of releases (name, made, where it is). **No route lists past releases**: the
 * Conduit can export a release as files and import one, and keeps no record of those it made (`GET /v1/datasets/{d}/release` is the
 * export itself). So the page says that, in words, and sends the person to Publish and export, where the export and import now are
 * (they were on this page until sol2 001). It never draws an invented row (rule 2). The list waits on a route (for 0.7.6, the
 * owner's word).
 *
 * Nothing is read from the Conduit by this page beyond the frame's own reads, as the person, and each of those is authorised there
 * (rules 3 and 4); the page offers no write.
 */
import type { Request, Response } from "express";

import type { PageModule } from "./pages.js";
import { PUBLISH_EXPORT_PATH, context, loadFrame, one } from "./studio.js";
import { RELEASES_LIST_WORDS } from "./views/releasesWords.js";

const PATH = "/studio/releases";

async function releasesGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, { path: PATH, place: "releases", dataset: one(req.query["dataset"]) });
  if (frame === "sent") return;
  const publish = frame.datasetId === null ? null : PUBLISH_EXPORT_PATH + "?" + new URLSearchParams({ dataset: frame.datasetId }).toString();
  res.render("studio/releases", context(req, frame, { title: RELEASES_LIST_WORDS.title, rl: { publish }, rlw: RELEASES_LIST_WORDS }));
}

export const studioReleases: PageModule = {
  id: "studio-releases",
  path: PATH,
  methods: ["GET"],
  trees: ["govuk"],
  place: { area: "studio", id: "releases" },
  handler: releasesGet,
};
