/**
 * A case's documents list, a page of the GOV.UK tree (0.7.5 group 4; the owner's word of 13 December 2026):
 *
 *   GET /cases/documents?case=<id>     the Documents in the case the reader may read, newest first, each a link to its reader page
 *
 * Every read is made as the person and the Conduit authorises each (rules 3 and 4): the page draws what the routes send this reader and
 * decides nothing. In order, each once: the reader's cases (`GET /v1/investigations`, their level on it), the case's documents
 * (`GET …/documents`), and their rights (`GET /v1/me/rights`, only to offer *Add a file* to a holder of `extract_files`). A case or list
 * the Conduit refuses (any 4xx but a 401) is the 404 page; a 401 is the Studio's words to sign in again; the Conduit failing, not answering
 * or answering what the strict reader refuses is "could not be read" (a 502), never an empty list (rule 2). GET only.
 */
import type { Request, Response } from "express";

import { SessionEnded } from "./accessToken.js";
import { ask, notFound, plain, refused } from "./cases.js";
import { conduitFor, v1 } from "./conduit.js";
import type { Conduit } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import type { PageModule } from "./pages.js";
import { CASE_DOCUMENTS_WORDS as W, caseDocumentsOf, dayOf, kindOf, nameOf } from "./views/caseDocumentsWords.js";
import { caseHref, listingsOf } from "./views/casesWords.js";
import { documentHref, addHref } from "./views/documentWords.js";
import { rightsOf } from "./views/reportsNav.js";
import { refusalWords } from "./views/studioWords.js";

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

const VIEW = "case-documents";

function unreadable(res: Response, caseId: string, status = 502): void {
  res.status(status).render(VIEW, { title: W.unreadable, words: W, view: { kind: "unreadable", toCase: caseHref(caseId) } });
}

function ended(res: Response): void {
  res.status(401).render(VIEW, { title: W.unreadable, words: W, view: { kind: "ended" }, ended: refusalWords(401, undefined, "") });
}

async function conduitAs(req: Request, failed: (status?: number) => void): Promise<Conduit | undefined> {
  const settings = req.app.locals["studio"] as Settings;
  const auth = req.session.auth;
  if (!auth || !settings.forward) {
    failed(503);
    return undefined;
  }
  try {
    return await conduitFor(settings.forward, auth, settings.log);
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    settings.log("pages: documents: the person's access could not be prepared (502)");
    failed();
    return undefined;
  }
}

async function documentsGet(req: Request, res: Response): Promise<void> {
  const caseId = req.query["case"];
  if (!plain(caseId) || Object.keys(req.query).some((k) => k !== "case")) return notFound(res);
  const conduit = await conduitAs(req, (status) => unreadable(res, caseId, status));
  if (conduit === undefined) return;
  const bodies: unknown[] = [];
  for (const path of [v1("investigations"), v1("investigations", caseId, "documents"), v1("me", "rights")]) {
    const reply = await ask(conduit, { path });
    if (reply?.status === 401) return ended(res);
    if (reply !== undefined && path === v1("investigations", caseId, "documents") && refused(reply)) return notFound(res);
    if (reply === undefined || reply.status !== 200) return unreadable(res, caseId);
    bodies.push(reply.json);
  }
  const [cases, list, rights] = bodies;
  const found = listingsOf(cases)?.find((row) => row.id === caseId);
  const documents = caseDocumentsOf(list);
  const held = rightsOf(rights);
  if (listingsOf(cases) === undefined || documents === undefined || held === undefined) return unreadable(res, caseId);
  if (found === undefined) return notFound(res);
  res.render(VIEW, {
    title: W.title(found.name),
    words: W,
    view: {
      kind: "list",
      rows: documents.map((d) => ({ name: nameOf(d), href: documentHref(caseId, d.id), kind: kindOf(d), marking: d.marking, by: d.uploadedBy ?? W.unknownPerson, added: dayOf(d.addedAt) })),
      add: held.has("extract_files") ? addHref(caseId) : undefined,
      toCase: caseHref(caseId),
    },
  });
}

export const caseDocumentsPage: PageModule = {
  id: "case-documents",
  path: "/cases/documents",
  methods: ["GET"],
  trees: ["govuk"],
  handler: async (req, res) => documentsGet(req, res),
};
