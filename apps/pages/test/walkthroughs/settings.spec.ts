// The demo's settings, made through the product's own pages as the right demo persona (cowork 013; the owner, 13 December 2026:
// "all the necessary settings are set up through playwright rather than waiting for me to go in and apply these settings").
//
// Run by `scripts/capture_walkthrough.py --settings` on `sweep` alone, with the sessions `capture-sign-in.setup.ts` keeps. Each setting
// reads its page first and changes nothing when it already holds (a second run changes nothing), then checks the page says it holds,
// and writes the page as it stands to `OSPREY_CAPTURE_OUT/settings/<id>.png`. No setting fills a key, token or password field, and
// none gives any account a role: those stay the owner's.

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

interface Setting {
  id: string;
  persona: "admin" | "analyst" | "engineer";
  /** Why the demo needs it, said in the run's own output. */
  why: string;
  /** Holds already, read from the page; then nothing is done. */
  holds: (page: Page) => Promise<boolean>;
  /** Makes it, through the page's own control. */
  make: (page: Page) => Promise<void>;
  page: string;
}

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: the settings are run by scripts/capture_walkthrough.py --settings`);
  return value;
};

/** The basemap the demo's maps open on: Great Britain, else Berkshire, as each is built on the deployment. */
const DEFAULT_MAP = process.env["OSPREY_SETTINGS_MAP"] ?? "osm-local-great-britain";

const SETTINGS: Setting[] = [
  {
    id: "default-map",
    persona: "admin",
    why: "the case maps and the walkthrough's step 1.3 open on the Great Britain basemap",
    page: `/admin?section=maps&provider=${encodeURIComponent(DEFAULT_MAP)}`,
    holds: async (page) => (await page.getByText("This is the default map.", { exact: false }).count()) > 0,
    make: async (page) => {
      await page.getByRole("button", { name: "Make this the default map" }).click();
      await page.waitForLoadState("load");
    },
  },
];

const OUT = join(env("OSPREY_CAPTURE_OUT"), "settings");

for (const setting of SETTINGS) {
  test(`setting ${setting.id}: ${setting.why}`, async ({ browser }) => {
    mkdirSync(OUT, { recursive: true });
    const context = await browser.newContext({
      storageState: env(`OSPREY_CAPTURE_STATE_${setting.persona.toUpperCase()}`),
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: true,
      locale: "en-GB",
    });
    const page = await context.newPage();
    try {
      await page.goto(setting.page);
      const already = await setting.holds(page);
      if (!already) {
        await setting.make(page);
        await page.goto(setting.page);
      }
      expect(await setting.holds(page), `${setting.id} does not hold after it was made`).toBe(true);
      test.info().annotations.push({ type: already ? "kept" : "made", description: setting.id });
      await page.screenshot({ path: join(OUT, `${setting.id}.png`), fullPage: false });
    } finally {
      await context.close();
    }
  });
}
