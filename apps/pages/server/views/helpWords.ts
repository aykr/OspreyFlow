/**
 * The Help page's words and the view it is drawn from (slice GR2a; ADR-152 decisions 6 and 12; FUNCTIONS row `help`).
 *
 * What the page says about the places, the roles, the levels, teams and Authors and each right is `roles.ts`'s, in the shared
 * package (`packages/glass-shared/src/help/roles.ts`), imported and never written again here: the React Help page, the tips in
 * Admin and the Ingest Studio, and the guides take their wording from the same place, so they cannot drift
 * (`test/govuk/help.test.ts`, HP6, fails on a sentence of `roles.ts` found in this file or the tree's templates). What is written
 * here is the page's own: its title, its section headings (the React page's, in the same order), its table captions and column
 * names, and the two sentences that frame them. Plain words, British English.
 *
 * Nothing in this file is a call or a right: the page is the same for everyone who is signed in, so nothing here asks the Conduit
 * and nothing here is withheld (rule 7 has no count to protect on a page of static words).
 *
 * The build bundles this file with the shared package's source, so the compiled service imports no workspace package it would
 * not have at run time (`apps/pages/scripts/build.mjs`).
 */
import {
  HELP_TITLE,
  LEVEL_WORDS,
  PLACE_WORDS,
  RIGHT_WORDS,
  ROLE_WORDS,
  TEAM_WORDS,
  rightName,
  rightSays,
  CANVAS_KEYS,
  CANVAS_KEYS_HEADING,
  GUIDE_FOR_PLACE,
} from "@ospreyflow/glass-shared";

import { SERVICE } from "../serviceName.js";

/** The name of a right, for the one other page that says it (`adminPeopleWords.ts`: the Admin People page): imported once here, with the package bundled in. */
export { rightName };

/** The page's own words, and the ids its sections are linked by. */
export const HELP_WORDS = {
  title: "Help",
  lede: `${HELP_TITLE}: what each role, level and right lets a person do.`,
  contents: "On this page",
  // 068 (the owner's D-272): the reference under Help's landing is a page of its own, behind one link on the landing.
  rolesPage: {
    path: "/help/roles",
    title: "Roles, teams and rights",
    link: "Roles, teams and rights",
    linkSays: "what each role, level and right lets a person do, and the keys that work on the case's graph.",
    lede: "What each role, level and right lets a person do, and the keys that work on the case's graph.",
    backToHelp: "Back to Help",
  },
  back: "Back to Home",
  places: { id: "help-places", heading: "The places" },
  roles: {
    id: "help-roles",
    heading: "Roles",
    caption: "The built-in roles, what each is for and the places it opens",
    columns: ["Role", "What it is for", "Places it opens"],
  },
  levels: { id: "help-levels", heading: "Your level in a case" },
  teams: { id: "help-teams", heading: "Teams, leads and Authors" },
  // The canvas's keys and the user guide (slice WL1, the owner's O-H1 (b)): Welcome's keys as a section of Help, at `/help#keys`.
  keys: { id: "keys", heading: CANVAS_KEYS_HEADING, guide: GUIDE_FOR_PLACE.glass?.words ?? "", guideHref: "/v1/guides/user" },
  // Cowork 019 (p08): the final prototype's `help` screen opens the page: guides and who to ask, three explainers, the full guides, and
  // Getting help; the reference (places, roles, levels, teams, rights, keys) follows under its own contents.
  landing: {
    lede: `Guides for each part of ${SERVICE}, and who to ask. New here?`,
    welcomeAgain: "Open the welcome page again",
    explainers: [
      { title: "How cases and data work", text: "For analysts and reports viewers: your unit's datasets, cases, and adding to the data.", href: "/how-this-works#analyst" },
      { title: "How data reaches a dataset", text: "For data engineers: loading, markings, and merging what cases send.", href: "/how-this-works#data" },
      { title: "How access works", text: "For administrators: units, roles, clearance and codes.", href: "/how-this-works#access" },
    ],
    guidesHeading: "Full guides",
    guides: [
      // v9's words (065 item 1, p08), each marked as the PDF it is; `place` is the place whose rights open the guide (`services/api/guides.py`).
      { text: "Analyst guide (PDF)", href: "/v1/guides/user", place: "glass" },
      { text: "Data engineer guide (PDF)", href: "/v1/guides/developer", place: "ingest" },
      { text: "Administration guide (PDF)", href: "/v1/guides/administration", place: "admin" },
    ],
    gettingHelpHeading: "Getting help",
    gettingHelp: "If something isn't working, or you need a role you don't have, ask an administrator.",
    // v9's About this service (065 item 1, p08): the footer's pages, from Help too, and v9's sentence on the standard it is built to.
    aboutHeading: "About this service",
    about: [
      { text: `About ${SERVICE}`, href: "/about" },
      { text: "Accessibility statement", href: "/accessibility-statement" },
      { text: "Cookies", href: "/accessibility-statement#cookies" },
    ],
    aboutStandard: `${SERVICE} is designed to meet the GDS Service Standard. An independent accessibility audit, a penetration test and a data protection impact assessment are planned.`,
  },
  rights: {
    id: "help-rights",
    heading: "What each right lets you do",
    caption: "Each right, and what it lets a person do",
    columns: ["Right", "What it lets you do"],
  },
} as const;

/** Keys the shared list names that no page of this service answers (hand-off 038): the workspace's Welcome has them; Help lists only keys that work. */
const KEYS_THE_PAGES_DO_NOT_ANSWER: readonly string[] = ["?", "T"];

export interface HelpView {
  keys: { key: string; what: string }[];
  places: { name: string; says: string }[];
  roles: { name: string; says: string; places: string }[];
  levels: { name: string; says: string }[];
  teams: string[];
  rights: { name: string; says: string }[];
}

/** The page's content, read from `roles.ts` each time it is asked for (the words are static: nothing here is a person's). */
export function helpView(): HelpView {
  return {
    keys: CANVAS_KEYS.filter(([key]) => !KEYS_THE_PAGES_DO_NOT_ANSWER.includes(key)).map(([key, what]) => ({ key, what })),
    places: Object.values(PLACE_WORDS).map((place) => ({ name: place.name, says: place.says })),
    roles: Object.values(ROLE_WORDS).map((role) => ({
      name: role.name,
      says: role.says,
      places: role.places.map((place) => PLACE_WORDS[place].name).join(", "),
    })),
    levels: Object.values(LEVEL_WORDS).map((level) => ({ name: level.name, says: level.says })),
    teams: [TEAM_WORDS.team, TEAM_WORDS.lead, TEAM_WORDS.authors],
    rights: Object.keys(RIGHT_WORDS).map((right) => ({ name: rightName(right), says: rightSays(right) })),
  };
}
