// Seat 2's 065 item 1 (p08 Help; ADR-161): Help's landing drawn with v9's numbers and words, measured from the frozen prototype's
// `help.html` at 1440 and 1024 (the GOV.UK pack's stylesheet, as a deployment draws it):
//   * the heading's foot 20px; the lede "Guides for each part of OspreyFlow, and who to ask. New here?" with 24px under it, at GOV.UK's
//     lead size (v9 draws 22px, which the frame's C4 refuses: 24px is the nearest size it allows);
//   * the three explainers 30px apart, each under a 6px black rule, 12px over its title, the title 4px over its words;
//   * each section heading at 27px, 32px over it and 14px under it; the guides' list indented 40px;
//   * the guides in v9's words, each shown only to a person whose rights open the place the guide is for (D-225: hidden, not disabled; the
//     Conduit's `/v1/guides/{guide}` refuses anyone else);
//   * Getting help in v9's words, and v9's About this service: About OspreyFlow, the accessibility statement and cookies.
// What the page draws that v9 does not (the reference: places, roles, levels, teams, rights and keys) is unchanged, for the owner.
//
// Which test fails if it is broken (rule 12): the heading's foot, the lede's words, size or gap not v9's -> HV1; the explainers' rule,
// gap or padding not v9's -> HV2; a section heading at 24px, v9's gaps lost, or the list at GOV.UK's 20px -> HV3; a guide shown to a
// person whose rights do not open its place, or hidden from one whose rights do, or in other words -> HV4; Getting help in other words,
// or About this service missing -> HV5.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { openCases, withCases } from "./casesServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

async function withHelp(page: Page, width: number, who: "reader" | "everywhere", run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await withCases(
    assets,
    async (base) => {
      await openCases(page, base, "/help");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Help");
      await run();
    },
    who,
  );
}

for (const width of [1440, 1024]) {
  test(`HV1: the heading's foot is 20px and the lede is v9's words at the lead size, 24px over the explainers, at ${width}`, async ({ page }) => {
    await withHelp(page, width, "reader", async () => {
      const m = await page.evaluate(() => {
        const lede = document.querySelector("main h1 + p")!;
        const s = getComputedStyle(lede);
        const tiles = document.querySelector("main .app-tiles")!;
        return {
          foot: getComputedStyle(document.querySelector("main h1")!).marginBottom,
          words: (lede.textContent ?? "").replace(/\s+/g, " ").trim(),
          size: s.fontSize,
          gap: Math.round(tiles.getBoundingClientRect().top - lede.getBoundingClientRect().bottom),
        };
      });
      expect(m).toEqual({ foot: "20px", words: "Guides for each part of OspreyFlow, and who to ask. New here? Open the welcome page again", size: "24px", gap: 24 });
    });
  });

  test(`HV2: the three explainers sit 30px apart, each under a 6px black rule with v9's padding, at ${width}`, async ({ page }) => {
    await withHelp(page, width, "reader", async () => {
      const m = await page.evaluate(() => {
        const list = document.querySelector("main .app-tiles")!;
        return {
          gap: getComputedStyle(list).columnGap,
          each: Array.from(list.querySelectorAll(":scope > .app-tile")).map((li) => {
            const s = getComputedStyle(li);
            return { rule: s.borderTop, top: s.paddingTop, title: getComputedStyle(li.querySelector("h2")!).marginBottom };
          }),
        };
      });
      expect(m.gap).toBe("30px");
      expect(m.each).toHaveLength(3);
      for (const e of m.each) expect(e).toEqual({ rule: "6px solid rgb(11, 12, 12)", top: "12px", title: "4px" });
    });
  });

  test(`HV3: each section heading is 27px with v9's gaps, and the guides' list is indented 40px, at ${width}`, async ({ page }) => {
    await withHelp(page, width, "reader", async () => {
      const m = await page.evaluate(() => {
        const h2 = Array.from(document.querySelectorAll("main h2")).find((h) => h.textContent?.trim() === "Full guides")!;
        const s = getComputedStyle(h2);
        return { size: s.fontSize, top: s.marginTop, bottom: s.marginBottom, indent: getComputedStyle(h2.nextElementSibling!).paddingLeft };
      });
      expect(m).toEqual({ size: "27px", top: "32px", bottom: "14px", indent: "40px" });
    });
  });
}

