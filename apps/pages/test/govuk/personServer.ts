/**
 * The pages server started for the GOV.UK tree against the person page's fixture Conduit (`personConduit.ts`), for the person page's
 * keyboard and scripts-off specs (W2, 0.7.7; rule 13). The synthetic world is `personConduit.ts`'s: the reader holds a level on this case
 * and on Vance family visits, none on Wing C inquiry, and the right to investigate. The fixture answers the case's search too, so the walk
 * starts where a reader starts: a search result.
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { Assets } from "./helpServer.js";
import { THIS_CASE, UNIT, WORLD, levelsOf, personConduit } from "./personConduit.js";
import type { PersonConduit, PersonReader } from "./personConduit.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import type { Running } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";

export const SEARCH_PATH = `/cases/search?case=${THIS_CASE}&q=vance`;
export const PERSON_PATH = `/cases/person?case=${THIS_CASE}&node=p-ryan`;

/** The person page's own stops, in the page's order: the records' table (a scroll region), each record's actions, the cases, the ways back. */
export const PERSON_OWN_STOPS = [
  "div: The records",
  "a: Show on the graph",
  "a: Show on the graph",
  "a: See why",
  "a: Fenwick Moor throw-overs",
  "a: Vance family visits",
  "a: Back to the search",
  "a: Back to the case",
  "a: Back to Home",
];

/** Each action of the page, by its accessible name, and the address it opens: every one an existing page's (no route is added). */
export const PERSON_ACTIONS: readonly { name: string; to: string }[] = [
  { name: "Show Vance, Ryan on the graph", to: `/cases/graph?case=${THIS_CASE}&node=p-ryan` },
  { name: "Show R Vance on the graph", to: `/cases/graph?case=${THIS_CASE}&node=p-rvance` },
  { name: "See why R Vance is matched", to: `/cases/graph?case=${THIS_CASE}&link=l-phone` },
  { name: "Fenwick Moor throw-overs", to: `/cases/graph?case=${THIS_CASE}` },
  { name: "Vance family visits", to: "/cases/graph?case=c-visits" },
  { name: "Back to the search", to: `/cases/search?case=${THIS_CASE}` },
  { name: "Back to the case", to: `/cases/graph?case=${THIS_CASE}` },
  { name: "Back to Home", to: "/" },
];

/** 018: a holder of submit_data and investigate at Editor of this case, to whom Bring into this case is offered. */
export const HOLDER: Pick<PersonReader, "rights" | "levels"> = { rights: ["investigate", "submit_data"], levels: levelsOf({ [THIS_CASE]: "editor" }) };
export const BRING_FORM_PATH = `${PERSON_PATH}&bring=p-ryancaps`;
export const READERS_SEE = "This case's readers will see the copy, whether or not they can open the case it came from. The copy does not name that case.";

export async function withPerson(assets: Assets, run: (base: string, conduit: PersonConduit) => Promise<void>, reader: Partial<Pick<PersonReader, "rights" | "levels">> = {}, brought?: unknown[]): Promise<void> {
  const token = bearer();
  const conduit = await personConduit({ readers: [{ token, id: "acct-reader", unit: UNIT, rights: reader.rights ?? ["investigate"], levels: reader.levels ?? levelsOf() }], world: WORLD, ...(brought ? { brought } : {}) });
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running: Running | undefined = await main(
    {
      OSPREY_PAGES_PORT: "0",
      OSPREY_PAGES_SESSION_SECRET: generateSecret(48),
      OSPREY_PAGES_TREE: "govuk",
      OSPREY_PAGES_CONDUIT_URL: conduit.url,
      OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test",
    },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-keyboard", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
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

export async function openAt(page: Page, base: string, path: string): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  await page.goto(`${base}${path}`);
}

/** The calls the page asked of the person route (the frame's own reads, and the search, are not it). */
export const personReads = (conduit: PersonConduit): string[] =>
  conduit.calls.map((call) => `${call.method} ${call.url}`).filter((line) => line.includes("/people/"));

/** Whether `run` appears in `stops` as one unbroken stretch, in order. */
export function holdsRun(stops: readonly string[], run: readonly string[]): boolean {
  for (let i = 0; i + run.length <= stops.length; i += 1) if (run.every((stop, j) => stops[i + j] === stop)) return true;
  return false;
}

/**
 * 018, by keyboard alone (rule 13): from the person page, Enter on the record's *Bring into this case*; the form says that this case's
 * readers will see the copy before its button; a sketch and each part of the grade chosen by Space; Enter on the button sends it, and the
 * person page says what was done, once. No `page.mouse`, no `.click()`.
 */
export async function bringByKeyboard(page: Page, base: string, focusThenEnter: (page: Page, target: ReturnType<Page["locator"]>) => Promise<void>): Promise<void> {
  await openAt(page, base, PERSON_PATH);
  const link = page.locator("main").getByRole("link", { name: "Bring Ryan VANCE into this case", exact: true });
  await expect(link).toHaveAttribute("href", BRING_FORM_PATH);
  await focusThenEnter(page, link);
  await expect(page).toHaveURL(new RegExp(`${BRING_FORM_PATH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bring Ryan VANCE into this case");
  // Said before anything is sent, inside the form, before its button.
  const form = page.locator("main form");
  await expect(form).toContainText(READERS_SEE);
  const order = await form.evaluate((f, said) => {
    const text = (f.textContent ?? "").replace(/\s+/g, " ");
    return [text.indexOf(said), text.lastIndexOf("Bring into this case")];
  }, READERS_SEE);
  expect(order[0]).toBeGreaterThanOrEqual(0);
  expect(order[0]).toBeLessThan(order[1] as number);
  for (const [group, choice] of [["Which of your sketches", "Vance associates"], ["Source", "B"], ["Intelligence", "2"], ["Handling", "P"]] as const) {
    const radio = page.getByRole("group", { name: group }).getByRole("radio", { name: choice, exact: true });
    await radio.focus();
    await page.keyboard.press("Space");
    await expect(radio, `${group}: ${choice}`).toBeChecked();
  }
  await focusThenEnter(page, page.getByRole("button", { name: "Bring into this case" }));
  await expect(page).toHaveURL(new RegExp(`${PERSON_PATH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  await expect(page.getByText("Ryan VANCE brought into this case: a copy is on your sketch as Added. Another analyst verifies it.")).toBeVisible();
  // Said once: the page again says nothing more.
  await page.reload();
  await expect(page.getByText("brought into this case: a copy", { exact: false })).toHaveCount(0);
  // 020: read from the case, after the reload: the row says so, and offers Bring no more.
  await expect(page.locator("[data-person-records] .govuk-tag--green")).toHaveText(["Brought in, as Added"]);
  await expect(page.locator("main").getByRole("link", { name: "Bring Ryan VANCE into this case" })).toHaveCount(0);
}
