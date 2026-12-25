// The person page with scripts switched off (W2, 0.7.7; hand-off 014; ADR-152 decision 6 and invariant I4; `CLAUDE.md` rule 13): the same
// page, whole, reached from a search result by Enter, with the same own stops in the same order, and every action a plain link followed by
// Enter. `../keyboard/person.spec.ts` is the keyboard's walk with scripts on.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
import type { Assets } from "../helpServer.js";
import { focusThenEnter } from "../focusThenEnter.js";
import { HOLDER, PERSON_ACTIONS, PERSON_OWN_STOPS, PERSON_PATH, SEARCH_PATH, bringByKeyboard, holdsRun, openAt, personReads, withPerson } from "../personServer.js";
import { fieldTabOrder } from "../searchServer.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.describe("the person page with scripts switched off", () => {
  test("PO1: from a search result by Enter, the page is whole: its heading, its parts, its records, the line about what is counted", async ({ page }) => {
    await withPerson(assets, async (base, conduit) => {
      await openAt(page, base, SEARCH_PATH);
      await focusThenEnter(page, page.getByRole("link", { name: "Records of Vance, Ryan" }));
      await expect(page).toHaveURL(new RegExp(`${escaped(PERSON_PATH)}$`));
      const main = page.locator("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText("Vance, Ryan");
      await expect(main.locator("[data-person-page]").getByRole("heading", { level: 2 })).toHaveText(["What the records say", "The records", "In your cases", "Linked to"]);
      await expect(main).toContainText("3 records, probably the same person");
      await expect(main).toContainText("Grouped at Balanced. Nothing is merged.");
      await expect(main.getByRole("table").getByRole("rowheader")).toHaveText(["Vance, Ryan", "R Vance", "Ryan VANCE"]);
      await expect(main).toContainText("Only records in cases you can open are listed or counted.");
      await expect(main).not.toContainText("Bring into this case");
      expect(personReads(conduit)).toEqual(["GET /v1/investigations/c-throw/people/p-ryan"]);
      const stops = await fieldTabOrder(page);
      expect(holdsRun(stops, PERSON_OWN_STOPS), stops.join("\n")).toBe(true);
    });
  });

  test("PO3 (018): with no script, Bring into this case is a plain form: reached by Enter, filled by Space, sent by Enter, one POST, a 303 and the banner once", async ({ page }) => {
    const brought: unknown[] = [];
    await withPerson(
      assets,
      async (base, conduit) => {
        await bringByKeyboard(page, base, focusThenEnter);
        expect(conduit.calls.filter((c) => c.method === "POST" && c.url.endsWith("/bring")).map((c) => `${c.method} ${c.url}`)).toEqual(["POST /v1/investigations/c-throw/people/p-ryancaps/bring"]);
        expect(brought).toEqual([{ anchor_id: "p-ryan", board_id: "b-mine", grading: { scheme: "3x5x2", source: "B", intelligence: "2", handling: "P" } }]);
      },
      HOLDER,
      brought,
    );
  });

  test("PO2: every action is a link that works with no script, followed by Enter", async ({ page }) => {
    await withPerson(assets, async (base) => {
      for (const action of PERSON_ACTIONS) {
        await openAt(page, base, PERSON_PATH);
        // The last of its name in `main`: the case bar above the page may name the case too.
        const link = page.locator("main").getByRole("link", { name: action.name, exact: true }).last();
        await expect(link, action.name).toBeVisible();
        await focusThenEnter(page, link);
        await expect(page, action.name).toHaveURL(new RegExp(`${escaped(action.to)}$`));
      }
    });
  });
});
