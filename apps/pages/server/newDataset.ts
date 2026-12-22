/**
 * Load data › New dataset, on the GOV.UK tree (adviser hand-off 061, U-01; seat 3's U01_finding.md). The Conduit's side is complete:
 * `POST /v1/datasets` (`create_dataset_route`), under `edit_pipelines`, body `{name, unit?}`, audited, refused in words for a unit not
 * on the declared list (R89), for a person in several units who names none (`unit_to_choose`), and for a unit not theirs
 * (`unit_not_yours`). This page is its form: the dataset's name and, for a person in more than one unit, which of their units it is for
 * (by display name, D-208), posted with the anti-forgery token, then the new dataset opened. The frozen prototype draws no such screen
 * (its help says only that datasets are made in Load data, for a unit of the maker's): minimal, and an addition for the owner.
 *
 *   GET  /studio/new-dataset[?dataset=<the one open>]   the form; a person known not to hold edit_pipelines is told so, with no form
 *   POST /studio/new-dataset                             `POST /v1/datasets` once, as the person; 303 to the new dataset; a refusal in the
 *                                                        Conduit's own words (its `message`), the form drawn again with what was typed
 *
 * Words, not access control: the route refuses all the same (rule 3). A name left empty is said before anything is sent.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { NEW_DATASET_PATH, context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { unitNamesFor } from "./unitNames.js";
import { NEW_DATASET_WORDS } from "./views/newDatasetWords.js";
import { refusalWords } from "./views/studioWords.js";

const W = NEW_DATASET_WORDS;
const NAME_MOST = 200;

interface FormView {
  kind: "form" | "refused";
  name: string;
  /** The person's units as radios, when there is more than one to choose from; empty when the Conduit chooses the one. */
  units: { value: string; text: string; checked: boolean }[];
  problem: { text: string; field: "name" | "unit" | null } | null;
  cancel: string;
}

function cancelOf(frame: Frame): string {
  return frame.datasetId === null ? "/studio" : `/studio?${new URLSearchParams({ dataset: frame.datasetId }).toString()}`;
}

async function unitsOf(frame: Frame, chosen: string | undefined): Promise<FormView["units"]> {
  const units = frame.orgUnits ?? [];
  if (units.length < 2) return [];
  const names = await unitNamesFor(frame.conduit, units);
  return units.map((u) => ({ value: u, text: names.shown(u) ?? u, checked: u === chosen }));
}

async function draw(req: Request, res: Response, frame: Frame, over: Partial<FormView> = {}, status = 200): Promise<void> {
  const refused = frame.rights !== null && !frame.rights.has("edit_pipelines");
  const view: FormView = {
    kind: refused ? "refused" : "form",
    name: over.name ?? "",
    units: refused ? [] : over.units ?? (await unitsOf(frame, undefined)),
    problem: refused ? null : over.problem ?? null,
    cancel: cancelOf(frame),
  };
  res.status(refused ? 403 : status).render(
    "studio/new-dataset",
    context(req, frame, { title: W.title, nd: view, ndw: W, refusal: refused ? W.needsRight : null, withoutDataset: true }),
  );
}

async function newDatasetGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, { path: NEW_DATASET_PATH, place: "frame", dataset: one(req.query["dataset"]) });
  if (frame === "sent") return;
  await draw(req, res, frame);
}

/** The Conduit's own words for a refusal (`detail.message`, as `create_dataset_route` words each), or the page's for any other. */
function saidOf(reply: { status: number; json?: unknown } | undefined): { text: string; field: "name" | "unit" | null } {
  const detail = (reply?.json as { detail?: unknown } | undefined)?.detail;
  if (detail !== null && typeof detail === "object" && !Array.isArray(detail)) {
    const { error, message } = detail as { error?: unknown; message?: unknown };
    if (typeof message === "string" && message.trim() !== "") return { text: message, field: error === "unit_to_choose" || error === "unit_not_yours" ? "unit" : null };
  }
  if (reply === undefined || reply.status >= 500) return { text: refusalWords(502, undefined, W.doing), field: null };
  return { text: refusalWords(reply.status, reply.json, W.doing), field: null };
}

async function newDatasetPost(req: Request, res: Response): Promise<void> {
  const body = (typeof req.body === "object" && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const frame = await loadFrame(req, res, { path: NEW_DATASET_PATH, place: "frame", dataset: typeof body["dataset"] === "string" ? body["dataset"] : undefined, withoutDataset: true });
  if (frame === "sent") return;
  const name = typeof body["name"] === "string" ? body["name"].trim() : "";
  const unit = typeof body["unit"] === "string" && body["unit"] !== "" ? body["unit"] : undefined;
  const units = await unitsOf(frame, unit);
  if (name === "") return draw(req, res, frame, { name, units, problem: { text: W.nameEmpty, field: "name" } }, 422);
  if (name.length > NAME_MOST) return draw(req, res, frame, { name, units, problem: { text: W.nameTooLong(NAME_MOST), field: "name" } }, 422);
  if (frame.conduit === undefined) return draw(req, res, frame, { name, units, problem: saidOf(undefined) }, 502);
  let reply: { status: number; json?: unknown } | undefined;
  try {
    reply = await (frame.conduit as Conduit)({ method: "POST", path: v1("datasets"), json: unit === undefined ? { name } : { name, unit } });
  } catch (error) {
    if (!(error instanceof ConduitUnreachable)) throw error;
  }
  const made = reply?.status === 201 ? (reply.json as { id?: unknown } | undefined)?.id : undefined;
  if (typeof made === "string" && made !== "") {
    res.redirect(303, `/studio?${new URLSearchParams({ dataset: made }).toString()}`);
    return;
  }
  return draw(req, res, frame, { name, units, problem: saidOf(reply) }, reply === undefined || reply.status >= 500 ? 502 : reply.status === 201 ? 502 : reply.status);
}

export const newDataset: PageModule = {
  id: "studio-new-dataset",
  path: NEW_DATASET_PATH,
  methods: ["GET", "POST"],
  trees: ["govuk"],
  handler: async (req, res) => {
    if (req.method === "POST") await newDatasetPost(req, res);
    else await newDatasetGet(req, res);
  },
};
