// Admin › Sign-in and access by keyboard alone (sol2 019; `CLAUDE.md` rule 13), with scripts off, and measured in a browser at 1440 and 1024:
//   ASK1  a Change link by Enter, the source chosen by the arrow keys, Check before saving by Enter, Save by Enter, the banner said once;
//   ASS1  the same with scripts off (the page is forms and links);
//   ASL1  at 1440 and 1024 nothing in the main content is wider than the room it has.
// The Conduit is recorded with the contract's shapes (`handoff/sol2/019_admin_sign_in_page.md`); every request after sign-in is held to the record.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { recordedConduit } from "../../kit/page.js";
import type { Recording } from "../../kit/page.js";
import { startQueueService } from "../alertQueueServer.js";
import { buildAssetsWithPack } from "../studioFrameLayoutWalk.js";
import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

const SOURCES = {
  version: 7,
  provider: "entra",
  editable: true,
  locked_reason: null,
  fields: {
    clearance: { source: "entra_claim", claim: "clearance", group_table: null },
    org_unit: { source: "administrator", claim: null, group_table: null },
    handling_codes: { source: "entra_group", claim: null, group_table: [{ group: "g-1", values: ["R"] }] },
  },
  default_clearance: "OFFICIAL",
  default_unit: "General",
  levels: ["OFFICIAL", "OFFICIAL-SENSITIVE"],
  units: [
    { id: "u-1", name: "General" },
    { id: "u-2", name: "Operations of the whole of the northern region and its depots" },
  ],
};
const RECORDED: Recording = {
  about: "Admin › Sign-in and access by keyboard: an administrator; clearance from the Entra claim, unit set here; clearance moved to Set in OspreyFlow.",
  answers: [
    { request: "GET /v1/me/rights", status: 200, body: { rights: ["administer_system", "manage_people"] } },
    { request: "GET /v1/handling-scheme", status: 404, body: { detail: "Not Found" } },
    { request: "GET /v1/admin/access-sources", status: 200, body: SOURCES },
    { request: "POST /v1/admin/access-sources/preview", status: 200, body: { people_needing: { clearance: 5, org_unit: 0, handling_codes: 0 }, covered_by_default: { clearance: 5, org_unit: 0, handling_codes: 0 }, copied: { clearance: 0, org_unit: 0, handling_codes: 0 }, administrators_who_could_still_sign_in: 3, refused: null } },
    { request: "PUT /v1/admin/access-sources", status: 200, body: { ...SOURCES, version: 8 } },
  ],
};
const SAID = "Saved. Changes apply at each person's next sign-in.";

async function focused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "(page)";
    const label = (el as HTMLInputElement).labels?.[0]?.textContent ?? el.getAttribute("aria-label") ?? el.textContent ?? "";
    return `${el.tagName.toLowerCase()}: ${label.replace(/\s+/g, " ").trim()}`;
  });
}
async function tabTo(page: Page, stop: string): Promise<void> {
  const passed: string[] = [];
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const name = await focused(page);
    if (name === stop) return;
    passed.push(name);
  }
  throw new Error(`Tab never reached ${stop}; it passed ${JSON.stringify(passed)}`);
}

