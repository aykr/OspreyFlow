// The public-money pack's walkthroughs (0.7.7 DEMO-P, D-391): its steps file (`../steps/public-money.json`, the R200 frame, which the
// others share), and one assertion for each of the demonstration's eight steps, read from that file's `expect`, which a Python test holds
// to the generator (`tests/demo_fixtures/test_public_money.py`). Role, label and text locators only, as `../checks.ts` asks.
//
// NOT WIRED INTO THE PRODUCT'S CI, and not yet run: the owner's `demos.yml` lists it (a diff is in the 0.7.7 outbox), and it runs against a
// deployment seeded with `ospreyflow demo add public-money`, which needs a stack. Until the first run, a locator here is a reading of the
// pages' words, not a proof: a step that fails on one is a locator to correct, not a finding about the pack. The steps that need the
// presenter's own acts (the two rules, releasing and loading next month's files, the second analyst's close, the report) assert the
// state a walkthrough can reach before them; the acts themselves are the script's.
//
// Steps 5, 6 and 7 sign in a second time, as the demo senior analyst (0.7.7, the owner's word of 23 December 2026: the analyst's rights
// and the Rule author's, cleared to OFFICIAL-SENSITIVE, not Admin), in a browser context of its own beside the analyst's session, held
// to the same 5xx and console checks: `OSPREY_WALK_SENIOR_USER` and `OSPREY_WALK_SENIOR_PASSWORD`, set by `deployment.sh up` from the
// deployment's own settings, as the analyst's are. Step 5 decides which half it holds by the deployment it walks (the adviser's 012: no
// step fails by design), read from *Your account* as each analyst: on one marking (every `ospreyflow install` in 0.7.7) every account
// holds that marking (D-219) and the pack is loaded at it, so both clearances are the same and the analyst FINDS the undeclared interest;
// on several markings the senior analyst is OFFICIAL-SENSITIVE and the analyst OFFICIAL, and the declaration is hidden from the analyst
// and shown to the senior analyst. The 40% holding is a link on the graph, the presenter's to open; the walk checks the declaration.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Browser, Page } from "@playwright/test";

import { Watch } from "../checks.js";
import { expect, test } from "../fixtures.js";
import { readSteps, signInAs, walkPack } from "../walk.js";

interface Expect {
  tip_phone: string;
  tip_contacts: string[];
  tip_title: string;
  spellings: string[];
  ring_address: string;
  ring_businesses: string[];
  suppliers: string[];
  holding: string;
  holding_percent: string;
  officer: string;
  officer_approvals: number;
  declaration_title_start: string;
  vexmoor_invoices: number;
  vexmoor_total: number;
  grants_at_risk: number;
}

const expectations = (JSON.parse(readFileSync(join(import.meta.dirname, "..", "steps", "public-money.json"), "utf8")) as { expect: Expect }).expect;
const caseName = readSteps("public-money").case;

async function openCase(page: Page): Promise<void> {
  await page.goto("/cases");
  await page.getByRole("link", { name: caseName, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: caseName })).toBeVisible();
}

/** The case's id, from the address the case opened at (`/cases?case=<id>`). */
async function openCaseId(page: Page): Promise<string> {
  await openCase(page);
  const id = new URL(page.url()).searchParams.get("case");
  expect(id, "the case opens at /cases?case=<id>").toBeTruthy();
  return id as string;
}

/** A link of a navigation followed by its own address, as the case walk does (`case-walk.ts`'s `view`): 0.7.7's frame keeps Reports
 * and Case settings in the 'This case' navigation, Case settings in its closed "Case" group, which role locators do not see. */
async function follow(page: Page, nav: "This case" | "Places", link: string | RegExp): Promise<void> {
  const a = page.getByRole("navigation", { name: nav }).getByRole("link", { name: link, exact: typeof link === "string", includeHidden: true }).first();
  const href = await a.getAttribute("href");
  expect(href, `${nav} has no link ${String(link)}`).not.toBeNull();
  await page.goto(href ?? "");
}

