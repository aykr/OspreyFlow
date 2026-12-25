/**
 * The door (ADR-163 decision 2): for each request the frame hands a page one request context, and the page reaches sign-in and the
 * session through it alone. It holds:
 *  - whether the person is signed in, their display name, and the subject the identity provider names them by (a person's own key:
 *    the map's chosen basemap, the reader a check is bound to, a held release folder's owner);
 *  - a Conduit client that holds the person's token (`conduit`, `conduitWhenAsked`), and the two readers of a browser's upload that need
 *    the session (`readUploadForm`, `formUpload`), so that a page never holds the token, the session record or the request's session;
 *  - the anti-forgery field: the session's own synchroniser token, the value a page's form carries as `_csrf`;
 *  - `SessionEnded`: the very class the renewal throws (`accessToken.ts`), so a page's `instanceof` and the app's answer are as today;
 *  - the page-state store over the same session keys the pages use today (`pageState.ts`; Q4 (a)).
 *
 * NOTHING ABOUT SIGNING IN CHANGES (decision 3). The door reads what the frame already keeps and calls what the frame already offers:
 * `conduitFor` and `conduitWhenAsked` (`conduit.ts`), `readUploadForm` (`upload.ts`), `translateFormUpload` (`formUpload.ts`) and
 * `accessTokenFor` (`accessToken.ts`), each as today's pages call it. It is built from the request when first asked (`requestContext`),
 * so the app's middleware is as it was; it adds no route, no header, no cookie, no key and no check, and it stores nothing.
 *
 * THE TOKEN NEVER REACHES A PAGE. The context holds no reference to the request, its session or the sign-in record: every member is a
 * closure over the request, and what each gives back is a name, a flag, the anti-forgery token, a function that calls the Conduit, or
 * an outcome in words and a status. A streamed upload (the document page's and Connect's) is opened here, with the bearer, and its
 * answer is read here: the page is given the outcome, never the outgoing request, whose headers carry the bearer
 * (`test/shell/door-token.test.ts`).
 *
 * Rights stay at the Conduit (rule 3): the door decides nothing about what a person may do.
 */
import type { ClientRequest } from "node:http";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

import type { Request } from "express";

import { SessionEnded, accessTokenFor } from "./accessToken.js";
import { DEFAULT_BODY_STALL_MS, untilStalled } from "../../../server/bodyStall.js";
import { conduitFor, conduitWhenAsked } from "../../../server/conduit.js";
import type { Conduit } from "../../../server/conduit.js";
import type { ForwardSettings } from "../../../server/config.js";
import { CSRF_REFUSED, csrfDeferred, formKind } from "./csrf.js";
import { translateFormUpload } from "../../../server/formUpload.js";
import type { MultipartRefusal } from "../../../server/multipart.js";
import type { SessionRecord } from "./sessionPolicy.js";
import { UploadRefusal, readUploadForm } from "../../../server/upload.js";
import type { UploadOptions, UploadedForm } from "../../../server/upload.js";
import { pageStateOver } from "./pageState.js";
import { heldBy } from "./staging.js";
import type { Held } from "./staging.js";
import type { SessionStore } from "./sessionStore.js";
import type { PageState } from "./pageState.js";

export { SessionEnded, formKind };
export type { EndReason } from "./accessToken.js";
export { NoSession, NotPageState } from "./pageState.js";
export type { PageState, PageStateKey, PageStateValue } from "./pageState.js";
// The release folder the Studio holds between its steps (ADR-163 step 2; 045 point 5): the frame holds it for the session.
export { StagedTooLarge } from "./staging.js";
export type { Held, Staged, StagedCheck } from "./staging.js";

/** The name of the anti-forgery field in a page's form (`csrf.ts` reads it). */
export const CSRF_FIELD = "_csrf";

/** The app's settings a page's calls are made with (`app.locals["studio"]`, set by `createApp`): never a request's own. */
interface FrameSettings {
  forward?: ForwardSettings | undefined;
  log?: (message: string) => void;
  bodyStallMs?: number;
  /** The process's own store of held release folders (`createApp`'s `stagedStore`), never the session's. */
  store?: SessionStore;
  clock?: () => number;
}

export interface ConduitOptions {
  /** Where the client says what went wrong (a fixed phrase, never a token); the app's own log when left out. */
  log?: (message: string) => void;
}

