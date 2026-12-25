/**
 * The account page, a page of the GOV.UK tree (slice SI1; FUNCTIONS row `sign-in-session`; scenario SG): the React account menu's
 * facts (`apps/workspace/src/auth/AccountMenu.tsx`) as a page of its own, linked from the header beside the sign-out.
 *
 *   GET  /account   the person's name, clearance, unit, the handling codes they may receive and their roles; the sign-out is the
 *                   layout's
 *
 * One call to the Conduit, `GET /v1/me`, as the person (`conduit.ts`: their bearer, nothing of the browser's), and nothing else
 * (question 2 (a)). The name is the session's display name, as Home shows it. It adds no access rule of its own: `/v1/me` is the
 * person's own principal, any signed-in person's. A 401 is the session's words; any other answer, or a body that is not
 * `MeResponse`, is a page of words with 502, never part of the list (rule 2). GET is the only method it answers.
 */
import type { Request, Response } from "express";

import { SessionEnded } from "../areas/shell/server/accessToken.js";
import { ConduitUnreachable, conduitFor, v1 } from "./conduit.js";
import type { Reply } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import type { PageModule } from "./pages.js";
import { ACCOUNT_PATH, ACCOUNT_WORDS, accountView, codeNamesOf, readMe } from "./views/accountWords.js";
import { listingsOf } from "./views/casesWords.js";
import { AS_KEYS, unitNamesFor } from "./unitNames.js";
import { refusalWords } from "./views/studioWords.js";

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

function words(res: Response, status: number, said: { title: string; message: string }): void {
  res.status(status).render("error", { title: said.title, message: said.message });
}

async function accountGet(req: Request, res: Response): Promise<void> {
  const settings = req.app.locals["studio"] as Settings | undefined;
  const auth = req.session.auth;
  if (!auth || !settings?.forward) {
    words(res, 502, ACCOUNT_WORDS.unreadable);
    return;
  }
  let reply: Reply;
  try {
    const conduit = await conduitFor(settings.forward, auth, settings.log);
    reply = await conduit({ path: v1("me") });
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    if (!(error instanceof ConduitUnreachable)) settings.log("pages: account: the person's access could not be prepared (502)");
    words(res, 502, ACCOUNT_WORDS.unreadable);
    return;
  }
  if (reply.status === 401) {
    // The shared answer for a page's Conduit 401 (slice SI2): the disabled and the actionable refusals in their own words.
    words(res, 401, { title: ACCOUNT_WORDS.title, message: refusalWords(401, reply.json, "") });
    return;
  }
  const me = reply.status === 200 ? readMe(reply.json) : undefined;
  if (me === undefined) {
    if (reply.status === 200) settings.log("pages: account: the Conduit's answer was not the person's principal (502)");
    words(res, 502, ACCOUNT_WORDS.unreadable);
    return;
  }
  // Your work (0.7.5 group 7): the cases open to the person, the list the cases page reads (`GET /v1/investigations`, the person's own, each
  // case gated by the route). A list that cannot be read is said, never shown as none (rule 2).
  let cases: number | "unreadable" = "unreadable";
  try {
    const conduit = await conduitFor(settings.forward, auth, settings.log);
    const list = await conduit({ path: v1("investigations") });
    if (list.status === 401) {
      words(res, 401, { title: ACCOUNT_WORDS.title, message: refusalWords(401, list.json, "") });
      return;
    }
    const rows = list.status === 200 ? listingsOf(list.json) : undefined;
    if (rows !== undefined) cases = rows.length;
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
  }
  // D-208: the person's unit by its display name, read for that one key; unread, the key as before.
  let units = AS_KEYS;
  // 082 (p07): each handling code by its name in the deployment's scheme (`GET /v1/handling-scheme`, which the frame's marking strip
  // reads too: it reuses this answer, so the scheme is read once in the render); a code it does not name, or a scheme unread, as itself.
  let codeNames = new Map<string, string>();
  try {
    const conduit = await conduitFor(settings.forward, auth, settings.log);
    const [named, scheme] = await Promise.all([unitNamesFor(conduit, [me.org_unit]), conduit({ path: v1("handling-scheme") })]);
    units = named;
    if (scheme.status === 200) codeNames = codeNamesOf(scheme.json);
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
  }
  res.render("account", {
    title: ACCOUNT_WORDS.title,
    page: "account",
    words: ACCOUNT_WORDS,
    view: { ...accountView(auth.displayName, me, (key) => units.shown(key), (code) => codeNames.get(code) ?? code), cases, signInAccount: req.app.locals["signInAccount"] as string | undefined },
  });
}

export const accountPage: PageModule = {
  id: "sign-in-session",
  path: ACCOUNT_PATH,
  methods: ["GET"],
  trees: ["govuk"],
  handler: accountGet,
};
