// The library's Ask panel with scripts off (UX foundations 1.8.0; 0.7.6 F6; the library's pattern 2 rule): every part works with no script.
// The sample page is `../uxAskPanelPage.ts`'s; with scripts on it is `../keyboard/ask-panel.spec.ts`.
//   KO1  the composer: the chips are labelled selects (a model that may not answer disabled, with its reason); the question typed; Enter on
//        Ask posts the choices with the anti-forgery token
//   KO2  the versions: every version shown, each reachable from its tab link by Tab and Enter
//   KO3  Sources closed until opened; a source number is a link to its source, followed by Enter
//   KO4  How this was answered opens by keyboard with its drawing and its text; Wrong? posts the mark
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ORIGIN, SAMPLE_PATH, openSample } from "../uxAskPanelPage.js";

async function tabTo(page: Page, target: Locator, limit = 120): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the Ask panel with scripts off", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => {
    await openSample(page, false);
  });

  test("KO1: the composer is a whole form: labelled selects for the chips, the question, and Ask posting with the token", async ({ page }) => {
    await expect(page.locator("button[aria-haspopup=listbox]")).toHaveCount(0);
    const model = page.getByRole("combobox", { name: "Model" });
    await expect(model).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Reading" })).toBeVisible();
    await expect(model.locator("option[value=gemini]")).toBeDisabled();
    await expect(model.locator("option[value=gemini]")).toHaveText("Gemini Flash – Leaves this service. Not for this case: a dataset in it does not allow data to leave this service.");
    await expect(page.getByText("Questions and answers are recorded and may be reviewed.")).toBeVisible();
    await tabTo(page, page.getByRole("textbox", { name: "Your question" }));
    await page.keyboard.type("Who else called?");
    await tabTo(page, page.getByRole("button", { name: "Ask", exact: true }));
    await page.keyboard.press("Enter");
    await expect(page.locator("#posted-to")).toHaveText("/sample/ask");
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&conversation_id=conversation-1&engine=recommended&read_from=selection&question=Who+else+called%3F");
  });

  test("KO2: every version is shown, and each is reached from its tab link by Tab and Enter", async ({ page }) => {
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.locator("#turn-1-v1")).toBeVisible();
    await expect(page.locator("#turn-1-v2")).toBeVisible();
    const link = page.getByRole("link", { name: "Version 1", exact: true });
    await tabTo(page, link);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${ORIGIN}${SAMPLE_PATH}#turn-1-v1`);
    const two = page.getByRole("link", { name: "Version 2 (revised)" });
    await tabTo(page, two);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${ORIGIN}${SAMPLE_PATH}#turn-1-v2`);
  });

  test("KO3: Sources is closed until opened; a source number is a link to its source, followed by Enter", async ({ page }) => {
    const sources = page.locator("#turn-1-v1 details[data-ask-sources]");
    await expect(sources).not.toHaveAttribute("open", /.*/);
    await expect(sources.getByText("Wing F search note.pdf")).toBeHidden();
    const number = page.locator("#turn-1-v1").getByRole("link", { name: "Source [1]: Wing F search note.pdf" });
    await tabTo(page, number);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${ORIGIN}${SAMPLE_PATH}#turn-1-v1-src-1`);
    await expect(sources).toHaveAttribute("open", /.*/);
    await expect(sources.getByText("Wing F search note.pdf")).toBeVisible();
  });

  test("KO4: How this was answered opens by keyboard with its drawing and text; Wrong? posts the mark", async ({ page }) => {
    const trace = page.locator("#turn-1-v1 details[data-ask-trace]");
    await tabTo(page, trace.locator("summary").first());
    await page.keyboard.press("Enter");
    await expect(trace.getByRole("img", { name: "How this was answered, as a drawing. The same content is available as text." })).toBeVisible();
    const asText = trace.locator("details[data-ask-as-text]");
    await tabTo(page, asText.locator("summary"));
    await page.keyboard.press("Enter");
    await expect(asText.getByText("PIN calls extract.csv (Document, read, not cited)")).toBeVisible();
    await tabTo(page, page.locator("#turn-1-v1").getByRole("button", { name: "Wrong?" }));
    await page.keyboard.press("Enter");
    await expect(page.locator("#posted")).toHaveText("_csrf=sample-anti-forgery-token&question_id=turn-1&wrong=true");
  });
});
