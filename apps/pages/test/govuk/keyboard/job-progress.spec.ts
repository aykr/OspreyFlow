// The library's `jobProgress` by keyboard alone, scripts on (UX foundations 1.5.0; 0.7.6 F11, D-048; `CLAUDE.md` rule 13), on the sample
// page built in memory (`../jobProgressPage.ts`) with the real stylesheets and the module bundled. The browser's clock is Playwright's, so
// two seconds of polling are run on demand. No `page.mouse`, no `.click()`: Tab and Enter.
//   JK1  waiting, then running, then done: the button is reached by Tab and stays visible and aria-disabled, described by the state; the
//        status line (role status) says each state; done gives the result as a link that Tab reaches and Enter follows; the reads stop
//   JK2  failed: what went wrong said in words, the reads stop, the button pressable again
//   JK3  the press: Enter on the button sends the form once; while the page answers the button stays visible and the sending words are
//        said; a second Enter sends nothing; the page that comes back keeps the line current
//   JK4  with reduced motion asked for, and without, nothing in it moves (no transition, no animation)
// The same page with scripts off is `../scripts-off/job-progress.spec.ts`.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { JOBS, POLL_MS, RESULT_PATH, ORIGIN, openSample, served } from "../jobProgressPage.js";

async function tabTo(page: Page, target: Locator, limit = 30): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("Tab never reached the control");
}

const WAIT_WORDS = "Waiting for Harbour Small. A local model can take a few minutes. You can leave this page: the answer will be here.";

test.describe("the library's job progress by keyboard, scripts on", () => {
  test("JK1: waiting, running, done: the button stays, each state is said, the result is a link, and the reads stop", async ({ page }) => {
    const s = served([JOBS.waiting, JOBS.running, JOBS.running, JOBS.done]);
    await page.clock.install();
    await openSample(page, true, JOBS.waiting, s);
    const button = page.getByRole("button", { name: "Ask" });
    const line = page.getByRole("status");
    await tabTo(page, button);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toHaveAccessibleDescription(WAIT_WORDS);
    await expect(line).toHaveText(WAIT_WORDS);
    await expect(page.getByRole("link", { name: "See how it is going" })).toBeHidden();
    await page.clock.runFor(POLL_MS);
    await expect.poll(() => s.reads.length).toBe(1);
    await page.clock.runFor(POLL_MS);
    await expect(line).toHaveText("Harbour Small is answering.");
    await expect(button).toBeVisible();
    await expect(button).toBeFocused();
    await page.clock.runFor(POLL_MS);
    await page.clock.runFor(POLL_MS);
    await expect(line).toContainText("Answered.");
    await expect(button).toBeVisible();
    await expect(button).not.toHaveAttribute("aria-disabled", "true");
    const reads = s.reads.length;
    for (let i = 0; i < 4; i += 1) await page.clock.runFor(POLL_MS);
    expect(s.reads.length).toBe(reads);
    const result = page.getByRole("link", { name: "Read the answer" });
    await tabTo(page, result);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ORIGIN + RESULT_PATH);
  });

  test("JK2: failed: what went wrong is said in words and the reads stop", async ({ page }) => {
    const s = served([JOBS.failed]);
    await page.clock.install();
    await openSample(page, true, JOBS.running, s);
    await page.clock.runFor(POLL_MS);
    await expect(page.getByRole("status")).toContainText("No answer.");
    await expect(page.locator(".app-job__failure")).toHaveText("The model did not answer within 15 minutes. Nothing was saved.");
    const reads = s.reads.length;
    for (let i = 0; i < 4; i += 1) await page.clock.runFor(POLL_MS);
    expect(s.reads.length).toBe(reads);
    await expect(page.getByRole("button", { name: "Ask" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ask" })).not.toHaveAttribute("aria-disabled", "true");
  });

  test("JK3: Enter sends the form once; the button stays and the sending words are said until the page answers", async ({ page }) => {
    const s = served([JOBS.waiting]);
    let release: () => void = () => undefined;
    s.holdPost = new Promise((done) => {
      release = done;
    });
    // While the post is held the browser is navigating, and neither a locator nor `page.evaluate` reads the page until that ends, so the
    // page itself reports what it shows at each submit, after the module's own handler has run.
    const seen: { said: string; shown: boolean; off: string | null; focused: boolean; sent: boolean }[] = [];
    await page.exposeFunction("jobSeen", (snap: (typeof seen)[number]) => void seen.push(snap));
    await page.addInitScript(() => {
      window.addEventListener("submit", (event) => {
        const b = document.querySelector<HTMLElement>("[data-job-button]");
        const r = b?.getBoundingClientRect();
        (window as unknown as { jobSeen: (s: unknown) => void }).jobSeen({
          said: (document.querySelector("[role=status]")?.textContent ?? "").trim(),
          shown: b !== null && b !== undefined && b.closest("[hidden]") === null && getComputedStyle(b).visibility === "visible" && (r?.width ?? 0) > 0,
          off: b?.getAttribute("aria-disabled") ?? null,
          focused: document.activeElement === b,
          sent: !event.defaultPrevented,
        });
      });
    });
    await page.clock.install();
    await openSample(page, true, null, s);
    const button = page.getByRole("button", { name: "Ask" });
    await expect(page.getByRole("status")).toHaveText("");
    await tabTo(page, button);
    await expect(button).not.toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect.poll(() => seen.length).toBe(1);
    expect(seen[0]).toEqual({ said: WAIT_WORDS, shown: true, off: "true", focused: true, sent: true });
    await page.keyboard.press("Enter");
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1]).toMatchObject({ shown: true, sent: false });
    await expect.poll(() => s.posts.length).toBe(1);
    expect(s.posts[0]?.postData()).toContain("action=ask");
    release();
    await expect(page.getByRole("link", { name: "See how it is going" })).toBeHidden();
    await expect(page.getByRole("status")).toHaveText(WAIT_WORDS);
    expect(s.posts.length).toBe(1);
  });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test.describe(`the library's job progress with reduced motion ${reducedMotion}`, () => {
    test.use({ reducedMotion });
    test(`JK4: nothing in it moves (${reducedMotion})`, async ({ page }) => {
      await openSample(page, true, JOBS.waiting, served());
      const moving = await page.evaluate(() =>
        Array.from(document.querySelectorAll(".app-job, .app-job *"))
          .map((el) => getComputedStyle(el))
          .filter((s) => s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0)).length,
      );
      expect(moving).toBe(0);
    });
  });
}
