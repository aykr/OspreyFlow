/**
 * The front door as pages (0.7.5 foundation, slices H3, H4 and H5): the Welcome before sign-in, "Needs you" on a page of its own,
 * and the launcher (a page of the places). Core routes of the service (`app.ts`), not FUNCTIONS rows: they have no React twin.
 *
 *  - `/welcome` is the Welcome (ADR-115 decision 8, as React's sign-in screen drew it), open without a session: the service's name, the deployment's
 *    About section when it is on (`welcome.about`), a link to sign in, and the deployment's own help and status links. Its handler
 *    reads no session data. Signed out, it calls the Conduit for nothing and shows nothing of anyone (rule 3); a signed-in visitor's
 *    frame reads their own places and marking (`places.ts`, `markingStrip.ts`), as on every page.
 *  - `/needs-you` lists what waits for the person: one `GET /v1/me/needs-you`, as Home's section reads it (`home.ts`).
 *  - `/places` offers each place the person's rights open, by its task name (the glossary), with what it is for.
 */
import type { Request, Response } from "express";

import { placesFor } from "@ospreyflow/glass-shared";

import type { Conduit } from "./conduit.js";
import { conduitFor, v1 } from "./conduit.js";
import type { ForwardSettings } from "./config.js";
import { cardsFor, needsYouView } from "./home.js";
import { SessionEnded } from "../areas/shell/server/accessToken.js";
import { refusalWords } from "./views/studioWords.js";
import { rightsOfPerson } from "./mayDo.js";
import { roleNamesOf, startsFor } from "./views/welcomeWords.js";
import type { StartId } from "./views/welcomeWords.js";

export interface WelcomeSettings {
  /** `welcome.about`: the About section, on unless the deployment turns it off. */
  about: boolean;
  /** `welcome.account_help`: where people get help with their account. */
  accountHelp?: string;
  /** `welcome.service_status`: a page saying whether the service is up. */
  serviceStatus?: string;
}

export const FRONT_DOOR_WORDS = {
  welcomeTitle: "Welcome",
  welcomeLead: "Sign in to use this service.",
  signIn: "Sign in",
  aboutHeading: "About this service",
  about: "This service helps analysts load data, find and read the networks in it, and work the alerts that rules raise.",
  accountHelp: "Help with your account",
  serviceStatus: "Service status",
  needsYouTitle: "Needs you",
  needsYouLead: "These are waiting for you to decide or act on.",
  nothing: "Nothing needs you just now.",
  // 063 (the owner's yes to 060's answer): Needs you says what it covers, only the parts the person's rights reach, and where the alerts are.
  nothingCovers: (parts: readonly string[]): string => `Nothing needs you just now: ${parts.join(", ")}.`,
  partPromotion: "no promotion to review",
  partLinkType: "no link type to decide",
  partScheduledLoad: "no scheduled load to look at",
  alertsAre: "Alerts are in",
  alertsPlace: "Rules and alerts",
  needsYouUnread: "What needs you could not be read just now. Try again shortly.",
  placesTitle: "Places",
  placesLead: "Choose what you want to do.",
  noPlace: "Your account opens no place yet. Ask an administrator to give you a role.",
  rightsUnread: "What your account may open could not be read just now. Try again shortly.",
  // Cowork 019 (p03): the Welcome signed in, the final prototype's `welcome` screen.
  hello: (name: string): string => `Hello ${name}.`,
  signedInAs: (role: string, clearance: string | null): string => `You're signed in as ${/^[AEIOU]/.test(role) ? "an" : "a"} ${role}${clearance === null ? "" : `, with clearance ${clearance}`}.`,
  startHeading: "Three things to start with",
  goHome: "Go to your home page",
  noRole: "Your account has no role yet. Ask an administrator to give you a role.",
  meUnread: "Your account's details could not be read just now. Try again shortly.",
  again: "This page shows the first time you sign in. You can open it again from Help.",
} as const;

/** The Welcome's three things to start with, for each set the person's rights may open (`startsFor`, RR1-F4: by rights, never by
 * role), in the final prototype's words (cowork 019, p03). */
