/**
 * The pages server started for the GOV.UK tree against the Studio pages' fake Conduit (`test/support/fakeConduit.ts`, the one the
 * vitest cases use, which refuses what the real one refuses), for the GOV.UK Studio frame's keyboard and scripts-off walks (slice
 * GS0; scenario SF2, SF6, SF8 and SF5). The signed-in person has two synthetic cases, each loading into its own dataset, and two
 * proposed link types waiting in the first, so the reminder is drawn. Synthetic throughout (rule 9).
 */
import { FOOTER_TAB_STOPS } from "../support/footerStops.js";
import type { Page } from "@playwright/test";

import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { fakeConduit } from "../support/fakeConduit.js";
import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { generateSecret } from "../support/secret.js";
import { CASE_ID, DATASET, DATASET_NAME, caseRow, person } from "../support/studioWorld.js";
import type { Assets } from "./helpServer.js";

export const OTHER_CASE = "case-other";
export const OTHER_DATASET_NAME = "Second dataset (synthetic)";
export const OTHER_DATASET = "second-ds";

/** The strip's stops (FE9): the seven sections, the seventh the provenance report's page (FC15). */
export const STRIP_STOPS: readonly string[] = [
  "a: Domain model",
  "a: Data sources",
  "a: Data mappings",
  "a: Lists",
  "a: Runs and schedules",
  "a: Data submissions",
  "a: Provenance reports",
];

/**
 * The side navigation's stops (option B, 0.7.5): the strip's five headings and, under the open step's, its leaves. The open step's own
 * heading is said and not linked, so not a stop; the other four are links to their steps. `open` is the open leaf's words (marked, not
 * a link), or null where no step is open (the frame alone: every heading is a link). With scripts on the menu's one stop first is its
 * Hide button (`modules/side-nav.ts`); with scripts off there is none.
 */
export const STEP_LEAVES: readonly (readonly string[])[] = [
  ["The model", "Proposals and versions", "Probable-match rules"],
  ["Sources", "Connect a source", "Cloud storage and other services", "A source and its settings", "Profile of a source", "Markings and handling codes"],
  // No leaf carries the ↗ mark since uxf 029 (`studio-frame.test.ts` SF17); the walks follow the menu as drawn (dfl 001).
  ["Dataset map", "Pipeline editor", "Test before loading", "Load rules"],
  ["Reference lists", "Screening lists"],
  ["Runs", "Held rows", "Deploy and run now", "Releases"],
  ["Review submitted data", "Promotions from cases", "Drawn merges"],
  [],
];
const HEADINGS = ["Domain model", "Data sources", "Data mappings", "Lists", "Runs and schedules", "Data submissions", "Provenance reports"];

export function menuStops(open: string | null, scripts = true): string[] {
  const at = open === null ? -1 : STEP_LEAVES.findIndex((leaves) => leaves.some((l) => l.replace(" ↗", "") === open));
  return [
    ...(scripts ? ["button: Hide the menu"] : []),
    ...HEADINGS.flatMap((heading, i) => (i === at ? STEP_LEAVES[i]!.filter((l) => l.replace(" ↗", "") !== open).map((l) => `a: ${l}`) : [`a: ${i + 1} ${heading}`])),
  ];
}

/** `menuStops` as a walk that reads each stop's visible text sees them: the Hide button's name is longer than its text (`mapTabOrder`). */
export const textStops = (stops: string[]): string[] => stops.map((s) => (s === "button: Hide the menu" ? "button: Hide" : s));

/** The Pipeline editor's frame stops with a dataset open (Amendment 29): the crumb's Load data link (dfl 004: Load data › the dataset, as
 * the other Load data pages), the strip, Change dataset, Who can work on it, the menu with the editor's leaf open, then the other tab. */
// v9 (adviser 045 item 2): the row under the navigation holds the crumb's Load data, then the frame's Search (its box, then Search).
export const editorFrameStops = (scripts: boolean): string[] => ["a: Load data", "input: ", "button: Search", ...STRIP_STOPS, "a: Change dataset", "a: Who can work on it", ...leafStopsBut("Pipeline editor", scripts), "a: Dataset map"];

/** The side navigation's stops on a page that is one of its leaves: the open one is marked and not a link, so not a stop. */
export const leafStopsBut = (open: string, scripts = true): string[] => menuStops(open, scripts);

/** The frame's stops, in the page's own order: the skip link, the sign-out, the strip's steps (FE9), the switch, the help, the
 * reminder, then the side navigation's leaves (FE9: the pages served; the strip's fifth step has no page yet). */
export const frameTabOrder = (scripts: boolean): string[] => [
  "a: Skip to main content",
  "a: Home",
  // The frame (FRM1): the reader's place, the Ingest Studio (HM2), and the account link (SI1); the footer last.
  "a: Load data",
  // The frame's search of your cases, in the service navigation row before the account (FE1, R96): `helpServer.ts`'s `tabOrder` names
  // a field by its aria-label or text, so none.
  "a: Your account", "button: Sign out", "a: Load data", "input: ", "button: Search",
  // The strip (FE9), first in the main landmark.
  ...STRIP_STOPS,
  // C-2314: the Dataset bar, above the navigation and the content. With a dataset open it is the dataset's name and Change (the owner's
  // look of 12 December 2026): one stop, the summary that opens the switch (its radios and button are inside it, closed, and not stops).
  "summary: Change dataset",
  // "Who can work on it", beside Change dataset (option B: it left the menu).
  "a: Who can work on it",
  // New dataset, under the dataset line (061 U-01).
  "a: New dataset",
  // The side navigation (option B): the strip's five headings, each a link to its step (no step is open on the frame alone).
  ...menuStops(null, scripts),
  // 0.7.5 group 1: the tracker's one stop, the next step's button, in the page's content (the steps' own pages are the strip's links).
  "a: Do this step for me",
  // C-2314: the frame's own parts after the page's content: the Needs-you note (izi 060: the help is on Who can work on it alone).
  "a: 2 proposed link types wait for you in Proposals and versions.",
  ...FOOTER_TAB_STOPS,
];
export const FRAME_TAB_ORDER = frameTabOrder(true);

/**
 * The service for the GOV.UK tree against the fake Conduit, for one walk: `run` is given the address and the fake (to read what it
 * was asked). `over` changes the signed-in person (a Releases walk wants no reminder, or a draft of its own open).
 */
export async function withStudio(
  assets: Assets,
  run: (base: string, conduit: FakeConduit) => Promise<void>,
  over: Partial<Person> = {},
  /** More of the service's own settings (hand-off 088: `OSPREY_PAGES_MARKINGS_MODE: "off"`, a single-marking deployment, D-219). */
  env: Record<string, string> = {},
): Promise<void> {
  const me = person({
    cases: [caseRow(), caseRow({ id: OTHER_CASE, name: "Other work", datasets: [OTHER_DATASET_NAME], dataset_ids: [OTHER_DATASET] })],
    proposals: [{ dataset_id: DATASET, dataset_name: DATASET_NAME, to_decide: 2 }],
    roles: ["data_engineer"],
    ...over,
  });
  const conduit = await fakeConduit([me]);
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
      ...env,
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: me.token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    await run(`http://127.0.0.1:${running.port}`, conduit);
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

export async function openStudio(page: Page, base: string, path = `/studio?dataset=${DATASET}`): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${path}`);
}

export { CASE_ID, DATASET };