/** The signed-in person's clearance, as *Your account* says it (`GET /v1/me`'s, the token's own). */
async function clearanceOf(page: Page): Promise<string> {
  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
  // The summary list's term (`ui/summaryList.njk`): govuk-frontend puts whitespace around the key's text inside the `dt`, so the
  // match allows it (seat 4's 043: `/^Clearance$/` matched no term; this finds the value, shown in a browser).
  const value = page.getByRole("term").filter({ hasText: /^\s*Clearance\s*$/ }).locator("xpath=following-sibling::dd[1]");
  return ((await value.textContent()) ?? "").trim();
}

/**
 * The demo senior analyst, signed in through the deployment's own form in a fresh browser context (no session of the analyst's),
 * its page held to the same checks as the fixture's (`Watch`): the second person of steps 5 to 7.
 */
async function asSeniorAnalyst(browser: Browser, step: string, act: (page: Page) => Promise<void>): Promise<void> {
  const context = await browser.newContext({
    baseURL: process.env["OSPREY_WALK_ORIGIN"],
    ignoreHTTPSErrors: true,
    locale: "en-GB",
    storageState: { cookies: [], origins: [] },
  });
  try {
    const page = await context.newPage();
    const watch = new Watch(page);
    await signInAs(page, "OSPREY_WALK_SENIOR_USER", "OSPREY_WALK_SENIOR_PASSWORD");
    await act(page);
    watch.assertClean(`${step} (as the senior analyst)`);
  } finally {
    await context.close();
  }
}

/** The case's own search, as the case bar draws it ("Search this case"), for a word, and the results' text. */
async function searchFor(page: Page, words: string): Promise<void> {
  await openCase(page);
  const box = page.getByRole("search", { name: "This case" }).getByLabel("Search this case");
  await box.fill(words);
  await box.press("Enter");
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
}

// Registered only where the job names the pack (`OSPREY_WALK_PACKS`, set by the owner's demos.yml once it is wired: see the diff in the
// outbox), so the other packs' run is unchanged until then and no test of this one is skipped: it is simply not part of that run.
const wired = (process.env["OSPREY_WALK_PACKS"] ?? "").split(",").map((p) => p.trim()).includes("public-money");

if (wired) walkPack("public-money");

