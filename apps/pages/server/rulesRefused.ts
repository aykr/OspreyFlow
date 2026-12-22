/**
 * Rules and alerts' answer to a Conduit refusal (0.7.5 batch 4, REQ-044): a refusal about the person names what is missing (the
 * `rules-refused` page, 403); a refusal for the case's level names the level needed (0.7.6 item 8.27; sol 096, walkthrough step 8.2:
 * a Viewer or an Editor of a case trying to write a rule was told "Page not found"); any other refusal, a case not there or one the person
 * holds no level on, is the page of a path nothing serves (404), byte for byte, as before (rule 3). Shared by the alert queue, the rules,
 * the rule editor and the watches (an alert's own page answers a level's refusal as its own "no alert" before it asks this). Presentation
 * only: the Conduit decided, and a refusal stays a refusal.
 */
import type { Response } from "express";

import { NOT_FOUND } from "./views/notFoundWords.js";
import { LEVEL_NEEDED_WORDS, levelRequired } from "./views/rightNeededWords.js";
import { RULES_REFUSED_WORDS, personRefusal, refusalSaid } from "./views/rulesRefusedWords.js";

/** Where the person goes on from the refusal. */
export interface Onward {
  text: string;
  href: string;
}

/**
 * Answers a refusal `reply` (status and body as the Conduit sent them): named when it is about the person or the case's level, else not
 * found. `doing`: what the person was doing, for a level's refusal ("write a rule").
 */
export function answerRefusal(res: Response, status: number, body: unknown, onward: Onward, doing: string = LEVEL_NEEDED_WORDS.doingOther): void {
  const refusal = personRefusal(status, body);
  if (refusal !== undefined) {
    res.status(403).render("rules-refused", { title: RULES_REFUSED_WORDS.title, page: "rules", said: { ...refusalSaid(refusal), next: onward } });
    return;
  }
  const level = levelRequired(status, body);
  if (level !== undefined) {
    const said = { happened: LEVEL_NEEDED_WORDS.happened(level, doing), todo: LEVEL_NEEDED_WORDS.todo(level), next: onward };
    res.status(403).render("rules-refused", { title: LEVEL_NEEDED_WORDS.title, page: "rules", said });
    return;
  }
  res.status(404).render("error", { ...NOT_FOUND });
}
