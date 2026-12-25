/**
 * The Welcome page's words (0.7.5 group 4, task FC16; the owner's ruling R100: "a Welcome page for a first sign-in, by role, reopened
 * from Help"; the final prototype's `welcome`). The service is named by the setting (`SERVICE`, R102), never by a product name.
 *
 * Each set's three starting points are the prototype's, each a link to the page where it begins; which sets a person is shown is their
 * rights' (`startsFor`; adviser hand-off 057, RR-1 F4, the owner's D-228), never their role's. A starting point that lives inside a
 * case (the live graph, a dossier) begins at Your cases, where the case is chosen; Review submitted data begins at Load data's
 * Promotions; the provenance report at Load data, until it is built (FC15).
 */
import { ROLE_WORDS, placesFor } from "@ospreyflow/glass-shared";

import { mayDo } from "../mayDo.js";
import type { Held } from "../mayDo.js";
import { SERVICE } from "../serviceName.js";

export interface WelcomeStep {
  title: string;
  says: string;
  link: string;
  href: string;
}

/** A set of three starting points: its heading (where a person is shown several) and its steps. */
export interface WelcomeStart {
  heading: string;
  steps: readonly [WelcomeStep, WelcomeStep, WelcomeStep];
}

const step = (title: string, says: string, link: string, href: string): WelcomeStep => ({ title, says, link, href });

/** The sets the prototype offers, each the starting points of one kind of work. */
export type StartId = "cases" | "data" | "reports" | "admin";
export const WELCOME_STARTS: Readonly<Record<StartId, WelcomeStart>> = {
  cases: {
    heading: "Working cases",
    steps: [
      step("Open a case or start one", "Your cases are every case on your unit's datasets. A case reads one dataset and has its own purpose and questions.", "Your cases", "/cases"),
      step("Find how things connect", "On the graph, Expand items, ask how two or more are connected, and see where each fact came from.", "The live graph", "/cases"),
      step("Test a hypothesis", "Gather the evidence for and against in a dossier, cite charts from a report, and record your conclusion.", "Dossiers", "/cases"),
    ],
  },
  data: {
    heading: "Loading data",
    steps: [
      step("Load data into a dataset", "Connect a source, map it to the domain model, and test the pipeline before it loads.", "Sources and pipelines", "/studio"),
      step("Review submitted data", "What analysts draw on a case's board is submitted data, verified by another analyst. Merge it into the dataset after a dry run, or reject it with a reason.", "Review submitted data", "/studio/review-submitted"),
      step("See where the data came from", "The provenance report shows each dataset's sources, changes and runs.", "Provenance report", "/studio"),
    ],
  },
  reports: {
    heading: "Reading reports",
    steps: [
      step("Read published reports", "Charts and tables built by analysts, frozen when published.", "Reports", "/reports"),
      step("Read published dossiers", "Hypotheses with the evidence and the conclusion, as published.", "Published", "/reports/published"),
      step("Know what you can see", "You see what your unit, clearance and handling codes allow. Nothing hints at the rest.", "How access works", "/help/roles#help-roles"),
    ],
  },
  admin: {
    heading: "Administering",
    steps: [
      step("Set up the organisation", "Declare the units, then invite people and give each a role and units.", "Admin", "/admin"),
      step("Choose who can do what", "Built-in roles are fixed; make your own roles from their rights.", "Roles and rights", "/admin?section=roles"),
      step("Read how access works", "Units, roles, clearance and handling codes, in one page.", "How access works", "/help/roles#help-roles"),
    ],
  },
};

/** The order the sets are shown in, for a person whose rights open more than one. */
export const WELCOME_ORDER: readonly StartId[] = ["cases", "data", "reports", "admin"];

/**
 * RR1-F4 (the owner's D-228: "The Welcome page picks its steps by role id: pick them by rights instead"): the sets a person's rights open,
 * in order. Each is opened by the rights its steps' pages ask, never by a role: working cases by the graph's part (`work_graph`, the graph
 * the steps describe; S1-P, seat 1's 027 choice 8: every step links to the case list, so no route decides it) and `record_assessment`
 * (testing a hypothesis is a dossier's write); loading data by Load data's place; reading reports by `read_reports` for a reader who does
 * not work a case's graph (the published reports are then where they start); administering by `manage_people` (its steps invite people and
 * make roles; Admin's place alone, which `operate_schedules` also opens, is not enough). Rights unread open none.
 */
export function startsFor(rights: Held | undefined): StartId[] {
  const places = rights ? placesFor(rights) : [];
  const opens: Record<StartId, boolean> = {
    cases: mayDo(rights, "work_graph", "record_assessment"),
    data: places.includes("ingest"),
    reports: mayDo(rights, "read_reports") && !mayDo(rights, "work_graph"),
    admin: mayDo(rights, "manage_people"),
  };
  return WELCOME_ORDER.filter((id) => opens[id]);
}

/** The person's roles by the names the shared words give them (`ROLE_WORDS`, Admin's and Help's): words for who they are, never a choice
 * of what they are offered. A role the shared words do not name (a custom role, a single right) is not named. */
export function roleNamesOf(roles: readonly string[]): string[] {
  return roles.flatMap((role) => (Object.hasOwn(ROLE_WORDS, role) ? [(ROLE_WORDS[role] as { name: string }).name] : []));
}

export const WELCOME_WORDS = {
  /** The page's own title: its name, never the product's (REQ-062); the heading names the service. */
  pageTitle: "Welcome",
  title: `Welcome to ${SERVICE}`,
  purpose: `${SERVICE} helps analysts`,
  purposeBold: "stitch intelligence together to support an investigation",
  hello: (name: string): string => `Hello ${name}.`,
  signedInAs: "You're signed in as",
  /** Signed in with no role the shared words name (a custom role): the unit and clearance follow. */
  signedIn: "You're signed in",
  /** A person whose rights open no set: told where to begin instead. */
  noRole: "You're signed in, but you don't have a role with a place to start yet. Ask an administrator to give you one.",
  inUnit: (unit: string, clearance: string): string => `in ${unit}, with clearance ${clearance}.`,
  startHeading: "Three things to start with",
  home: "Go to your home page",
  reopen: "This page shows the first time you sign in. You can open it again from Help.",
  /** Help's link to this page. */
  helpLink: "Welcome: where to start, for your role",
  readFailed: "Your details could not be read just now. Try again in a few minutes, or go to your home page.",
} as const;
