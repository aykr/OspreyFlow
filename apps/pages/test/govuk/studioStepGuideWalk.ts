/**
 * Load data's step guide, step 1, as a person walks it (hand-off sol 017; scenario LG9): on a fresh, empty dataset the Domain model page offers
 * *Do this step for me*; Enter on it makes the model live as version 1 and lands on Data sources, which says so once; back on the Domain model the
 * guide says Done and offers no button. The same walk with scripts on (the Tab key finds the button) and with scripts off (the plain form).
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { DATASET, caseRow } from "../support/studioWorld.js";
import { focusThenEnter } from "./focusThenEnter.js";
import { openStudio } from "./studioServer.js";

const ME = "alice-1";
export const STEP_PERSON: Partial<Person> = { id: ME, cases: [caseRow({ domains: [] })], proposals: [] };
const MODEL = `/studio/model?dataset=${DATASET}`;

const button = (page: Page) => page.getByRole("button", { name: "Do this step for me", exact: true });

async function tabToButton(page: Page): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => (document.activeElement?.tagName === "BUTTON" ? (document.activeElement.textContent ?? "").trim() : ""));
    if (name === "Do this step for me") return;
  }
  throw new Error("Tab never reached Do this step for me");
}

export async function stepOne(page: Page, base: string, conduit: FakeConduit, byTab: boolean): Promise<void> {
  conduit.models.set(DATASET, { live: null, draft: null });
  await openStudio(page, base, MODEL);
  await expect(page.locator(".app-step-guide")).toContainText("Declare what the dataset may hold");
  await expect(button(page)).toBeVisible();
  if (byTab) {
    await tabToButton(page);
    await page.keyboard.press("Enter");
  } else {
    await focusThenEnter(page, button(page));
  }
  await expect(page).toHaveURL(new RegExp("/studio/sources\\?dataset=" + DATASET));
  await expect(page.locator("main .govuk-notification-banner__content")).toContainText("Model version 1 is live.");
  await expect(page.locator(".app-step-guide")).toContainText("Register the sources this dataset will read");
  const writes = conduit.calls.filter((c) => ["POST", "PUT", "DELETE"].includes(c.method) && c.path.includes("/model"));
  expect(writes.map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/model/draft`, `/v1/datasets/${DATASET}/model/make-live`]);
  await page.goto(`${base}${MODEL}`);
  await expect(page.locator(".app-step-guide")).toContainText("Done");
  await expect(button(page)).toHaveCount(0);
  await expect(page.locator("main .govuk-notification-banner__content")).toHaveCount(0);
}
