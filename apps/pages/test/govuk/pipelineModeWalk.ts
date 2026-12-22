// The Pipeline editor's Guided/Expert switch by keyboard (0.7.5 group 1; `CLAUDE.md` rule 13), shared by the scripts-on and scripts-off specs:
// the switch's one link is a tab stop reached from the heading's side, Enter on it opens the editor in the other mode, and Enter on the link
// back returns. Plain links, so the walk is the same with scripts off.
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openStudio } from "./studioServer.js";
import { DATASET } from "../support/studioWorld.js";
import { PIPELINE_ID } from "../support/pipelineEditorConduit.js";

/** Tab until `target` has the focus (within `most` presses), and say so. */
async function tabTo(page: Page, target: ReturnType<Page["locator"]>, most = 200): Promise<void> {
  for (let i = 0; i < most && !(await target.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
}

/** The editor opens in Guided; Enter on Expert opens the canvas as the editor; Enter on Guided returns. */
export async function switchMode(page: Page, base: string): Promise<void> {
  await openStudio(page, base, `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit`);
  const nav = page.getByRole("navigation", { name: "Editor mode" });
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
  await tabTo(page, nav.getByRole("link", { name: "Expert" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/&view=edit&mode=expert#editor$/);
  await expect(nav.locator("[aria-current]")).toHaveText("Expert");
  await tabTo(page, nav.getByRole("link", { name: "Guided" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/&view=edit&mode=guided#editor$/);
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
}

const PLAIN = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit`;

/** With scripts: Expert chosen by Enter is remembered, so the plain editor address opens in Expert; Guided chosen is remembered in turn. */
export async function modeIsRemembered(page: Page, base: string): Promise<void> {
  await openStudio(page, base, PLAIN);
  const nav = page.getByRole("navigation", { name: "Editor mode" });
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
  await tabTo(page, nav.getByRole("link", { name: "Expert" }));
  await page.keyboard.press("Enter");
  await expect(nav.locator("[aria-current]")).toHaveText("Expert");
  expect(await page.evaluate(() => window.localStorage.getItem("ospreyflow.pipeline-mode"))).toBe("expert");
  // The plain address now opens in Expert; the address the person chose in the switch is still obeyed.
  await page.goto(`${base}${PLAIN}`);
  await expect(page).toHaveURL(/&view=edit&mode=expert#editor$/);
  await expect(nav.locator("[aria-current]")).toHaveText("Expert");
  await tabTo(page, nav.getByRole("link", { name: "Guided" }));
  await page.keyboard.press("Enter");
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
  await page.goto(`${base}${PLAIN}`);
  await expect(page).toHaveURL(/&view=edit$/);
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
  // A hand-edited store is no mode at all.
  await page.evaluate(() => window.localStorage.setItem("ospreyflow.pipeline-mode", "<junk>"));
  await page.goto(`${base}${PLAIN}`);
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
}

/** Without scripts: nothing is kept, so the address alone decides, and the plain address is Guided after Expert was chosen. */
export async function addressAloneDecides(page: Page, base: string): Promise<void> {
  await openStudio(page, base, PLAIN);
  const nav = page.getByRole("navigation", { name: "Editor mode" });
  await tabTo(page, nav.getByRole("link", { name: "Expert" }));
  await page.keyboard.press("Enter");
  await expect(nav.locator("[aria-current]")).toHaveText("Expert");
  await page.goto(`${base}${PLAIN}`);
  await expect(page).toHaveURL(/&view=edit$/);
  await expect(nav.locator("[aria-current]")).toHaveText("Guided");
}
