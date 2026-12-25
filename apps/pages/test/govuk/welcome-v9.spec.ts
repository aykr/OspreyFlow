// Seat 2's 065 item 1 (p03 Welcome; ADR-161): the Welcome after a first sign-in (`/start`) drawn with v9's numbers, measured from the frozen
// prototype's `errors.html#welcome` at 1440 and 1024 (the GOV.UK pack's stylesheet, as a deployment draws it):
//   * the intro: a 10px link-blue bar on its left only, on the light grey band (#f3f2f1), padded 12px 18px, 18px under it; its first line
//     with 6px under it; the heading's foot 16px;
//   * "Three things to start with" at 27px, the green "Go to your home page" level with it on the same row, carrying no margin of its own;
//   * the three steps 20px apart, each on the grey band under a 5px black rule along its top and no other edge, padded 14px 16px, its
//     title as v9's other titles; "This page shows the first time you sign in" 14px under them.
// The words and their order were v9's already (cowork 019, FC16); this is their look. Held, not drawn: v9 sets the intro's first line and the
// steps' titles at 21px, which is neither 16px nor a GOV.UK heading size, so the frame's C4 (`test/kit/frameChecks.ts`, the owner's frame
// ruling) refuses it, as `pages.css` holds the prototype's other such sizes; both stay at 19px, named in the ready report.
//
// Which test fails if it is broken (rule 12): the intro boxed all round or on the wrong grey, or its first line at 19px -> WV1; the start
// heading at 24px, or the button standing higher than the heading -> WV2; the steps boxed all round, on the wrong grey, or 16px apart -> WV3;
// a size off the frame's scale (C4) -> WV1 and WV3 (19px);
// the heading's foot or the closing line's gap not v9's -> WV4.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { byRole, casesConduit } from "./casesConduit.js";
import { KEYBOARD_CASES, KEYBOARD_DATASETS, KEYBOARD_VIEWS } from "./casesServer.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { main } from "../../server/start.js";
import { generateSecret } from "../support/secret.js";
import { bearer } from "../support/studioWorld.js";

const GREY = "rgb(243, 242, 241)";
const BLUE = "rgb(29, 112, 184)";
const BLACK = "rgb(11, 12, 12)";
/** The rights that open the Welcome's first set, the cases (`startsFor`: investigate and record_assessment), and a case to make. */
const ANALYST_RIGHTS = ["investigate", "record_assessment", "create_case"];

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

