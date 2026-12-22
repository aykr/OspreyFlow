/**
 * The Ask safeguards register (0.7.6 F9; ADR-158 and its amendments): the seventeen, as one content file, `askSafeguards.json` beside
 * this one (imported as JSON, so that the build's bundle of a page that reads it carries it). Read by the Ask page's checklist
 * (`OspreyFlow_Core/apps/pages/server/views/askPanel.ts`), the Ask safeguards guide (`OspreyFlow_Core/apps/pages/server/askSafeguardsGuide.ts`)
 * and, as the same file, Admin's Board. The words are the frozen v9 prototype's (`REG` and `STAGES` in `ask.html`); a change to a safeguard's
 * words is a change to the file alone. Common to the areas: the Ask page is case-workspace's, the guide is the shell's (help).
 */
import FILE from "./askSafeguards.json" with { type: "json" };

export interface AskSafeguard {
  /** "AS-12": the number the checklist, the guide and Admin share. */
  code: string;
  name: string;
  /** An index into `ASK_STAGES`. */
  stage: number;
  /** `built` was in the service before 0.7.6; `new` is new in 0.7.6. */
  status: "built" | "new";
  /** The guide's longer text: what it does, what you see, what it does not do. */
  does: string;
  see: string;
  not: string;
}


/** The four stages, in order (v9's `STAGES`). */
export const ASK_STAGES: readonly string[] = (FILE as { stages: string[] }).stages;

/** The seventeen, in the order the checklist draws them (v9's `REG`). */
export const ASK_SAFEGUARDS: readonly AskSafeguard[] = (FILE as { safeguards: AskSafeguard[] }).safeguards;

/** The Ask safeguards guide's path (a page of static words under Help; no right, no call). */
export const ASK_GUIDE_PATH = "/help/ask-safeguards";

/**
 * The guide's address. `caseId` is the case the reader came from (the guide's "Back to Ask AI"), `code` a safeguard's own place in it,
 * `part` one of the guide's four parts (the first when none).
 */
export function askGuideHref(caseId?: string, code?: string, part?: string): string {
  const query: string[] = [];
  if (part !== undefined && part !== "") query.push("part=" + encodeURIComponent(part));
  if (caseId !== undefined && caseId !== "") query.push("case=" + encodeURIComponent(caseId));
  return ASK_GUIDE_PATH + (query.length > 0 ? "?" + query.join("&") : "") + (code !== undefined ? "#" + code : "");
}
