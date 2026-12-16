/**
 * Load data's *Do this step for me* (hand-off sol 017; the frozen prototype of 14 December 2026): one route, `POST /studio/step-guide`, a plain
 * form's post that works with no script. It does what the manual path does, through the same Conduit routes, as the signed-in person, so the
 * rights are the Conduit's and the audit entries are the manual path's (`open_model_draft`, `make_model_live`, in the person's name): no
 * new right, no bypass, no second way of writing.
 *
 *   step=model   the model made live: a first draft is opened if there is none (a new dataset's version 1), then *Make live* as the manual
 *                page sends it (`POST …/model/make-live`, the person named as owner only where the dataset has none yet; a dataset that
 *                already has its owners is sent none, as the manual page does). Done once the dataset has a live model: the route then
 *                refuses (409) and writes nothing.
 *
 * Steps 2 (sources) and 3 (the suggested mapping) are not built: each would decide, for the person, what the spec says a person decides
 * (a handling marking and a legal basis; ADR-140 Amendment 23 point 7's "no accept all"). The question is `outbox/017_question.md`.
 *
 * Rights: the model's, checked here before anything is asked or written (a person without it gets 403 from this route), and again by the
 * Conduit on every write. After the step the person is sent to the next step's page, which says what was done once.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable, v1 } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame } from "./studio.js";
import type { Frame } from "./studio.js";
import { buildNextPipeline } from "./buildPipeline.js";
import { LIVE_WORDS } from "./views/modelLiveWords.js";
import { STEP_GUIDE_WORDS } from "./views/stepGuide.js";
import { refusalWords } from "./views/studioWords.js";

const PATH = "/studio/step-guide";
const NEEDS = "edit_target_model";
/** Step 3's rights are the manual path's: to edit pipelines, and to test them. */
const MAP_NEEDS = ["edit_pipelines", "verify_pipelines"];