/** The pages server for the `govuk` tree against the cases fixture Conduit, signed in as an Analyst (its `GET /v1/me` names the role). */
async function withWelcome(page: Page, width: number, run: () => Promise<void>): Promise<void> {
  const token = bearer();
  const conduit = await casesConduit(
    byRole({
      readers: [{ token, unit: "keyboard-unit", rights: [...ANALYST_RIGHTS], levels: { "k-harbour": "author", "k-ferry": "viewer" }, hidden: ["k-ferry"], account: "acct-reader" }],
      cases: KEYBOARD_CASES,
      datasets: KEYBOARD_DATASETS,
      views: KEYBOARD_VIEWS,
    }),
  );
  const io = { log: () => undefined, error: () => undefined, exit: () => undefined };
  const running = await main(
    { OSPREY_PAGES_PORT: "0", OSPREY_PAGES_SESSION_SECRET: generateSecret(48), OSPREY_PAGES_TREE: "govuk", OSPREY_PAGES_CONDUIT_URL: conduit.url, OSPREY_PAGES_PUBLIC_ORIGIN: "https://osprey.test" },
    io,
    {
      store: new MemorySessionStore(),
      host: "127.0.0.1",
      assets,
      identityProvider: {
        async signIn() {
          return { subject: "sub-welcome", displayName: "Alex Example", accessToken: token, refreshToken: "not-used", idpSessionExpiresAt: Date.now() + 3_600_000 };
        },
      },
    },
  );
  if (!running) throw new Error("the pages server did not start");
  try {
    const base = `http://127.0.0.1:${running.port}`;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/session/sign-in`);
    await page.goto(`${base}/start`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to OspreyFlow");
    await run();
  } finally {
    await running.stop();
    await conduit.stop();
  }
}

for (const width of [1440, 1024]) {
  test(`WV1: the intro is v9's grey band with a blue bar on its left only, its first line 6px over the next, at ${width}`, async ({ page }) => {
    await withWelcome(page, width, async () => {
      const intro = await page.evaluate(() => {
        const box = getComputedStyle(document.querySelector("main .welcome-intro")!);
        const first = getComputedStyle(document.querySelector("main .welcome-intro__purpose")!);
        return {
          background: box.backgroundColor,
          left: box.borderLeft,
          top: box.borderTopWidth,
          right: box.borderRightWidth,
          bottom: box.borderBottomWidth,
          padding: box.padding,
          margin: box.marginBottom,
          first: first.fontSize,
          firstFoot: first.marginBottom,
        };
      });
      expect(intro).toEqual({ background: "rgb(243, 242, 241)", left: `10px solid ${BLUE}`, top: "0px", right: "0px", bottom: "0px", padding: "12px 18px", margin: "18px", first: "19px", firstFoot: "6px" });
      expect(intro.background).toBe(GREY);
    });
  });

  test(`WV2: "Three things to start with" is 27px and the way home stands level with it, at ${width}`, async ({ page }) => {
    await withWelcome(page, width, async () => {
      const row = await page.evaluate(() => {
        const h2 = document.querySelector("main .welcome-start__heading")!;
        const button = document.querySelector("main .welcome-start__home .govuk-button")!;
        const a = h2.getBoundingClientRect();
        const b = button.getBoundingClientRect();
        return { size: getComputedStyle(h2).fontSize, margin: getComputedStyle(button).margin, middles: Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)), sameRow: b.top < a.bottom && a.top < b.bottom };
      });
      expect(row.size).toBe("27px");
      expect(row.margin).toBe("0px");
      expect(row.sameRow, JSON.stringify(row)).toBe(true);
      expect(row.middles, JSON.stringify(row)).toBeLessThanOrEqual(3);
    });
  });

  test(`WV3: the three steps sit 20px apart on the grey band, each under a 5px black rule and no other edge, at ${width}`, async ({ page }) => {
    await withWelcome(page, width, async () => {
      const steps = await page.evaluate(() => {
        const list = document.querySelector("main .welcome-steps")!;
        return {
          gap: getComputedStyle(list).columnGap,
          each: Array.from(list.querySelectorAll(":scope > li")).map((li) => {
            const s = getComputedStyle(li);
            return { top: s.borderTop, left: s.borderLeftWidth, right: s.borderRightWidth, bottom: s.borderBottomWidth, background: s.backgroundColor, padding: s.padding, title: getComputedStyle(li.querySelector("h3")!).fontSize };
          }),
        };
      });
      expect(steps.gap).toBe("20px");
      expect(steps.each).toHaveLength(3);
      for (const s of steps.each) expect(s).toEqual({ top: `5px solid ${BLACK}`, left: "0px", right: "0px", bottom: "0px", background: GREY, padding: "14px 16px", title: "19px" });
    });
  });

  test(`WV4: the heading's foot is 16px and the closing line sits 14px under the steps, at ${width}`, async ({ page }) => {
    await withWelcome(page, width, async () => {
      const gaps = await page.evaluate(() => ({
        h1: getComputedStyle(document.querySelector("main h1")!).marginBottom,
        reopen: Math.round(document.querySelector("main .welcome-reopen")!.getBoundingClientRect().top - document.querySelector("main .welcome-steps")!.getBoundingClientRect().bottom),
      }));
      expect(gaps).toEqual({ h1: "16px", reopen: 14 });
    });
  });
}

// The page's task by keyboard and by mouse (the screen rule's function check): Enter on "Go to your home page" opens Home; a click on the
// first step's "Your cases" opens Your cases. Which test fails if it is broken: the way home or a step's link lost or misdirected -> WV5.
test("WV5: Enter on the way home opens Home, and a click on Your cases opens Your cases", async ({ page }) => {
  await withWelcome(page, 1440, async () => {
    const start = page.url();
    await page.getByRole("button", { name: "Go to your home page" }).or(page.getByRole("link", { name: "Go to your home page" })).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new URL("/", start).href);
    await page.goto(start);
    await page.locator("main .welcome-steps").getByRole("link", { name: "Your cases", exact: true }).click();
    await expect(page).toHaveURL(new URL("/cases", start).href);
  });
});
