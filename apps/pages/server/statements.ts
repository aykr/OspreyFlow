/**
 * The accessibility and cookies statements, the GOV.UK frame's page (slice GF1; FUNCTIONS row `govuk-frame`; scenario FR):
 *
 *   GET  /accessibility-statement   the accessibility statement, then the cookies statement at `#cookies`
 *
 * The footer's two links open it (`frame.ts`). One page with two sections, as a tree holds one page per row (question 2 (a)).
 * Since 0.7.5 it is open before sign-in too (cowork 018/019, on the owner's word of 13 December 2026, which replaces O-F1 (a)'s
 * "behind sign-in for 0.7.0"): the footer's link must reach the statement for anyone. Signed out, `statementsBeforeSignIn` draws it
 * in the signed-out frame, reads nothing and asks the Conduit nothing; signed in, the page module draws it as before. It names no
 * right. GET is the only method it answers. The GOV.UK tree's alone: no Default twin.
 */
import type { NextFunction, Request, Response } from "express";

import { requestContext } from "./door.js";
import type { PageModule } from "./pages.js";
import { COOKIES_ANCHOR, STATEMENTS_PATH } from "./frame.js";
import { STATEMENTS_WORDS } from "./views/statementsWords.js";

function statementsGet(_req: Request, res: Response): void {
  res.render("statements", { title: STATEMENTS_WORDS.accessibility.heading, page: "statements", words: STATEMENTS_WORDS, cookiesId: COOKIES_ANCHOR });
}

/** Signed out, the statement in the signed-out frame (nothing of anyone's is read); signed in, on to the page module. */
export function statementsBeforeSignIn(req: Request, res: Response, next: NextFunction): void {
  if (requestContext(req).signedIn) {
    next();
    return;
  }
  res.render("statements", {
    title: STATEMENTS_WORDS.accessibility.heading,
    page: "statements",
    words: STATEMENTS_WORDS,
    cookiesId: COOKIES_ANCHOR,
    frameSignedOut: true,
  });
}

export const statementsPage: PageModule = {
  id: "govuk-frame",
  path: STATEMENTS_PATH,
  methods: ["GET"],
  trees: ["govuk"],
  handler: statementsGet,
};
