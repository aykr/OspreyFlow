// The GOV.UK tree's boards page with scripts switched off (slice GG4a; ADR-152 decision 6 and invariant I4; `CLAUDE.md` rule 13; scenario
// BD15), and its three writes (slice GG4c; BD29): the same pages, the same stops in the same order, and each link and form still does
// what it says, because the page needs no script.
// `../keyboard/boards.spec.ts` is the same walk with scripts on.
import { expect, test } from "@playwright/test";

import { buildScratchAssets, viaProxy } from "../helpServer.js";
// Told apart by the element, not its words: the case bar's words box and the new-board name are both "input: " (0.7.5 batch 8).
import { patternTabOrder as tabOrder } from "../patternsServer.js";
import type { Assets } from "../helpServer.js";
import { BOARD_TAB_ORDER, DRAWS, DRAW_LIST_TAB_ORDER, EMPTY_PATH, LIST_TAB_ORDER, QUAY_PATH, VIEW_WORLD, openBoards, withBoards, openTables } from "../boardsServer.js";
import { focusHeld, focusThenEnter } from "../focusThenEnter.js";

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildScratchAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});
test.use({ javaScriptEnabled: false });

test.describe("the boards page with scripts switched off", () => {
  test("BO1: both pages are complete and their stops come in the same order", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base);
      await expect(page.getByRole("table", { name: "Sketches in this case" }).getByRole("row")).toHaveCount(3);
      expect(await tabOrder(page)).toEqual(LIST_TAB_ORDER);
      await openBoards(page, base, QUAY_PATH);
      await expect(page.getByRole("heading", { level: 2, name: "Quay sketch", exact: true })).toBeVisible();
      // The board's picture is written by the server (GG4e1; scenario BD54): there with no script, and no stop of its own.
      await expect(page.getByRole("img", { name: "A picture of the sketch; the same items and links are in the tables below" })).toBeVisible();
      await expect(page.locator(".board-picture__item")).toHaveCount(2);
      expect(await tabOrder(page)).toEqual(BOARD_TAB_ORDER);
      // Folded under the picture, and opened by the summary's own Enter with no script as with one.
      await openTables(page);
      await expect(page.getByRole("table", { name: "Drawn items on this sketch" })).toBeVisible();
      await expect(page.getByRole("table", { name: "Loaded items on this sketch" })).toBeVisible();
      await expect(page.getByRole("table", { name: "Links on this sketch" })).toBeVisible();
    });
  });

  test("BO2: a board's link and every way back work by Enter with no script", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base);
      await focusThenEnter(page, page.getByRole("link", { name: "Empty start" }));
      await expect(page.getByRole("heading", { level: 2, name: "Empty start", exact: true })).toBeVisible();
      await expect(page.getByText("No items are shown on this sketch.")).toBeVisible();
      await focusThenEnter(page, page.getByRole("link", { name: "Back to this case's sketches" }));
      await expect(page.getByRole("heading", { level: 2, name: "Sketches in this case", exact: true })).toBeVisible();
      await focusThenEnter(page, page.getByRole("link", { name: "Back to this case" }));
      // The case's page is About this case, its name the caption above the heading (R54).
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this case");
      await expect(page.locator("[data-case-caption]")).toHaveText("Harbour watch");
      await focusThenEnter(page, page.getByRole("link", { name: "Sketches in this case" }));
      await expect(page.getByRole("heading", { level: 2, name: "Sketches in this case", exact: true })).toBeVisible();
      await focusThenEnter(page, page.getByRole("link", { name: "Back to Home" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find anyone or anything in your cases");
    });
  });

  test("BO3: a board is made, shared and deleted by its forms, each by Enter, with no script", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base);
      expect(await tabOrder(page)).toEqual(DRAW_LIST_TAB_ORDER);
      await focusHeld(page, page.getByRole("textbox", { name: "Sketch name" }));
      await page.keyboard.type("Supply routes");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 2, name: "Supply routes", exact: true })).toBeVisible();
      await openBoards(page, base, EMPTY_PATH);
      await focusThenEnter(page, page.getByRole("button", { name: "Share with the case" }));
      await expect(page.getByRole("definition").first()).toHaveText("Visible to everyone in the case");
      await focusThenEnter(page, page.getByRole("link", { name: "Delete this sketch" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delete this sketch?");
      await focusThenEnter(page, page.getByRole("button", { name: "Delete sketch" }));
      await expect(page.getByRole("alert")).toContainText("The sketch was deleted.");
      await expect(page.getByRole("link", { name: "Supply routes" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Empty start" })).toHaveCount(0);
    }, DRAWS);
  });

  test("BO3b: with no script and a saved view in the case, the form offers none, and a board is made blank (FC1; REQ-071's view went)", async ({ page }) => {
    await withBoards(
      assets,
      async (base) => {
        await openBoards(page, base);
        await expect(page.getByText("Night berths")).toHaveCount(0);
        await page.getByRole("textbox", { name: "Sketch name" }).fill("From the berths");
        await page.getByRole("button", { name: "Make the sketch" }).click();
        await expect(page.getByRole("heading", { level: 2, name: "From the berths", exact: true })).toBeVisible();
        await openTables(page);
        await expect(page.getByRole("table", { name: "Loaded items on this sketch" })).toHaveCount(0);
      },
      DRAWS,
      VIEW_WORLD(),
    );
  });

  test("BO4: drawing completes by its forms with no script: an item added, then withdrawn after asking (slice GG4d, BD45)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, `${QUAY_PATH}&add=item&type=Organisation`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("New Organisation");
      await page.getByRole("textbox", { name: "The organisation's name" }).focus();
      await page.keyboard.type("Harbour Lines Ltd");
      // 071: the marking is the drop-down (UX21 M8): its empty first choice, then the arrow key to the lowest, OFFICIAL.
      await page.getByRole("combobox", { name: "Handling marking" }).first().focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("combobox", { name: "Handling marking" }).first()).toHaveValue("OFFICIAL");
      for (const [part, grade] of [["Source", "B"], ["Intelligence", "2"], ["Handling", "1"]] as const) {
        // A grade's parts are radios since 0.7.5 (batch 3, REQ-006).
        await page.getByRole("group", { name: part, exact: true }).getByRole("radio", { name: grade, exact: true }).focus();
        await page.keyboard.press("Space");
      }
      await page.getByRole("textbox", { name: "Source note" }).focus();
      await page.keyboard.type("Companies register");
      await focusThenEnter(page, page.getByRole("button", { name: "Add to sketch" }));
      await expect(page.getByRole("alert")).toContainText("Harbour Lines Ltd added to the sketch, with a watch for it.");
      await focusThenEnter(page, page.getByRole("link", { name: "Withdraw Harbour Lines Ltd" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Withdraw Harbour Lines Ltd?");
      await focusThenEnter(page, page.getByRole("button", { name: "Withdraw it" }));
      await expect(page.getByRole("alert")).toContainText("Harbour Lines Ltd withdrawn. It is kept in the audit.");
    }, DRAWS);
  });

  test("BO12 (ET-S, 0.7.7): a new type is proposed by its GET form and its item's form with no script, each by Enter", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, `${QUAY_PATH}&add=item`);
      await page.getByRole("textbox", { name: "Another type" }).focus();
      await page.keyboard.type("Drone");
      await focusThenEnter(page, page.getByRole("button", { name: "Continue" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("New Drone");
      await page.getByRole("group", { name: "What kind of thing is it?" }).getByRole("radio", { name: "Object: a thing, such as a device or a vehicle" }).focus();
      await page.keyboard.press("Space");
      await page.getByRole("textbox", { name: "Why is a new type needed?" }).focus();
      await page.keyboard.type("Seen over the wall twice");
      await page.getByRole("textbox", { name: "The drone's name" }).focus();
      await page.keyboard.type("Grey quadcopter");
      await page.getByRole("combobox", { name: "Handling marking" }).first().focus();
      await page.keyboard.press("ArrowDown");
      for (const [part, grade] of [["Source", "B"], ["Intelligence", "2"], ["Handling", "1"]] as const) {
        await page.getByRole("group", { name: part, exact: true }).getByRole("radio", { name: grade, exact: true }).focus();
        await page.keyboard.press("Space");
      }
      await page.getByRole("textbox", { name: "Source note" }).focus();
      await page.keyboard.type("Wing officer report");
      await focusThenEnter(page, page.getByRole("button", { name: "Add to sketch" }));
      await expect(page.getByRole("alert")).toContainText("Grey quadcopter added to the sketch, with a watch for it.");
    }, [...DRAWS, "propose_types"]);
  });

  test("BO5: Not the same is decided by its link and its form with no script (slice GG4f1, BD68)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await openTables(page);
      await focusThenEnter(page, page.getByRole("link", { name: "Not the same: Tall man and Tom Mann" }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tall man and Tom Mann are not the same?");
      await focusThenEnter(page, page.getByRole("button", { name: "Yes, keep them apart" }));
      await expect(page.getByRole("alert")).toContainText("Kept apart: Tall man and Tom Mann are not the same.");
    }, DRAWS);
  });

  test("BO6: a picture is uploaded by its multipart form with no script (slice GG4f2, BD82)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, `${QUAY_PATH}&picture=i-k-tall`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("A picture of Tall man");
      // 071: the marking is the drop-down (UX21 M8): its empty first choice, then the arrow key to the lowest, OFFICIAL.
      await page.getByRole("combobox", { name: "Handling marking" }).first().focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("combobox", { name: "Handling marking" }).first()).toHaveValue("OFFICIAL");
      await page.getByRole("textbox", { name: "Source note" }).focus();
      await page.keyboard.type("Taken at the quay");
      await page.locator("#picture-file").setInputFiles({ name: "harbour.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
      await focusThenEnter(page, page.getByRole("button", { name: "Upload the picture" }));
      await expect(page.getByRole("alert")).toContainText("Picture added to Tall man.");
    }, DRAWS);
  });

  test("BO7: two items are submitted as the same by their form with no script (FC8 part 2)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await focusThenEnter(page, page.getByRole("button", { name: "Same as…", exact: true }));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Two items that are the same");
      await page.getByRole("group", { name: "First item", exact: true }).getByRole("radio", { name: "Tall man" }).check();
      await page.getByRole("group", { name: "Second item", exact: true }).getByRole("radio", { name: "Evening Tide" }).check();
      await focusThenEnter(page, page.getByRole("button", { name: "Submit as the same" }));
      await expect(page.getByRole("alert")).toContainText("Submitted as the same, for another person to check.");
    }, DRAWS);
  });

  test("BO8: a link of a new kind is drawn by its form with no script (FC8 part 2)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, `${QUAY_PATH}&add=link`);
      await page.getByRole("textbox", { name: "Or a new kind of link" }).fill("MET_AT_NIGHT");
      await page.getByRole("textbox", { name: "Why no kind of link fits" }).fill("No kind says they met at night.");
      await page.getByRole("group", { name: "From", exact: true }).getByRole("radio", { name: "Tall man" }).check();
      await page.getByRole("group", { name: "To", exact: true }).getByRole("radio", { name: "Evening Tide" }).check();
      await page.getByRole("textbox", { name: /What the link says|Label/ }).first().fill("Met at night");
      // UX21 M8: the shared marking drop-down, nothing chosen for the person.
      await page.locator('select[name="marking"]').first().selectOption({ index: 1 });
      await page.getByRole("textbox", { name: /Source note/ }).fill("Harbour log");
      for (const [part, grade] of [["Source", "C"], ["Intelligence", "3"], ["Handling", "1"]] as const) {
        await page.getByRole("group", { name: part, exact: true }).getByRole("radio", { name: grade, exact: true }).check();
      }
      await focusThenEnter(page, page.getByRole("button", { name: "Draw the link" }));
      await expect(page.getByRole("alert")).toContainText("Met at night drawn.");
    }, DRAWS);
  });

  test("BO9: an item is added to a board by its form with no script (FC9)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, "/cases/boards?case=k-harbour&place=k-mann");
      await page.getByRole("group", { name: "Which board", exact: true }).getByRole("radio", { name: "Empty start" }).check();
      await focusThenEnter(page, page.getByRole("button", { name: "Add to the board" }));
      await expect(page.getByRole("alert")).toContainText("Mann added to the board.");
    }, DRAWS);
  });

  test("BO11: an item already in the case is found by the search's GET and placed by its POST form, each by Enter, with no script (D-322)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, QUAY_PATH);
      await page.getByRole("textbox", { name: "Find an item already in this case" }).fill("Mann");
      await focusThenEnter(page, page.getByRole("button", { name: "Search", exact: true }).last());
      await expect(page).toHaveURL(/[?&]find=Mann(&|$)/);
      await focusThenEnter(page, page.getByRole("button", { name: "Place on the sketch Mann, Tom" }));
      await expect(page.getByRole("alert")).toContainText("Mann added to the board.");
    }, DRAWS);
  });

  test("BO12: an item from the dataset is taken off the sketch by its row's form, the confirm step saying how many links go, each by Enter, with no script (0.7.7 W7)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, QUAY_PATH);
      // With no script Show what is linked to it is shown, with its own choice of item; the panel's Take off this sketch waits for a script.
      await expect(page.locator("#board-expand")).toBeVisible();
      await expect(page.locator("#board-takeoff")).toBeHidden();
      await openTables(page);
      await focusThenEnter(page, page.getByRole("button", { name: "Take off this sketch Evening Tide", exact: true }));
      await expect(page.getByRole("heading", { level: 1, name: "Take Evening Tide off this sketch?" })).toBeVisible();
      await expect(page.locator("main")).toContainText("1 link you drew to it on this sketch will be withdrawn with it.");
      await focusThenEnter(page, page.getByRole("button", { name: "Take it off and withdraw the link", exact: true }));
      await expect(page.getByRole("alert")).toContainText("Evening Tide is taken off this sketch. 1 link drawn to it was withdrawn with it.");
      await expect(page.locator(".board-picture__item")).toHaveCount(1);
    }, DRAWS);
  });

  test("BO10: evidence is attached by its form with no script (FC9)", async ({ page }) => {
    await withBoards(assets, async (base) => {
      await openBoards(page, base, "/cases/boards?case=k-harbour&board=k-quay&evidence=k-mann");
      await page.getByLabel("File").setInputFiles({ name: "Cell door.png", mimeType: "image/png", buffer: Buffer.from("photo") });
      await page.getByRole("textbox", { name: "What it shows" }).fill("The cell door forced");
      await page.getByLabel("Handling marking", { exact: true }).selectOption("OFFICIAL");
      for (const [part, grade] of [["Source", "C"], ["Intelligence", "3"], ["Handling", "1"]] as const) {
        await page.getByRole("group", { name: part, exact: true }).getByRole("radio", { name: grade, exact: true }).check();
      }
      await focusThenEnter(page, page.getByRole("button", { name: "Attach" }));
      await expect(page.getByRole("alert")).toContainText("Evidence attached to Mann.");
    }, DRAWS);
  });

  // FE3 (R94): with no script, Arrange is the same form; the module's hint and the drop's form stay hidden and are never a stop; an item
  // added at a place is the address's own (`&x=`, `&y=`), carried to the type's form.
  test("BO8: Arrange, and its Undo, complete by their forms with no script; the hint and the drop's form are not shown; a place in the address reaches the form", async ({ page }) => {
    const layoutCalls: string[] = [];
    const world = { ...(JSON.parse(JSON.stringify(VIEW_WORLD())) as ReturnType<typeof VIEW_WORLD>), layout_calls: layoutCalls };
    await withBoards(
      assets,
      async (base) => {
        await openBoards(page, base, QUAY_PATH);
        await expect(page.locator("#board-hint")).toBeHidden();
        await expect(page.locator("#board-drop")).toBeHidden();
        const dropFields = page.locator("#board-drop input:not([type='hidden']), #board-drop select, #board-drop textarea, #board-drop button");
        expect(await dropFields.count()).toBeGreaterThan(3);
        expect(await dropFields.evaluateAll((els) => els.every((el) => (el as HTMLElement).offsetParent === null))).toBe(true);
        await page.getByRole("radio", { name: "Hierarchy" }).focus();
        await page.keyboard.press("Space");
        // Arrange's own choice of its top item (the panel's Show what is linked to it names the same items: 0.7.7 W7).
        await page.locator("form.board-arrange").getByRole("radio", { name: "Tall man" }).focus();
        await page.keyboard.press("Space");
        await focusThenEnter(page, page.getByRole("button", { name: "Arrange", exact: true }));
        await expect(page.getByRole("alert")).toContainText("The sketch is arranged: Hierarchy.");
        expect(layoutCalls).toHaveLength(1);
        const sent = (JSON.parse(layoutCalls[0] as string) as { positions: Record<string, { y: number }> }).positions;
        expect(sent["k-tall"]?.y).toBeLessThan(sent["k-vessel"]?.y as number);
        // The owner's ruling (a) of 6 December: Undo is a plain form too. It puts back the places the board had, once.
        await expect(page.locator("#board-undo")).toContainText("Undo puts the sketch back as it was before Hierarchy.");
        await focusThenEnter(page, page.getByRole("button", { name: "Undo", exact: true }));
        await expect(page.getByRole("alert")).toContainText("Undone: the sketch is back as it was before Hierarchy.");
        expect(layoutCalls).toHaveLength(2);
        await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
        await openBoards(page, base, `${QUAY_PATH}&add=item&x=0.4&y=0.7`);
        await focusThenEnter(page, page.getByRole("link", { name: "Person", exact: true }));
        await expect(page.locator("form input[name='x']")).toHaveValue("0.4");
        await expect(page.locator("form input[name='y']")).toHaveValue("0.7");
      },
      DRAWS,
      world,
    );
  });
});