/** What a page gives the door for a browser's file sent on to one of the Conduit's raw upload routes (`formUpload.ts`). */
export interface FormUploadOptions {
  /** The route's path, made by `v1` (one of `UPLOAD_ROUTES`). */
  path: string;
  /** The words for a file over the deployment's upload limit. */
  tooLarge: string;
  /** Asked once the fields are in and before the file's first byte: a refusal refuses the upload. */
  beforeFile?: (fields: URLSearchParams, filename: string) => MultipartRefusal | undefined;
}

/** What came of a streamed upload. The request to the Conduit, and its bearer, stay with the door. */
export type FormUploadResult =
  /** Not signed in, or no Conduit set: the page says it cannot be done (503). */
  | { kind: "unavailable" }
  /** The person's token could not be had for a reason that is not the session's end: the page says it failed (502). */
  | { kind: "unprepared" }
  /** The form was refused before the file was sent: `forgery` when its anti-forgery token was missing or wrong. */
  | { kind: "refused"; status: number; detail: string; forgery: boolean }
  /** The browser stopped sending its file. */
  | { kind: "stalled" }
  /** The browser went away; the call begun to the Conduit was abandoned. */
  | { kind: "gone" }
  /** The Conduit could not be reached, or gave no answer in time. */
  | { kind: "unreachable" }
  | { kind: "timeout" }
  /** The Conduit's answer: its status and its body read as JSON (at most 64 KiB kept). */
  | { kind: "answered"; status: number; json: unknown };

/** The request context: everything a page may have of sign-in and the session. */
export interface RequestContext {
  /** True when the person is signed in. */
  readonly signedIn: boolean;
  /** The person's display name, as the identity provider gave it; undefined when not signed in. */
  readonly displayName: string | undefined;
  /** The identity provider's subject for the person (not a credential); undefined when not signed in. */
  readonly subject: string | undefined;
  /** The anti-forgery field's value: the session's own synchroniser token; undefined when not signed in. */
  readonly csrfToken: string | undefined;
  /** The page's own state between requests, at the same session keys as today. */
  readonly pageState: PageState;
  /**
   * The Conduit as the person, the token asked for now (and renewed if it is near its end). Undefined when not signed in or with no
   * Conduit set. Throws `SessionEnded` when the provider will not renew the session.
   */
  conduit(options?: ConduitOptions): Promise<Conduit | undefined>;
  /** As `conduit`, but the token asked for at the first call and not before: for a page whose reader checks the form's token first. */
  conduitWhenAsked(options?: ConduitOptions): Conduit | undefined;
  /** A page route's own upload, read as `upload.ts` reads it, against this session's anti-forgery token. */
  readUploadForm(options: Omit<UploadOptions, "auth">): Promise<UploadedForm>;
  /** A browser's file streamed on to one of the Conduit's raw upload routes, as the person (`formUpload.ts`). */
  formUpload(options: FormUploadOptions): Promise<FormUploadResult>;
  /**
   * The session's own held release folders (`staging.ts`): only this session's, for this person, and never past the session.
   * Undefined when not signed in or with no folder store set. Load data's Studio is its one user (ADR-163 step 2; 045 point 5).
   */
  heldFolders(): Held | undefined;
}

const contexts = new WeakMap<Request, RequestContext>();

class UpstreamTimeout extends Error {}
type Answer = { status: number; json: unknown } | "unreachable" | "timeout";

/** The request context for this request: made when first asked, the same one after. */
export function requestContext(req: Request): RequestContext {
  const made = contexts.get(req);
  if (made !== undefined) return made;
  const context = build(req);
  contexts.set(req, context);
  return context;
}

function build(req: Request): RequestContext {
  // Read at each use: a refused renewal destroys the session while the request runs.
  const auth = (): SessionRecord | undefined => (req.session as { auth?: SessionRecord } | undefined)?.auth;
  const settings = (): FrameSettings => (req.app.locals["studio"] as FrameSettings | undefined) ?? {};
  const logOf = (options: ConduitOptions | undefined): ((message: string) => void) => options?.log ?? settings().log ?? (() => undefined);

  const context: RequestContext = {
    get signedIn(): boolean {
      return auth() !== undefined;
    },
    get displayName(): string | undefined {
      return auth()?.displayName;
    },
    get subject(): string | undefined {
      return auth()?.subject;
    },
    get csrfToken(): string | undefined {
      return auth()?.csrfToken;
    },
    pageState: pageStateOver(() => req.session),
    async conduit(options?: ConduitOptions): Promise<Conduit | undefined> {
      const record = auth();
      const forward = settings().forward;
      if (record === undefined || forward === undefined) return undefined;
      return conduitFor(forward, record, logOf(options));
    },
    conduitWhenAsked(options?: ConduitOptions): Conduit | undefined {
      const record = auth();
      const forward = settings().forward;
      if (record === undefined || forward === undefined) return undefined;
      return conduitWhenAsked(forward, record, logOf(options));
    },
    async readUploadForm(options: Omit<UploadOptions, "auth">): Promise<UploadedForm> {
      const record = auth();
      // Not reached signed out (`csrf.ts` refuses an unsafe request with no session first): refused as a form whose token is wrong.
      if (record === undefined) throw new UploadRefusal(403, CSRF_REFUSED, true);
      return readUploadForm(req, { ...options, auth: record });
    },
    formUpload(options: FormUploadOptions): Promise<FormUploadResult> {
      return streamedUpload(req, auth(), settings(), options);
    },
    heldFolders(): Held | undefined {
      const { store, clock } = settings();
      if (auth() === undefined || store === undefined || clock === undefined) return undefined;
      return heldBy(store, req.session, clock);
    },
  };
  return Object.freeze(context);
}