export const START_STEPS: Readonly<Record<StartId, readonly { title: string; text: string; link: string; href: string }[]>> = {
  cases: [
    { title: "Open a case or start one", text: "Your cases are every case on your unit's datasets. A case reads one dataset and has its own purpose and questions.", link: "Your cases", href: "/cases" },
    { title: "Find how things connect", text: "On the graph, expand items, ask how two or more are connected, and see where each fact came from.", link: "Open a case's graph", href: "/cases" },
    { title: "Test a hypothesis", text: "Gather the evidence for and against in a dossier, cite charts from a report, and record your conclusion.", link: "Open a case's dossiers", href: "/cases" },
  ],
  data: [
    { title: "Load data into a dataset", text: "Connect a source, map it to the domain model, and test the pipeline before it loads.", link: "Sources and pipelines", href: "/studio/sources" },
    { title: "Review submitted data", text: "Analysts' additions reach you after a second analyst verifies them. Dry run, then merge or reject.", link: "Review submitted data", href: "/studio/review-submitted" },
    { title: "See where the data came from", text: "The provenance report shows each dataset's sources, changes and runs.", link: "Provenance reports", href: "/studio/provenance" },
  ],
  reports: [
    { title: "Read published reports", text: "Charts and tables built by analysts, frozen when published.", link: "Reports", href: "/reports" },
    { title: "Read published dossiers", text: "Hypotheses with the evidence and the conclusion, as published.", link: "Published", href: "/reports/published" },
    { title: "Know what you can see", text: "You see what your unit, clearance and handling codes allow. Nothing hints at the rest.", link: "How access works", href: "/how-this-works" },
  ],
  admin: [
    { title: "Set up the organisation", text: "Declare the units, then invite people and give each a role and units.", link: "Admin", href: "/admin" },
    { title: "Choose who can do what", text: "Built-in roles are fixed; make your own roles from their rights.", link: "Roles and rights", href: "/admin?section=roles" },
    { title: "Read how access works", text: "Units, roles, clearance and handling codes, in one page.", link: "How access works", href: "/how-this-works" },
  ],
};

interface Settings {
  forward: ForwardSettings | undefined;
  log: (message: string) => void;
}

/**
 * N9 (R242 and R246, decision 2): where "I can't sign in" on the identity provider's page leads when the deployment names no help page and
 * has no mail. Open without a session, reads nothing and calls no Conduit: the same words for everyone.
 */
export const SIGN_IN_HELP_PATH = "/sign-in-help";
export const SIGN_IN_HELP_WORDS = {
  title: "Help with signing in",
  ask: "Ask your administrator to help you sign in.",
  what: "They can tell you your sign-in name, reset your password, or check that your account is switched on.",
  orHelp: "You can also",
  helpLink: "get help with your account",
  back: "Back to sign in",
} as const;

export function signInHelpGet(req: Request, res: Response): void {
  const welcome = (req.app.locals["welcome"] as WelcomeSettings | undefined) ?? { about: true };
  // A person with no session sees the signed-out frame (the service's name, no places and no account links); a signed-in one, the whole.
  res.render("sign-in-help", { title: SIGN_IN_HELP_WORDS.title, page: "sign-in-help", words: SIGN_IN_HELP_WORDS, welcome, frameSignedOut: req.session?.auth === undefined });
}

/** The Welcome. Signed out it reads nothing. Signed in (cowork 019, p03), it reads the person's own `GET /v1/me` and `GET /v1/me/rights`,
 * as them, once each, and greets them by name and role with three things to start with: the first set their rights open (RR1-F4), and
 * none where their rights open none or could not be read. */
export async function welcomeGet(req: Request, res: Response): Promise<void> {
  const welcome = (req.app.locals["welcome"] as WelcomeSettings | undefined) ?? { about: true };
  const base = { title: FRONT_DOOR_WORDS.welcomeTitle, page: "welcome", words: FRONT_DOOR_WORDS, welcome };
  const auth = req.session?.auth;
  // Adviser 054 item 2 (v9's welcome): signed out it is the signed-out frame, as Sign-in help: no context row, so no Search.
  if (auth === undefined) return void res.render("welcome", { ...base, frameSignedOut: true });
  const me = await read(await conduitOf(req), v1("me"));
  if (me === "ended") return void res.status(401).render("error", { title: FRONT_DOOR_WORDS.welcomeTitle, message: refusalWords(401, {}, "") });
  const body = typeof me === "object" && me !== null ? (me as { roles?: unknown; clearance?: unknown }) : undefined;
  const roles = Array.isArray(body?.roles) ? body.roles.filter((r): r is string => typeof r === "string") : null;
  // RR1-F4 (D-228): the steps are the first set the person's rights open (the frame's own read, `rightsOfPerson`), never their role's;
  // their role names them alone. Rights unread open none.
  const conduit = roles === null ? undefined : await conduitOf(req);
  const rights = conduit === undefined ? null : await rightsOfPerson(conduit);
  if (rights === "ended") return void res.status(401).render("error", { title: FRONT_DOOR_WORDS.welcomeTitle, message: refusalWords(401, {}, "") });
  const start = startsFor(rights)[0];
  const name = roles === null ? undefined : roleNamesOf(roles)[0];
  const clearance = typeof body?.clearance === "string" && body.clearance !== "" ? body.clearance : null;
  res.render("welcome", {
    ...base,
    signedIn: {
      hello: FRONT_DOOR_WORDS.hello(auth.displayName),
      as: name === undefined ? undefined : FRONT_DOOR_WORDS.signedInAs(name, clearance),
      said: roles === null ? FRONT_DOOR_WORDS.meUnread : start === undefined ? FRONT_DOOR_WORDS.noRole : undefined,
      tiles: start === undefined ? [] : START_STEPS[start].map((s) => ({ title: s.title, text: s.text, guide: { text: s.link, href: s.href } })),
    },
  });
}

