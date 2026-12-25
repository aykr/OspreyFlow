// The person page by keyboard alone, with scripts on (W2, 0.7.7; hand-off 014; `CLAUDE.md` rule 13). The page's actions are links, so the
// cases that prove it are: the page reached from a search result (the result's "Records of this person", by Enter), the tab order through
// the page's own stops, and each action followed by Enter to the existing page it names (Show on the graph, See why, each case, the ways
// back). No `page.mouse`, no `.click()`. The service is started for the `govuk` tree against a fixture Conduit that refuses what the real
// route refuses (`personConduit.ts`).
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

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.describe("the person page with scripts", () => {
  test("PK1: a person's search result opens the person page by Enter; the page's own stops come in its order", async ({ page }) => {
    await withPerson(assets, async (base, conduit) => {
      await openAt(page, base, SEARCH_PATH);
      const link = page.getByRole("link", { name: "Records of Vance, Ryan" });
      await expect(link).toHaveAttribute("href", PERSON_PATH);
      // Only the person's result offers it.
      await expect(page.getByRole("link", { name: /^Records of / })).toHaveCount(1);
      await focusThenEnter(page, link);
      await expect(page).toHaveURL(new RegExp(`${escaped(PERSON_PATH)}$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vance, Ryan");
      expect(personReads(conduit)).toEqual(["GET /v1/investigations/c-throw/people/p-ryan"]);
      const stops = await fieldTabOrder(page);
      expect(holdsRun(stops, PERSON_OWN_STOPS), stops.join("\n")).toBe(true);
    });
  });

  test("PK3 (018): Bring into this case is reached by Enter, says who will see the copy, is filled by Space and sent by Enter: one POST, then the page says so once", async ({ page }) => {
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

  test("PK2: every action of the page is followed by Enter to the page it names", async ({ page }) => {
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
