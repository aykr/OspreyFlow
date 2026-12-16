/**
 * *Build the next pipeline for me* as a person walks it (hand-off 020; scenario LG20): on a fresh dataset with two registered sources and no
 * pipeline, the dataset map offers the button; Enter on it makes the first source's pipeline from the suggestions, tests it and lands on the
 * pipeline's page, which says it is tested, not loaded, and lists each binding as suggested and applied by the person; the map then offers the
 * button for the second source. With scripts on (Tab finds it) and with scripts off (the plain form).
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildConduitPerson } from "../support/buildPipelineConduit.js";
import type { FakeConduit } from "../support/fakeConduit.js";
import { focusThenEnter } from "./focusThenEnter.js";
import { openStudio } from "./studioServer.js";
import { DATASET } from "../support/studioWorld.js";

export { buildConduitPerson };
const MAP = `/studio/dataset-map?dataset=${DATASET}`;
const NAME = "Build the next pipeline for me";
const button = (page: Page) => page.getByRole("button", { name: NAME, exact: true });

async function tabToButton(page: Page): Promise<void> {
  for (let i = 0; i < 90; i += 1) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => (document.activeElement?.tagName === "BUTTON" ? (document.activeElement.textContent ?? "").trim() : ""));
    if (name === NAME) return;
  }
  throw new Error("Tab never reached " + NAME);
}

export async function buildOne(page: Page, base: string, conduit: FakeConduit, byTab: boolean): Promise<void> {
  await openStudio(page, base, MAP);
  await expect(page.locator(".app-step-guide")).toContainText("The dataset map");
  await expect(button(page)).toBeVisible();
  if (byTab) {
    await tabToButton(page);
    await page.keyboard.press("Enter");
  } else {
    await focusThenEnter(page, button(page));
  }
  await expect(page).toHaveURL(new RegExp("/studio/pipelines\\?dataset=" + DATASET + "&pipeline=r-built-\\d+$"));
  await expect(page.locator("main .govuk-notification-banner__content")).toContainText("tested, not loaded");
  await expect(page.getByText("Suggested, applied by you").first()).toBeVisible();
  const writes = conduit.calls.filter((c) => ["POST", "PUT"].includes(c.method)).map((c) => c.method + " " + c.path.replace(/r-built-\d+/, "R"));
  expect(writes).toEqual([`POST /v1/datasets/${DATASET}/ingest/recipes`, `PUT /v1/datasets/${DATASET}/ingest/recipes/R/row-template`, `POST /v1/datasets/${DATASET}/ingest/recipes/R/verify`]);
  await page.goto(`${base}${MAP}`);
  await expect(button(page)).toBeVisible();
}