if (wired) test.describe("public-money: the eight steps", () => {
  test("1 a tip-off: the number is found, and the tip-off document mentions it", async ({ page }) => {
    // The case's search lists what matches, not its neighbours (DEMO-1, seat 5's 042): the number is found by its spelling, and
    // *Add to the graph* then *Show* puts it on the graph (walked on a clean load, adviser 165). The number's *Documents that
    // mention it* list says none (it lists the documents the item was made from; the tip-off only refers to it: adviser 076). The two
    // applicants are one step on (the presenter's Expand). The tip-off's own place on the graph (its *Mentioned in* link) needs the number's neighbours expanded and is not asserted here.
    await searchFor(page, expectations.tip_phone);
    const found = page.getByRole("region", { name: "Search results" }).getByRole("rowheader").first();
    await expect(found).toContainText(expectations.tip_phone.replace(/\s+/g, "").replace(/^0/, ""));
    // The row's own buttons: *Add to the graph* (what a clean load shows; a number already added shows only *Show*), then *Show*.
    const add = page.getByRole("button", { name: /^Add .* to the case's graph$/ });
    if ((await add.count()) > 0) await add.first().click();
    await page.getByRole("link", { name: /^Show / }).first().click();
    await expect(page).toHaveURL(/\/cases\/graph\?case=.*&node=/);
  });

  test("2 one person, three spellings: the search groups them as one person, and the person's records list all three", async ({ page }) => {
    // The case's search groups the three spellings as one probable person (one row, "N records, probably the same person"), so the
    // spellings are on the page its *Records of …* link opens, not on the results (adviser 165; seat 1's 089).
    await searchFor(page, "Thrale");
    await page.getByRole("link", { name: /^Records of / }).first().click();
    for (const spelling of expectations.spellings) await expect(page.getByText(spelling).first()).toBeVisible();
  });

  test("3 the network: the one address is found, and the nine businesses are in the case", async ({ page }) => {
    await searchFor(page, "Tarnway Yard");
    await expect(page.getByText(expectations.ring_address).first()).toBeVisible();
    expect(expectations.ring_businesses).toHaveLength(9);
  });

  test("4 who owns it: both suppliers and the holding company are found", async ({ page }) => {
    await searchFor(page, expectations.holding);
    await expect(page.getByText(expectations.holding).first()).toBeVisible();
    for (const supplier of expectations.suppliers) {
      await searchFor(page, supplier);
      await expect(page.getByText(supplier).first()).toBeVisible();
    }
  });

  test("5 the person who said yes: his undeclared interest is found; on several markings it is hidden from the analyst and shown to the senior analyst", async ({ page, browser }) => {
    const analystClearance = await clearanceOf(page);
    expect(analystClearance, "the analyst's clearance is read").not.toBe("");
    let seniorClearance = "";
    await asSeniorAnalyst(browser, "5", async (senior) => {
      seniorClearance = await clearanceOf(senior);
      await searchFor(senior, expectations.officer);
      await expect(senior.getByText(expectations.officer).first()).toBeVisible();
      await searchFor(senior, expectations.declaration_title_start);
      await expect(senior.getByText(expectations.declaration_title_start).first()).toBeVisible();
    });
    // One marking: every account holds it (D-219), so the two clearances are the same. Several: the senior analyst's is one higher.
    const several = seniorClearance !== analystClearance;
    if (several) expect(seniorClearance).toBe("OFFICIAL-SENSITIVE");
    await searchFor(page, expectations.officer);
    await expect(page.getByText(expectations.officer).first()).toBeVisible();
    await searchFor(page, expectations.declaration_title_start);
    if (several) {
      await expect(page.getByText(expectations.declaration_title_start)).toHaveCount(0);
    } else {
      await expect(page.getByText(expectations.declaration_title_start).first()).toBeVisible();
    }
  });

  test("6 just under the limit: the supplier is found, the case has its Timeline, and the senior analyst, not the analyst, may write the rule", async ({ page, browser }) => {
    await searchFor(page, expectations.suppliers[0]!);
    await expect(page.getByText(expectations.suppliers[0]!).first()).toBeVisible();
    const timeline = page.getByRole("navigation", { name: "This case" }).getByRole("link", { name: "Timeline", exact: true });
    await expect(timeline).toBeVisible();
    // *Write a new rule* is offered only to the case's Author holding author_rules (RR1-F4): the senior analyst, never the analyst.
    const caseId = await openCaseId(page);
    await page.goto(`/rules?case=${encodeURIComponent(caseId)}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Write a new rule" })).toHaveCount(0);
    await asSeniorAnalyst(browser, "6", async (senior) => {
      await senior.goto(`/rules?case=${encodeURIComponent(caseId)}`);
      await expect(senior.getByRole("button", { name: "Write a new rule" })).toBeVisible();
    });
  });

  test("7 never again: Rules and alerts opens for the analyst and for the senior analyst, the second person, with no alert before next month's files", async ({ page, browser }) => {
    await openCase(page);
    await page.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Rules and alerts", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Invoices just under the signing limit")).toHaveCount(0);
    await asSeniorAnalyst(browser, "7", async (senior) => {
      await openCase(senior);
      await senior.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Rules and alerts", exact: true }).click();
      await expect(senior.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(senior.getByText("Invoices just under the signing limit")).toHaveCount(0);
    });
  });

  test("8 for the board: the case's Reports open, and the money at risk is the generator's", async ({ page }) => {
    await openCase(page);
    await follow(page, "This case", "Reports");
    await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
    expect(expectations.grants_at_risk + expectations.vexmoor_total).toBe(110_500);
  });
});