/**
 * The document page's and Connect's upload (slice GG3e; review M1, M2): the form read by the forwarder's own reader, its token checked
 * as the form's first part, and only then the person's token asked for (a renewal), the call to the route opened with it, the file
 * streamed and the answer read. As those pages did it, with the call and its bearer kept here.
 */
async function streamedUpload(req: Request, record: SessionRecord | undefined, settings: FrameSettings, options: FormUploadOptions): Promise<FormUploadResult> {
  const forward = settings.forward;
  if (record === undefined || forward === undefined) return { kind: "unavailable" };
  const base = new URL(forward.conduitUrl);
  const transport = base.protocol === "https:" ? httpsRequest : httpRequest;
  let upstream: ClientRequest | undefined;
  let answered = false;
  let settle: (answer: Answer) => void = () => undefined;
  const answer = new Promise<Answer>((resolve) => (settle = resolve));
  const open = async (method: "POST" | "PUT", query: string): Promise<ClientRequest> => {
    const token = await accessTokenFor(record);
    const created = transport({
      hostname: base.hostname.replace(/^\[|\]$/g, ""),
      port: base.port || undefined,
      method,
      path: `${options.path}?${query}`,
      // Built here, one by one: the person's bearer, and nothing of the browser's.
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/octet-stream" },
      agent: false,
      timeout: forward.upstreamTimeoutSeconds * 1000,
    });
    created.on("timeout", () => created.destroy(new UpstreamTimeout()));
    created.on("error", (error) => {
      answered = true;
      settle(error instanceof UpstreamTimeout ? "timeout" : "unreachable");
    });
    created.on("response", (reply) => {
      answered = true;
      const parts: Buffer[] = [];
      let size = 0;
      reply.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size <= 64 * 1024) parts.push(chunk);
      });
      reply.on("end", () => {
        let json: unknown;
        try {
          json = JSON.parse(Buffer.concat(parts).toString("utf8"));
        } catch {
          json = undefined;
        }
        settle({ status: reply.statusCode ?? 502, json });
      });
      reply.on("error", () => settle("unreachable"));
    });
    upstream = created;
    return created;
  };

  const declaredRaw = req.headers["content-length"];
  let outcome: Awaited<ReturnType<typeof translateFormUpload>>;
  try {
    outcome = await translateFormUpload({
      path: options.path,
      method: req.method,
      contentType: req.headers["content-type"],
      declared: declaredRaw !== undefined && /^\d+$/.test(declaredRaw) ? Number(declaredRaw) : undefined,
      pending: csrfDeferred(req),
      session: record,
      maxBytes: forward.uploadMaxBytes,
      tooLarge: options.tooLarge,
      body: () => untilStalled(req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>, settings.bodyStallMs ?? DEFAULT_BODY_STALL_MS),
      ...(options.beforeFile === undefined ? {} : { beforeFile: options.beforeFile }),
      open,
      settled: () => answered,
    });
  } catch (error) {
    // The person's token, asked for once the form's was checked, could not be had.
    upstream?.destroy();
    if (error instanceof SessionEnded) throw error;
    return { kind: "unprepared" };
  }
  if (outcome.kind !== "sent") {
    upstream?.destroy();
    if (outcome.kind === "refused") {
      return { kind: "refused", status: outcome.status, detail: outcome.detail, forgery: outcome.status === 403 && outcome.detail === CSRF_REFUSED };
    }
    return { kind: outcome.kind };
  }
  if (!answered) upstream?.end();
  const got = await answer;
  if (got === "unreachable" || got === "timeout") return { kind: got };
  return { kind: "answered", status: got.status, json: got.json };
}
