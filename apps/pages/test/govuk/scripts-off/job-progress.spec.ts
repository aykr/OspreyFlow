// The library's `jobProgress` with scripts off (UX foundations 1.5.0; 0.7.6 F11, D-048: "with scripts off, a status page"; the library's
// pattern 2 rule): the button submits the page's form as it does today, and the page that comes back is the status page. The sample page
// is `../jobProgressPage.ts`'s; with scripts on it is `../keyboard/job-progress.spec.ts`.
//   JO1  Enter on the button posts the form; the page that comes back has the job's state in words beside the button, which is still
//        there, and a link "See how it is going"; Enter on that link opens the status page, which says the job is done and links the
//        result; nothing reads the status address as JSON
//   JO2  the status page of a failed job says what went wrong in words, with no link to check again
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { JOBS, ORIGIN, RESULT_PATH, STATUS_PATH, openSample, served } from "../jobProgressPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

test.describe("the library's job progress with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("JO1: the button posts the form, the page that comes back is the status page, and its link shows how it is going", async ({ page }) => {
    const s = served([JOBS.waiting], JOBS.done);
    await openSample(page, false, null, s);
    const button = page.getByRole("button", { name: "Ask" });
    await tabTo(page, button);
    await page.keyboard.press("Enter");
    await expect.poll(() => s.posts.length).toBe(1);
    expect(s.posts[0]?.postData()).toContain("action=ask");
    await expect(page.getByRole("status")).toHaveText(
      "Waiting for Harbour Small. A local model can take a few minutes. You can leave this page: the answer will be here.",
    );
    await expect(button).toBeVisible();
    const see = page.getByRole("link", { name: "See how it is going" });
    await expect(see).toBeVisible();
    await tabTo(page, see);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + STATUS_PATH);
    await expect(page.getByRole("status")).toContainText("Answered.");
    await expect(page.getByRole("link", { name: "See how it is going" })).toHaveCount(0);
    const result = page.getByRole("link", { name: "Read the answer" });
    await tabTo(page, result);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + RESULT_PATH);
    expect(s.reads).toHaveLength(0);
  });

  test("JO2: a failed job's status page says what went wrong in words", async ({ page }) => {
    const s = served([JOBS.failed], JOBS.failed);
    await openSample(page, false, JOBS.running, s);
    await tabTo(page, page.getByRole("link", { name: "See how it is going" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + STATUS_PATH);
    await expect(page.getByRole("status")).toContainText("No answer.");
    await expect(page.getByText("The model did not answer within 15 minutes. Nothing was saved.")).toBeVisible();
    await expect(page.getByRole("link", { name: "See how it is going" })).toHaveCount(0);
    expect(s.reads).toHaveLength(0);
  });
});
