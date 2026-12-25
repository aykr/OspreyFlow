// The cyber-intrusion pack's walkthroughs (0.7.7 DEMO-C): its steps file (`../steps/cyber-intrusion.json`, the R200 frame, which the others
// share), and one assertion for each of the demonstration's eight steps, read from that file's `expect`, which a Python test holds to the
// generator (`test_cyber_intrusion_story.py`). Role, label and text locators only, as `../checks.ts` asks.
//
// NOT WIRED INTO THE PRODUCT'S CI, and not yet run: the owner's `demos.yml` and `install.yaml` list it (a diff is in the 0.7.7 outbox), and
// it runs against a deployment seeded with `ospreyflow demo add cyber-intrusion`, which needs a stack. Until the first run, a locator here
// is a reading of the pages' words, not a proof: a step that fails on one is a locator to correct, not a finding about the pack. Step 7's
// own acts (hotlisting the two servers, loading the next day's log, the second person's close) are the presenter's: the walk asserts the
// state it can reach before them.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures.js";
import { readSteps, walkPack } from "../walk.js";

interface Expect {
  question: string;
  server: string;
  actor: string;
  campaign: string;
  engineer: string;
  engineer_family: string;
  odd_host: string;
  dossier_start: string;
  hosts: string[];
}

const expectations = (JSON.parse(readFileSync(join(import.meta.dirname, "..", "steps", "cyber-intrusion.json"), "utf8")) as { expect: Expect }).expect;
const caseName = readSteps("cyber-intrusion").case;

async function openCase(page: Page): Promise<void> {
  await page.goto("/cases");
  await page.getByRole("link", { name: caseName, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: caseName })).toBeVisible();
}

/** The case's own search, as the case bar draws it ("Search this case"), for a word. */
async function searchFor(page: Page, words: string): Promise<void> {
  await openCase(page);
  const box = page.getByRole("search", { name: "This case" }).getByLabel("Search this case");
  await box.fill(words);
  await box.press("Enter");
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
}

/** A link of a navigation followed by its own address, as the case walk does (`case-walk.ts`'s `view`): 0.7.7's frame keeps Reports
 * and Case settings in the 'This case' navigation, Case settings in its closed "Case" group, which role locators do not see. */
async function follow(page: Page, nav: "This case" | "Places" | "Reports", link: string | RegExp): Promise<void> {
  const a = page.getByRole("navigation", { name: nav }).getByRole("link", { name: link, exact: typeof link === "string", includeHidden: true }).first();
  const href = await a.getAttribute("href");
  expect(href, `${nav} has no link ${String(link)}`).not.toBeNull();
  await page.goto(href ?? "");
}

// Registered only where the job names the pack (`OSPREY_WALK_PACKS`, a comma-separated list, set by the owner's demos.yml once it is
// wired), so the other packs' run is unchanged until then and no test of this one is skipped: it is simply not part of that run.
const wired = (process.env["OSPREY_WALK_PACKS"] ?? "").split(",").map((p) => p.trim()).includes("cyber-intrusion");

if (wired) walkPack("cyber-intrusion");

if (wired) test.describe("cyber-intrusion: the eight steps", () => {
  test("1 the story: the case's settings say the question the dossier answers", async ({ page }) => {
    await openCase(page);
    await follow(page, "This case", "Case settings");
    await expect(page.getByText(expectations.question).first()).toBeVisible();
  });

  test("2 the alert: the odd address is found", async ({ page }) => {
    await searchFor(page, expectations.server);
    await expect(page.getByText(expectations.server).first()).toBeVisible();
  });

  test("3 whose is it: the actor is found", async ({ page }) => {
    await searchFor(page, expectations.actor);
    await expect(page.getByText(expectations.actor).first()).toBeVisible();
  });

  test("4 the campaign: Operation Tidewater is found", async ({ page }) => {
    await searchFor(page, expectations.campaign);
    await expect(page.getByText(expectations.campaign).first()).toBeVisible();
  });

  test("5 how far: the case has its Timeline, and the victim's three hosts are found", async ({ page }) => {
    await openCase(page);
    await expect(page.getByRole("navigation", { name: "This case" }).getByRole("link", { name: "Timeline", exact: true })).toBeVisible();
    for (const host of expectations.hosts) {
      await searchFor(page, host);
      await expect(page.getByText(host).first()).toBeVisible();
    }
  });

  test("6 how it got in: the phished engineer is found", async ({ page }) => {
    await searchFor(page, expectations.engineer_family);
    await expect(page.getByText(expectations.engineer).first()).toBeVisible();
  });

  test("7 where else: Rules and alerts opens, and the fourth host is not in the case before the next day's log", async ({ page }) => {
    await openCase(page);
    await page.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Rules and alerts", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await searchFor(page, expectations.odd_host);
    // A results page repeats what was searched for (its "For …" line, the count, the Everything link), so the host is not in the case
    // when no result ROW names it (DEMO-1: counting every text match found 14 on a page with no row for it).
    const results = page.getByRole("region", { name: "Search results" });
    // Read on the next walk (adviser 043): which rows the search did bring back ("spelt like", the known hosts and their documents).
    console.log(`cyber step 7: result rows for ${expectations.odd_host}: ${JSON.stringify(await results.getByRole("rowheader").allTextContents())}`);
    await expect(results.getByRole("rowheader", { name: expectations.odd_host, exact: true })).toHaveCount(0);
  });

  test("8 for the board: Reports lists the published dossier", async ({ page }) => {
    await openCase(page);
    await follow(page, "This case", "Reports");
    // A published dossier is listed on Reports › Published (`server/published.ts`), with the published reports; the Reports tab
    // itself opens on the report canvas's list (or Figures, for a reader), which lists no dossier (seat 1's 075: DEMO-1's walk 1).
    await follow(page, "Reports", "Published");
    await expect(page.getByText(expectations.dossier_start).first()).toBeVisible();
  });
});
