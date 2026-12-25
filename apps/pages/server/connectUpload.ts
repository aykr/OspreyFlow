/**
 * Connect's "From your computer" on the GOV.UK tree (slice IS5f1, round 2; ADR-067; scenario CN11 and CN12). Part of
 * `studioConnect.ts`'s page:
 *
 *   POST /studio/connect?dataset=<dataset>[&pipeline=<id>]   `multipart/form-data`: one file, sent on to
 *                                                            `POST /v1/datasets/{dataset}/ingest/source-files?name=`
 *
 * The form is read by the one shared form translation the `/v1` forwarder and the document page also call (`formUpload.ts`,
 * `translateFormUpload`; the owner's answer to GG3e's question 3, (a)), whose allow-list already holds this route. So the page holds no
 * reader of its own: the form's token must be its first part and right before a byte of the file is read (`csrf.ts` defers it for this
 * page's path, `upload: true`), the file's bytes are streamed to the route as they arrive and never held, and a declared length over the
 * cap is refused before a byte is read. The page reads the route's answer itself: a file kept is a `303` back to Connect with that file
 * chosen as the source (held once in the session, never in the address); a refusal is the route's `detail` sentence, said on the form;
 * the right, the role or the dataset's gate refused is the one sentence.
 */
import type { Request, Response } from "express";

import { v1 } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { requestContext } from "./door.js";
import { FORM_UPLOAD_WORDS } from "./formUpload.js";
import { MultipartRefusal } from "./multipart.js";

declare module "express-session" {
  interface SessionData {
    /** A file just uploaded on Connect: chosen as the source at the page's next view, once (slice IS5f1). */
    connectChosen?: { datasetId: string; location: string; name: string };
  }
}

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
  bodyStallMs: number;
}

/** What the upload's outcome asks of the page: drawn again with a problem or a refusal, or nothing (already answered). */
export type UploadOutcome = { kind: "problem"; status: number; words: string } | { kind: "refused"; status: number } | { kind: "done" };

export const UPLOAD_WORDS = {
  tooLarge: "That file is larger than the upload limit.",
  stalled: "The file stopped arriving before it was whole, so nothing was kept. Choose it again.",
  failed: "Uploading the file could not be carried out just now. Nothing was kept. Try again in a few minutes.",
} as const;

/** After a refusal before the body was read: take what the browser is still sending, up to a limit and a time, so it can read the answer. */
function drain(req: Request): void {
  let seen = 0;
  req.on("data", (chunk: Buffer) => {
    seen += chunk.length;
    if (seen > 1024 * 1024) req.destroy();
  });
  req.resume();
  const timer = setTimeout(() => req.destroy(), 5000);
  timer.unref();
  req.once("close", () => clearTimeout(timer));
}

/** Streams the form's one file to the route as the person, and says what came of it; a success has redirected already. */
export async function uploadPost(req: Request, res: Response, datasetId: string, back: string): Promise<UploadOutcome> {
  const settings = req.app.locals["studio"] as Settings;
  const door = requestContext(req);
  if (!door.signedIn || !settings.forward) {
    drain(req);
    return { kind: "problem", status: 503, words: UPLOAD_WORDS.failed };
  }
  // The door reads the form, checks its token first and only then asks for the person's token (review M2): a forgery makes no exchange
  // with the identity provider. The call to the route, and its bearer, stay with the door (ADR-163 decision 2).
  const got = await door.formUpload({
    path: v1("datasets", datasetId, "ingest", "source-files"),
    tooLarge: UPLOAD_WORDS.tooLarge,
    // The form has no field of its own beyond the token: any other is a form this page did not draw.
    beforeFile: (fields) => ([...fields.keys()].length > 0 ? new MultipartRefusal(422, FORM_UPLOAD_WORDS.unreadable) : undefined),
  });
  switch (got.kind) {
    case "unavailable":
      drain(req);
      return { kind: "problem", status: 503, words: UPLOAD_WORDS.failed };
    case "unprepared":
      // The person's token, asked for once the form's was checked, could not be had.
      drain(req);
      return { kind: "problem", status: 502, words: UPLOAD_WORDS.failed };
    case "gone":
      return { kind: "done" };
    case "stalled":
      settings.log("pages: connect: the browser stopped sending its file (408)");
      res.once("finish", () => req.destroy());
      return { kind: "problem", status: 408, words: UPLOAD_WORDS.stalled };
    case "refused":
      drain(req);
      if (got.forgery) {
        // The form's token refused: the anti-forgery page, as `csrf.ts` answers a page's form, and nothing more.
        res.status(403).render("error", {
          title: "Request not carried out",
          message: "This request could not be checked, so it was not carried out. Go back, reload the page and try again.",
        });
        return { kind: "done" };
      }
      return { kind: "problem", status: got.status, words: got.detail };
    case "unreachable":
    case "timeout":
      settings.log(`pages: connect: the Conduit ${got.kind === "timeout" ? "gave no answer in time (504)" : "could not be reached (502)"}`);
      return { kind: "problem", status: got.kind === "timeout" ? 504 : 502, words: UPLOAD_WORDS.failed };
    case "answered":
      break;
  }
  if (got.status === 401 || got.status === 403 || got.status === 404) return { kind: "refused", status: got.status };
  const said = got.json as { source_location?: unknown; name?: unknown; detail?: unknown; error?: unknown } | undefined;
  if (got.status === 201 && typeof said?.source_location === "string") {
    req.session.connectChosen = { datasetId, location: said.source_location, name: typeof said.name === "string" ? said.name : said.source_location };
    res.redirect(303, back);
    return { kind: "done" };
  }
  if (got.status >= 400 && got.status < 500) {
    // The upload's refusals are its `detail` sentences (400, 409, 413, 415, 503 included below); a composite's is its words.
    if (typeof said?.detail === "string" && said.detail.trim() !== "") return { kind: "problem", status: got.status, words: said.detail };
  }
  if (got.status === 503 && typeof said?.detail === "string") return { kind: "problem", status: 503, words: said.detail };
  return { kind: "problem", status: 502, words: UPLOAD_WORDS.failed };
}