test("HV4: the guides are v9's words, each shown only to a person whose rights open its place", async ({ page }) => {
  const guides = async (): Promise<string[]> =>
    page.evaluate(() => {
      const h2 = Array.from(document.querySelectorAll("main h2")).find((h) => h.textContent?.trim() === "Full guides")!;
      return Array.from(h2.nextElementSibling!.querySelectorAll("a")).map((a) => `${(a.textContent ?? "").trim()} ${a.getAttribute("href")}`);
    });
  // Investigate alone opens Analyse networks, the analyst's guide's place, and no other.
  await withHelp(page, 1440, "reader", async () => {
    expect((await guides()).filter((g) => g.includes("/v1/guides/"))).toEqual(["Analyst guide (PDF) /v1/guides/user"]);
  });
  // Every place: every guide.
  await withHelp(page, 1440, "everywhere", async () => {
    expect((await guides()).filter((g) => g.includes("/v1/guides/"))).toEqual([
      "Analyst guide (PDF) /v1/guides/user",
      "Data engineer guide (PDF) /v1/guides/developer",
      "Administration guide (PDF) /v1/guides/administration",
    ]);
  });
});

test("HV5: Getting help in v9's words, then v9's About this service with its three links", async ({ page }) => {
  await withHelp(page, 1440, "reader", async () => {
    const main = page.getByRole("main");
    await expect(main.getByText("If something isn't working, or you need a role you don't have, ask an administrator.", { exact: true })).toHaveCount(1);
    const about = main.getByRole("heading", { level: 2, name: "About this service", exact: true });
    await expect(about).toHaveCount(1);
    const links = await page.evaluate(() => {
      const h2 = Array.from(document.querySelectorAll("main h2")).find((h) => h.textContent?.trim() === "About this service")!;
      return Array.from(h2.nextElementSibling!.querySelectorAll("a")).map((a) => `${(a.textContent ?? "").trim()} ${a.getAttribute("href")}`);
    });
    expect(links).toEqual(["About OspreyFlow /about", "Accessibility statement /accessibility-statement", "Cookies /accessibility-statement#cookies"]);
  });
});

// 068 (the owner's D-272): Help's reference moves to a page of its own behind one link on the landing, so the landing is v9's. Nothing is
// removed: the same sections, the same anchors, the user guide's link. Which test fails if it is broken: a reference section left on the
// landing, the link missing or elsewhere, a section or anchor lost on the new page, or the user guide's link gone -> HV6.
const REFERENCE_ANCHORS = ["help-places", "help-roles", "help-levels", "help-teams", "help-rights", "keys"];

test("HV6: the landing holds no reference, one link opens Roles, teams and rights, and that page holds every section at its old anchor", async ({ page }) => {
  await withHelp(page, 1440, "reader", async () => {
    const main = page.getByRole("main");
    for (const id of REFERENCE_ANCHORS) await expect(main.locator(`[id="${id}"]`)).toHaveCount(0);
    const link = main.getByRole("link", { name: "Roles, teams and rights", exact: true });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute("href", "/help/roles");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/help\/roles$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Roles, teams and rights");
    for (const id of REFERENCE_ANCHORS) await expect(main.locator(`h2[id="${id}"]`)).toHaveCount(1);
    await expect(main.getByRole("link", { name: "Read the user guide (PDF)" })).toHaveAttribute("href", "/v1/guides/user");
    await expect(main.getByRole("link", { name: "Back to Help" })).toHaveAttribute("href", "/help");
  });
});