/** The person's Conduit, or `undefined` (the page then says its read could not be made). A session the provider ended is thrown. */
async function conduitOf(req: Request): Promise<Conduit | undefined> {
  const auth = req.session.auth;
  const settings = req.app.locals["studio"] as Settings | undefined;
  if (!auth || !settings?.forward) return undefined;
  try {
    return await conduitFor(settings.forward, auth, settings.log);
  } catch (error) {
    if (error instanceof SessionEnded) throw error;
    return undefined;
  }
}

/** One read as the person: the body when it is a 200; `"ended"` on a 401; `undefined` otherwise. */
async function read(conduit: Conduit | undefined, path: string): Promise<unknown> {
  if (conduit === undefined) return undefined;
  try {
    const reply = await conduit({ path });
    if (reply.status === 401) return "ended";
    return reply.status === 200 ? reply.json : undefined;
  } catch {
    return undefined;
  }
}

function signedIn(req: Request, res: Response): boolean {
  if (req.session?.auth) return true;
  res.redirect(302, "/session/sign-in");
  return false;
}

/** `/needs-you`: what waits for the person. */
export async function needsYouGet(req: Request, res: Response): Promise<void> {
  if (!signedIn(req, res)) return;
  const body = await read(await conduitOf(req), v1("me", "needs-you"));
  if (body === "ended") {
    res.status(401).render("error", { title: FRONT_DOOR_WORDS.needsYouTitle, message: refusalWords(401, {}, "") });
    return;
  }
  const served = (req.app.locals["pagePaths"] as ReadonlySet<string> | undefined) ?? new Set<string>();
  const view = needsYouView(body, served);
  // 063: what this page covers is said only for the parts the person's rights reach (a part they have no right to is not named), and the
  // alerts' place is linked only for one who holds it. Rights unread: the one part no right gates (a person's own scheduled loads).
  const rightsRead = await read(await conduitOf(req), v1("me", "rights"));
  const raw = (rightsRead as { rights?: unknown } | undefined)?.rights;
  const rights = new Set<string>(rightsRead !== "ended" && Array.isArray(raw) ? raw.filter((r): r is string => typeof r === "string") : []);
  const covers = [
    ...(rights.has("review_promotions") ? [FRONT_DOOR_WORDS.partPromotion] : []),
    ...(rights.has("accept_types") ? [FRONT_DOOR_WORDS.partLinkType] : []),
    FRONT_DOOR_WORDS.partScheduledLoad,
  ];
  // 075 item 7: the place check `places.ts` uses (Rules and alerts opens on `read_alert_queue` and one of its other rights), not the one right.
  const alertsHref = rights.has("read_alert_queue") && placesFor(rights).includes("rules") && served.has("/alert-queue") ? "/alert-queue" : null;
  res.render("needs-you", { title: FRONT_DOOR_WORDS.needsYouTitle, page: "needs-you", words: FRONT_DOOR_WORDS, view, covers, alertsHref });
}

/** `/places`: the launcher, each place the person's rights open. */
export async function placesGet(req: Request, res: Response): Promise<void> {
  if (!signedIn(req, res)) return;
  const body = await read(await conduitOf(req), v1("me", "rights"));
  if (body === "ended") {
    res.status(401).render("error", { title: FRONT_DOOR_WORDS.placesTitle, message: refusalWords(401, {}, "") });
    return;
  }
  const raw = (body as { rights?: unknown } | undefined)?.rights;
  const rights = Array.isArray(raw) && raw.every((r) => typeof r === "string") ? new Set(raw as string[]) : null;
  const served = (req.app.locals["pagePaths"] as ReadonlySet<string> | undefined) ?? new Set<string>();
  const launcherTiles =
    rights === null
      ? null
      : cardsFor(placesFor(rights), null, served).map((card) => ({ title: card.name, href: card.href, lead: card.who, text: card.what }));
  res.render("places", { title: FRONT_DOOR_WORDS.placesTitle, page: "places", words: FRONT_DOOR_WORDS, launcherTiles });
}