test("ASK1 (sol2 019; rule 13): Change by Enter, the source by the arrow keys, Check before saving and Save by Enter; the banner is said once", async ({ page }) => {
  const token = "tok-admin-access-keyboard";
  const conduit = await recordedConduit(RECORDED, token);
  const service = await startQueueService(assets, conduit.url, token);
  try {
    await page.goto(`${service.base}/session/sign-in`);
    conduit.unrecorded.splice(0);
    await page.goto(`${service.base}/admin?section=sign-in-access`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-in and access");
    await tabTo(page, "a: Change where clearance comes from");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${service.base}/admin?section=sign-in-access&change=clearance`);
    await tabTo(page, "input: From Microsoft Entra ID");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByLabel("Set in OspreyFlow")).toBeChecked();
    await tabTo(page, "button: Continue");
    await page.keyboard.press("Enter");
    await expect(page.getByText("5 people will need clearance set in People.", { exact: false })).toHaveCount(1);
    await tabTo(page, "button: Save the change");
    await page.keyboard.press("Enter");
    await expect(page.getByText(SAID)).toHaveCount(1);
    await page.reload();
    await expect(page.getByText(SAID)).toHaveCount(0);
    const sent = conduit.sent.map((s) => [s.request, JSON.parse(s.body) as { expected_version?: number; fields: { clearance: { source: string } } }] as const);
    expect(sent.map((s) => s[0])).toEqual(["POST /v1/admin/access-sources/preview", "PUT /v1/admin/access-sources"]);
    expect(sent[1]?.[1].expected_version).toBe(7);
    expect(sent[1]?.[1].fields.clearance.source).toBe("administrator");
    expect(conduit.unrecorded).toEqual([]);
  } finally {
    await service.stop();
    await conduit.close();
  }
});

test.describe("with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test("ASS1 (sol2 019): the same change, check and save with scripts off", async ({ page }) => {
    const token = "tok-admin-access-scripts-off";
    const conduit = await recordedConduit(RECORDED, token);
    const service = await startQueueService(assets, conduit.url, token);
    try {
      await page.goto(`${service.base}/session/sign-in`);
      conduit.unrecorded.splice(0);
      await page.goto(`${service.base}/admin?section=sign-in-access`);
      await page.getByRole("link", { name: "Change where clearance comes from" }).click();
      await page.getByLabel("Set in OspreyFlow").check();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByText("5 people will need clearance", { exact: false })).toHaveCount(1);
      await page.getByRole("button", { name: "Save the change" }).click();
      await expect(page.getByText(SAID)).toHaveCount(1);
      expect(conduit.sent.map((s) => s.request)).toEqual(["POST /v1/admin/access-sources/preview", "PUT /v1/admin/access-sources"]);
    } finally {
      await service.stop();
      await conduit.close();
    }
  });
});

test("ASL1 (sol2 019): at 1440 and 1024, with the deployment's stylesheet, nothing in the page's main content is wider than the room it has, on the summary, the form and the check", async ({ page }) => {
  const pack = await buildAssetsWithPack();
  const token = "tok-admin-access-layout";
  const conduit = await recordedConduit(RECORDED, token);
  const service = await startQueueService(pack, conduit.url, token);
  const spills = (): Promise<string[]> =>
    page.evaluate(() => {
      const main = document.querySelector("main") as HTMLElement;
      const bad: string[] = [];
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 2) bad.push("the page scrolls sideways");
      for (const el of [main, ...main.querySelectorAll<HTMLElement>("*")]) {
        if (el.offsetParent === null || el.closest(".govuk-visually-hidden, .visually-hidden")) continue;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) bad.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}: ${el.scrollWidth} in ${el.clientWidth}`);
      }
      return bad;
    });
  try {
    await page.goto(`${service.base}/session/sign-in`);
    for (const width of [1440, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${service.base}/admin?section=sign-in-access`);
      expect(await spills(), `${width}: the summary`).toEqual([]);
      await page.goto(`${service.base}/admin?section=sign-in-access&change=defaults`);
      expect(await spills(), `${width}: the defaults form`).toEqual([]);
      await page.goto(`${service.base}/admin?section=sign-in-access&change=org_unit`);
      await page.getByLabel("From Microsoft Entra ID").check();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("heading", { name: "Check the change" })).toHaveCount(1);
      expect(await spills(), `${width}: the check`).toEqual([]);
    }
  } finally {
    await service.stop();
    await conduit.close();
  }
});

test("ASW1 (sol2 025, trial 100): at 1440 the summary's tables run the content's full width, and Save the change and Cancel have the usual gap between them", async ({ page }) => {
  const pack = await buildAssetsWithPack();
  const token = "tok-admin-access-width";
  const conduit = await recordedConduit(RECORDED, token);
  const service = await startQueueService(pack, conduit.url, token);
  try {
    await page.goto(`${service.base}/session/sign-in`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${service.base}/admin?section=sign-in-access`);
    const widths = await page.evaluate(() => {
      const main = document.querySelector("main") as HTMLElement;
      const style = getComputedStyle(main);
      const room = main.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      return { room, tables: ["access-values", "access-defaults"].map((id) => (document.getElementById(id) as HTMLElement).getBoundingClientRect().width) };
    });
    for (const w of widths.tables) expect(w, `a table of ${w} px in a room of ${widths.room} px`).toBeGreaterThanOrEqual(widths.room - 2);
    await page.goto(`${service.base}/admin?section=sign-in-access&change=org_unit`);
    await page.getByLabel("From Microsoft Entra ID").check();
    await page.getByRole("button", { name: "Continue" }).click();
    const save = await page.getByRole("button", { name: "Save the change" }).boundingBox();
    const cancel = await page.getByRole("link", { name: "Cancel" }).boundingBox();
    expect(save && cancel && cancel.x - (save.x + save.width), "the gap between Save the change and Cancel").toBeGreaterThanOrEqual(12);
  } finally {
    await service.stop();
    await conduit.close();
  }
});
