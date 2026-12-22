/**
 * Help's reference on a page of its own (068, the owner's D-272): "Roles, teams and rights", at `/help/roles`, reached by one link from
 * Help's landing (`help.ts`). The places, the roles, the levels in a case, teams and Authors, what each right lets a person do and the
 * canvas's keys, each at the anchor it had under the landing (`views/help-roles.njk`). A page of static words (`views/helpWords.ts`),
 * complete with scripts off; it names no right, makes no call to the Conduit and writes nothing, as Help does. GET is the only method.
 */
import type { Request, Response } from "express";

import type { PageModule } from "./pages.js";
import { HELP_WORDS, helpView } from "./views/helpWords.js";

function helpRolesGet(_req: Request, res: Response): void {
  res.render("help-roles", { title: HELP_WORDS.rolesPage.title, page: "help-roles", words: HELP_WORDS, help: helpView() });
}

export const helpRoles: PageModule = {
  id: "help-roles",
  path: HELP_WORDS.rolesPage.path,
  methods: ["GET"],
  trees: ["govuk"],
  handler: helpRolesGet,
};