async function ask(conduit: Conduit, call: Parameters<Conduit>[0]): Promise<Reply | undefined> {
  try {
    return await conduit(call);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

function fieldsOf(req: Request): Record<string, string> {
  const fields: Record<string, string> = {};
  const body: unknown = req.body;
  if (typeof body === "object" && body !== null) {
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) if (typeof value === "string") fields[key] = value;
  }
  return fields;
}

const sources = (datasetId: string): string => "/studio/sources?" + new URLSearchParams({ dataset: datasetId }).toString();
const modelPage = (datasetId: string): string => "/studio/model?" + new URLSearchParams({ dataset: datasetId }).toString();

/** A refusal or a problem on its own page: one sentence, the way back, and the status; nothing else of the dataset. */
function say(req: Request, res: Response, frame: Frame, status: number, words: string): void {
  res.status(status).render("studio/step-guide", context(req, frame, { title: "Load data · Do this step for me", problem: words, back: frame.datasetId === null ? null : modelPage(frame.datasetId) }));
}

interface Held {
  live: { version?: unknown } | null;
  draft: { version?: unknown } | null;
}

const heldOf = (json: unknown): Held | undefined => {
  const body = json as { live?: unknown; draft?: unknown } | undefined;
  if (typeof body !== "object" || body === null || !("live" in body) || !("draft" in body)) return undefined;
  const one = (v: unknown): { version?: unknown } | null => (typeof v === "object" && v !== null ? (v as { version?: unknown }) : null);
  return { live: one(body.live), draft: one(body.draft) };
};

async function modelStep(req: Request, res: Response, frame: Frame, datasetId: string, conduit: Conduit): Promise<void> {
  const reading = await ask(conduit, { path: v1("datasets", datasetId, "model") });
  if (reading !== undefined && [401, 403, 404].includes(reading.status)) {
    say(req, res, frame, reading.status, refusalWords(reading.status, undefined, "Making the model live"));
    return;
  }
  const held = reading?.status === 200 ? heldOf(reading.json) : undefined;
  if (held === undefined) {
    say(req, res, frame, 502, refusalWords(502, undefined, "Making the model live"));
    return;
  }
  if (held.live !== null) {
    // Done already: nothing is repeated and nothing is written.
    say(req, res, frame, 409, STEP_GUIDE_WORDS.alreadyDone);
    return;
  }
  let draftVersion = typeof held.draft?.version === "number" ? held.draft.version : undefined;
  if (draftVersion === undefined) {
    // A new dataset has no model yet: its first draft is opened as the manual page opens one (`POST …/model/draft`).
    const opened = await ask(conduit, { method: "POST", path: v1("datasets", datasetId, "model", "draft") });
    const made = (opened?.json as { version?: unknown } | undefined)?.version;
    if (opened?.status !== 201 || typeof made !== "number") {
      const status = opened === undefined ? 502 : opened.status >= 400 && opened.status < 500 ? opened.status : 502;
      say(req, res, frame, status, refusalWords(status, opened?.json, "Making the model live"));
      return;
    }
    draftVersion = made;
  }
  // Make live, as the manual page sends it: the person named as owner where the dataset has none yet (no live version), and, if the Conduit
  // says the dataset already has its owners, once more without them.
  const asked = frame.meId !== null;
  let reply = await ask(conduit, { method: "POST", path: v1("datasets", datasetId, "model", "make-live"), json: { version: draftVersion, ...(asked ? { owners: { people: [frame.meId] } } : {}) } });
  const detailOf = (r: Reply | undefined): string => ((r?.json as { detail?: unknown } | undefined)?.detail as string | undefined) ?? "";
  if (asked && reply?.status === 409 && (reply.json as { error?: unknown } | undefined)?.error === "owner_needed" && detailOf(reply).startsWith(LIVE_WORDS.alreadyOwned)) {
    reply = await ask(conduit, { method: "POST", path: v1("datasets", datasetId, "model", "make-live"), json: { version: draftVersion } });
  }
  const said = reply?.json as { live?: { version?: unknown } } | undefined;
  if (reply?.status === 200) {
    const live = typeof said?.live?.version === "number" ? said.live.version : draftVersion;
    req.session.stepNote = { datasetId, words: STEP_GUIDE_WORDS.modelLive(live) };
    res.redirect(303, sources(datasetId));
    return;
  }
  const status = reply === undefined ? 502 : reply.status >= 400 && reply.status < 500 ? reply.status : 502;
  const detail = detailOf(reply);
  say(req, res, frame, status, status === 409 && detail !== "" ? detail : refusalWords(status, reply?.json, "Making the model live"));
}

async function mapStep(req: Request, res: Response, frame: Frame, datasetId: string, conduit: Conduit): Promise<void> {
  const built = await buildNextPipeline(conduit, datasetId);
  if (built.kind === "refused") {
    say(req, res, frame, built.status, built.words);
    return;
  }
  req.session.stepBuilt = {
    datasetId,
    pipelineId: built.pipelineId,
    words:
      built.tested.kind === "report" ? STEP_GUIDE_WORDS.built(built.label) : STEP_GUIDE_WORDS.testFailed(built.label, built.tested.words),
    applied: built.applied.map((a) => ({ field: a.field, column: a.column, adapter: a.adapter, rate: a.rate, ref: built.entity.ref })),
  };
  res.redirect(303, "/studio/pipelines?" + new URLSearchParams({ dataset: datasetId, pipeline: built.pipelineId }).toString());
}

async function stepPost(req: Request, res: Response): Promise<void> {
  const fields = fieldsOf(req);
  const frame = await loadFrame(req, res, { path: PATH, place: "model", dataset: fields["dataset"] });
  if (frame === "sent") return;
  if (frame.datasetId === null || frame.conduit === undefined) {
    say(req, res, frame, 404, refusalWords(404, undefined, "Making the model live"));
    return;
  }
  const step = fields["step"];
  if (step !== "model" && step !== "map") {
    say(req, res, frame, 400, STEP_GUIDE_WORDS.notUnderstood);
    return;
  }
  // The rights are checked here, before anything is asked or written, and again by the Conduit on each write.
  const needs = step === "model" ? [NEEDS] : MAP_NEEDS;
  if (frame.rights !== null && !needs.every((r) => frame.rights?.has(r))) {
    say(req, res, frame, 403, step === "model" ? STEP_GUIDE_WORDS.noRight : STEP_GUIDE_WORDS.noRightToBuild);
    return;
  }
  if (step === "map") {
    await mapStep(req, res, frame, frame.datasetId, frame.conduit);
    return;
  }
  await modelStep(req, res, frame, frame.datasetId, frame.conduit);
}

export const stepGuide: PageModule = {
  id: "studio-step-guide",
  path: PATH,
  methods: ["POST"],
  // The GOV.UK tree's alone, like the guide it serves.
  trees: ["govuk"],
  handler: async (req, res) => {
    await stepPost(req, res);
  },
};
