// The tracker's walks' shared parts (0.7.5 group 1): the Tab-only reach of a link and a draft model to open. A module, not a spec, so the
// keyboard and scripts-off specs each import it without registering the other's cases.
import { DATASET } from "../support/studioWorld.js";

/** Presses Tab from the top of the page until `name` is the focused link (never `.focus()`: the stop is proved reachable). */
export async function tabToLink(page: import("@playwright/test").Page, name: string, limit = 120): Promise<void> {
  await page.locator("body").focus();
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => (document.activeElement?.tagName === "A" ? (document.activeElement.textContent ?? "").trim() : ""));
    if (at === name) return;
  }
  throw new Error(`Tab never reached the link "${name}"`);
}

export const DRAFT = {
  dataset_id: DATASET, version: 2, state: "draft", packs: {}, extensions: [] as Record<string, unknown>[], reference_lists: [] as string[], created_at: "2026-12-01T09:00:00Z",
  created_by: "someone-else", made_live_at: null, made_live_by: null, reverted_from: null, revision: "rev-1",
} as const;

