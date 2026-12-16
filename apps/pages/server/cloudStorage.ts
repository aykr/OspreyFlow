/**
 * Cloud storage and other services, a read-only page of the GOV.UK tree (hand-off 065; FUNCTIONS row `studio-cloud-storage`; scenario CS):
 *
 *   GET /studio/cloud-storage?dataset=<dataset>     the services an administrator has declared, by name and kind
 *
 * One read, as the person: `GET /v1/ingest/connections` (rights `add_ingest_files` and the Source author role). It sends names and kinds
 * only (never a host, an address, a secret's name or the datasets a connection is bound to), and lists a database, API, JSON or cloud
 * connection only when it is bound to a dataset of the asker's unit, so nothing here filters and nothing is drawn that the read did not
 * give (rules 3 and 7). A refusal is the one sentence of the person's rights; a failure is said, never drawn as an empty list (rule 2).
 *
 * Keys: never shown, and no form here (the owner's write-only rule). One line says they are set in Admin › Connections, linked only for a
 * holder of `administer_system`, the right that section asks; anyone else gets the words alone. This page writes nothing.
 */
import type { Request, Response } from "express";

import { ConduitUnreachable } from "./conduit.js";
import type { Conduit, Reply } from "./conduit.js";
import type { PageModule } from "./pages.js";
import { context, loadFrame, one } from "./studio.js";
import type { Frame } from "./studio.js";
import { CLOUD_STORAGE_WORDS, kindWords } from "./views/cloudStorageWords.js";
import { refusalWords } from "./views/studioWords.js";

const PATH = "/studio/cloud-storage";
const ADMIN_CONNECTIONS = "/admin?section=connections";

interface View {
  kind: "none" | "refused" | "unreadable" | "list";
  problem: string | null;
  rows: { name: string; kind: string }[];
  /** Admin › Connections' link, for a person whose rights are known to hold the administer-system right. */
  adminHref: string | null;
}

async function ask(conduit: Conduit): Promise<Reply | undefined> {
  try {
    return await conduit({ path: "/v1/ingest/connections" });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

function readServices(value: unknown): { name: string; kind: string }[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: { name: string; kind: string }[] = [];
  for (const c of value as unknown[]) {
    const r = c as { kind?: unknown; name?: unknown } | null;
    if (r === null || typeof r !== "object" || typeof r.kind !== "string" || typeof r.name !== "string") return undefined;
    out.push({ name: r.name, kind: kindWords(r.kind) });
  }
  return out;
}

function render(req: Request, res: Response, frame: Frame, view: View, status = 200): void {
  res.status(status).render("studio/cloud-storage", context(req, frame, { title: CLOUD_STORAGE_WORDS.title, cv: view, cw: CLOUD_STORAGE_WORDS }));
}

async function cloudGet(req: Request, res: Response): Promise<void> {
  const frame = await loadFrame(req, res, { path: PATH, place: "sources", dataset: one(req.query["dataset"]) });
  if (frame === "sent") return;
  const adminHref = frame.rights?.has("administer_system") === true ? ADMIN_CONNECTIONS : null;
  const bare = (kind: View["kind"], problem: string | null): View => ({ kind, problem, rows: [], adminHref });
  if (frame.datasetId === null || frame.conduit === undefined) {
    render(req, res, frame, bare("none", frame.datasetsProblem === null ? CLOUD_STORAGE_WORDS.noDataset : null));
    return;
  }
  const reply = await ask(frame.conduit);
  if (reply !== undefined && (reply.status === 401 || reply.status === 403 || reply.status === 404)) {
    render(req, res, frame, bare("refused", refusalWords(reply.status, undefined, CLOUD_STORAGE_WORDS.refusedWhat)), reply.status);
    return;
  }
  const rows = reply?.status === 200 ? readServices(reply.json) : undefined;
  if (rows === undefined) {
    render(req, res, frame, bare("unreadable", CLOUD_STORAGE_WORDS.unreadable), 502);
    return;
  }
  render(req, res, frame, { kind: "list", problem: null, rows, adminHref });
}

export const studioCloudStorage: PageModule = {
  id: "studio-cloud-storage",
  path: PATH,
  methods: ["GET"],
  trees: ["govuk"],
  handler: cloudGet,
};
