/**
 * The Ask safeguards guide (0.7.6 P2; the frozen v9 prototype's `drawGuide()` in `ask.html`; Help's sibling page):
 *
 *   GET  /help/ask-safeguards              the guide, one of its four parts (`?part=safeguards|reading|limits|background`)
 *
 * A page of static words, as Help is (`server/help.ts`): the seventeen safeguards' words are the register's (`server/askSafeguards.json`,
 * F9, shared with the Ask page's checklist and Admin's Board) and the rest is `server/views/askGuideWords.ts`'s. Drawn on the server and
 * complete with scripts off. It sits behind the session as every page does (an unsigned request is sent to sign-in) and asks nothing
 * more of the person: it names no right, makes no call to the Conduit, reads no case and writes nothing. GET is the only method it answers.
 *
 * `?case=<id>` is only the case the reader came from, for the guide's "Back to Ask AI": a plain id is put in a link and nothing is read
 * with it; any other value draws no link. The page is the GOV.UK tree's alone for now.
 */
import type { Request, Response } from "express";

import { askGuideHref, ASK_GUIDE_PATH, ASK_SAFEGUARDS, ASK_STAGES } from "./askSafeguards.js";
import type { PageModule } from "./pages.js";
import { GUIDE_PARTS, GUIDE_WORDS } from "./views/askGuideWords.js";

const plain = (value: unknown): value is string => typeof value === "string" && value !== "" && value !== "." && value !== ".." && !value.includes("/") && value.length <= 200;

function guideGet(req: Request, res: Response): void {
  const asked = req.query["part"];
  const part = GUIDE_PARTS.find((p) => p.id === asked) ?? GUIDE_PARTS[0];
  const caseId = plain(req.query["case"]) ? req.query["case"] : undefined;
  const stages = ASK_STAGES.map((name, i) => ({ name, safeguards: ASK_SAFEGUARDS.filter((s) => s.stage === i) }));
  res.render("ask-safeguards-guide", {
    title: GUIDE_WORDS.title,
    page: "help-ask-safeguards",
    words: GUIDE_WORDS,
    part: part.id,
    backHref: caseId === undefined ? undefined : `/cases/ask?case=${encodeURIComponent(caseId)}`,
    nav: GUIDE_PARTS.map((p) => ({ text: p.name, href: askGuideHref(caseId, undefined, p.id === GUIDE_PARTS[0].id ? undefined : p.id), current: p.id === part.id })),
    stages,
    built: ASK_SAFEGUARDS.filter((s) => s.status === "built").length,
    added: ASK_SAFEGUARDS.filter((s) => s.status === "new").length,
  });
}

export const askSafeguardsGuide: PageModule = {
  id: "help-ask-safeguards",
  path: ASK_GUIDE_PATH,
  methods: ["GET"],
  trees: ["govuk"],
  handler: guideGet,
};
