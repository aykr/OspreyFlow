/**
 * Load data › Runs and schedules › Releases, on the GOV.UK tree (sol2 001; the frozen prototype's `R.releases`; FUNCTIONS row
 * `studio-releases`; 0.7.6 item 8.15p, scenario RR). The dataset's releases, exported and imported, newest first, as
 * `GET /v1/datasets/{d}/releases` answers the person (0.7.6 item 8.15): under `edit_target_model`, and kept by the release ledger's
 * own query to the dataset and to the releases whose marking the reader is cleared for (rule 3); whether any was left out is a yes or
 * no, said in words, never a count (rule 7). The export and import stay on Publish and export, which the page links to.
 *
 * The page reads that one route, as the person; a refusal is one sentence (never the route's words), a failure says so and is never
 * drawn as "none" (rule 2), and an answer the page cannot read is a failure too. The page offers no write. Where it is (the
 * prototype's Live and Test tags) is not kept by any route: the list says where each release came from instead (proposed, 8.15p).
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { PUBLISH_EXPORT_PATH, context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { RELEASES_LIST_WORDS, readReleases } from "./views/releasesWords.js";
import { whenInWords } from "./views/runsWords.js";
import { refusalWords } from "./views/studioWords.js";

const PATH = "/studio/releases";

interface RowView {
  release: string;
  direction: string;
  made: string;
  model: string;
  pipelines: string[];
  origin: string;
}

interface ListView {
  kind: "list" | "refused" | "unreadable";
  rows: RowView[];
  /** Hand-off 058 part 1 (D-052; v9's Releases): Promote on the newest exported release, the existing export of that name and version. */
  promote: { text: string; href: string } | null;
  withheld: string | null;
  problem: string | null;
}

/** The export's rights (Publish and export's own: `EXPORT_NEEDS`), as the page reads them (D-229: hidden without them; unread, offered). */
const EXPORT_NEEDS = ["edit_target_model", "publish_pipelines"] as const;

/** Promote on the newest release this install exported, wired to the existing export of its name and version (D-052). */
function promoteOf(frame: Frame, datasetId: string, rows: readonly { direction: string; name: string; version: string }[]): ListView["promote"] {
  if (frame.rights !== null && !EXPORT_NEEDS.every((r) => frame.rights?.has(r))) return null;
  const newest = rows.find((r) => r.direction === "exported");
  if (newest === undefined) return null;
  const query = new URLSearchParams({ dataset: datasetId, name: newest.name, version: newest.version, export: "1" }).toString();
  return { text: RELEASES_LIST_WORDS.promoteButton(newest.name, newest.version), href: `${PUBLISH_EXPORT_PATH}?${query}` };
}

async function readList(frame: Frame, datasetId: string): Promise<{ view: ListView; status: number }> {
  const W = RELEASES_LIST_WORDS;
  const unreadable = { view: { kind: "unreadable" as const, rows: [], promote: null, withheld: null, problem: W.unreadable }, status: 502 };
  if (frame.conduit === undefined) return unreadable;
  let reply;
  try {
    reply = await frame.conduit({ path: v1("datasets", datasetId, "releases") });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return unreadable;
    throw error;
  }
  if (reply.status >= 400 && reply.status < 500) {
    // The right's 403 and the dataset's 404 alike: one sentence, never the route's own words (rule 3).
    return { view: { kind: "refused", rows: [], promote: null, withheld: null, problem: refusalWords(reply.status, undefined, W.readWhat) }, status: reply.status };
  }
  const read = reply.status === 200 ? readReleases(reply.json) : undefined;
  if (read === undefined) return unreadable;
  return {
    view: {
      kind: "list",
      rows: read.rows.map((r) => ({
        release: W.release(r.name, r.version),
        direction: W.direction[r.direction] ?? r.direction,
        made: W.made(whenInWords(r.recorded_at), r.recorded_by),
        model: r.model_version === null ? W.notRecorded : W.modelVersion(r.model_version),
        pipelines: r.pipelines.length === 0 ? [W.noPipeline] : r.pipelines.map((p) => W.pipeline(p.label, p.version)),
        origin: r.origin,
      })),
      promote: promoteOf(frame, datasetId, read.rows),
      withheld: read.withheld ? W.withheld : null,
      problem: null,
    },
    status: 200,
  };
}

async function releasesGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, { path: PATH, place: "releases", dataset: one(req.query["dataset"]) });
  if (frame === "sent") return;
  if (frame.datasetId === null) {
    res.render("studio/releases", context(req, frame, { title: RELEASES_LIST_WORDS.title, rl: { publish: null, list: null }, rlw: RELEASES_LIST_WORDS }));
    return;
  }
  const query = new URLSearchParams({ dataset: frame.datasetId }).toString();
  const { view, status } = await readList(frame, frame.datasetId);
  res
    .status(status)
    .render("studio/releases", context(req, frame, { title: RELEASES_LIST_WORDS.title, rl: { publish: `${PUBLISH_EXPORT_PATH}?${query}`, readAgain: `${PATH}?${query}`, list: view }, rlw: RELEASES_LIST_WORDS }));
}

export const studioReleases: PageModule = {
  id: "studio-releases",
  path: PATH,
  methods: ["GET"],
  trees: ["govuk"],
  place: { area: "studio", id: "releases" },
  handler: releasesGet,
};
