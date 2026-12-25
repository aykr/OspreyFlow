import { appendFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import { withCases } from "./casesServer.js";
import { withOwnership, CASE_ID as OWN } from "./ownershipServer.js";
import { withAssessment, ASSESSMENT_PATH } from "./assessmentServer.js";
import { withPatterns, CASE_ID as PC } from "./patternsServer.js";
import { withExplore, CASE_ID as EC } from "./exploreServer.js";
import { withAsk, ASK_PATH } from "./askServer.js";
import { withLive, LIVE_PATH } from "./liveGraphServer.js";
import { withCaseMap, TWELVE_PATH } from "./caseMapServer.js";
import { withTimeline, timelinePath, CASE_ID as TL } from "./timelineServer.js";
import { withBoards, BOARDS_PATH, QUAY_PATH } from "./boardsServer.js";
import { withDocuments, documentPath, CASE_ID as DC } from "./documentServer.js";
import { withDossiers, DOSSIERS_PAGE, withReportCanvas, REPORT_CANVAS_PAGE } from "./dossiersServer.js";
import { withSites, LIST_PATH, SITE_PATH } from "./sitesServer.js";
import { withViewer, CASE as VC } from "./viewerWorld.js";
import { reportsSeed } from "./reportsSeed.js";
import { goldenConduit, goldenReaders } from "../support/goldenConduit.js";
import { startQueueService } from "./alertQueueServer.js";

// Written to the machine's temporary folder, not a path on one person's Mac.
const OUT = join(process.env["TMPDIR"] ?? tmpdir(), "probe026b.jsonl");


type Entry = { id: string; path: string };

async function probe(browser: Browser, page: Page, base: string, entries: Entry[]): Promise<void> {
  await page.goto(`${base}/session/sign-in`);
  for (const e of entries) {
    const row: Record<string, unknown> = { id: e.id, path: e.path.replace(/\?.*/, "") };
    try {
      // 1. reflow at 320 wide
      await page.setViewportSize({ width: 320, height: 640 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const res = await page.goto(`${base}${e.path}`);
      row["status"] = res?.status();
      await page.waitForTimeout(800);
      row["reflow"] = await page.evaluate(() => {
        const doc = document.documentElement;
        const over = doc.scrollWidth - doc.clientWidth;
        const scrolls = (el: Element | null): boolean => {
          for (let n = el; n && n !== document.body; n = n.parentElement) {
            const s = getComputedStyle(n);
            if (["auto", "scroll", "hidden"].includes(s.overflowX) && (n as HTMLElement).scrollWidth > (n as HTMLElement).clientWidth) return true;
          }
          return false;
        };
        const offenders: string[] = [];
        const inFrame = (el: Element): boolean => !!el.closest(".app-case-menu, .govuk-header, .govuk-footer, nav");
        const cand: { w: number; d: string }[] = [];
        for (const el of Array.from(document.querySelectorAll("main *"))) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > 322 && !scrolls(el.parentElement) && !inFrame(el) && getComputedStyle(el).position !== "fixed") {
            cand.push({ w: Math.round(r.right), d: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + "." + String((el as HTMLElement).className || "").split(" ")[0] });
          }
        }
        cand.sort((a, b) => b.w - a.w);
        for (const c of cand.slice(0, 3)) offenders.push(c.d + "@" + c.w);
        const menu = document.querySelector(".app-case-menu");
        if (menu && menu.getBoundingClientRect().right > 322) offenders.push("FRAME:case-menu@" + Math.round(menu.getBoundingClientRect().right));
        if (doc.scrollWidth > doc.clientWidth && !offenders.length) offenders.push("unknown");
        return { pageOverflowPx: over, offenders };
      });
      // 2. reduced motion
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${base}${e.path}`);
      await page.waitForTimeout(700);
      row["motion"] = await page.evaluate(() =>
        document.getAnimations().filter((a) => a.playState === "running").map((a) => (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? "?").slice(0, 5),
      );
      await page.emulateMedia({ reducedMotion: "no-preference" });
      // 3. scripts off
      const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
      await viaProxy(ctx);
      const p2 = await ctx.newPage();
      await p2.goto(`${base}/session/sign-in`);
      const r2 = await p2.goto(`${base}${e.path}`);
      const html = await p2.content();
      row["noscript"] = {
        status: r2?.status(),
        mainChars: (await p2.locator("main").first().innerText().catch(() => "")).length,
        tables: await p2.locator("main table").count(),
        forms: await p2.locator("main form").count(),
        saysScripts: /script/i.test(await p2.locator("main").first().innerText().catch(() => "")),
        hasCanvasOnly: /<canvas/.test(html),
      };
      await ctx.close();
    } catch (err) {
      row["error"] = String(err).slice(0, 160);
    }
    appendFileSync(OUT, JSON.stringify(row) + "\n");
  }
}

test("probe", async ({ page, context, browser }) => {
  test.setTimeout(900_000);
  await viaProxy(context);
  const assets = await buildPackedAssets();
  await withCases(assets, async (base) => probe(browser, page, base, [
    { id: "p11 Your cases", path: "/cases" }, { id: "p12 New case", path: "/cases?new=1" }, { id: "p12b Start a drawing", path: "/cases?new=1&drawing=1" },
    { id: "p14 Case settings", path: "/cases?case=k-harbour&settings=1" }, { id: "p15 Case history", path: "/cases/history?case=k-harbour" },
    { id: "p13 About this case", path: "/cases?case=k-harbour" },
  ]), "creator");
  await withOwnership(assets, async (base) => probe(browser, page, base, [{ id: "p16 Ownership", path: `/cases/ownership?case=${OWN}` }]));
  await withAssessment(assets, async (base) => probe(browser, page, base, [{ id: "p18 Assessment", path: ASSESSMENT_PATH }]));
  await withPatterns(assets, async (base) => probe(browser, page, base, [{ id: "p20 Query builder", path: `/cases/patterns?case=${PC}` }, { id: "p21 Find paths", path: `/cases/paths?case=${PC}` }]));
  await withExplore(assets, async (base) => probe(browser, page, base, [{ id: "p25 Explore", path: `/cases/explore?case=${EC}` }, { id: "p19 Find connections", path: `/cases/connections?case=${EC}` }]));
  await withAsk(assets, async (base) => probe(browser, page, base, [{ id: "p23 Ask and chat", path: ASK_PATH }]));
  await withLive(assets, async (s) => probe(browser, page, s.base, [{ id: "p26 Live graph", path: LIVE_PATH }]));
  await withCaseMap(assets, async (s) => probe(browser, page, s.base, [{ id: "p27 Case map", path: TWELVE_PATH }]));
  await withTimeline(assets, async (base) => probe(browser, page, base, [
    { id: "p28b Timeline (over time)", path: timelinePath(TL, "time") },
  ]));
  await withBoards(assets, async (base) => probe(browser, page, base, [{ id: "p31 Board list", path: BOARDS_PATH }, { id: "p31b Board", path: QUAY_PATH }]));
  await withDocuments(assets, async (base) => probe(browser, page, base, [{ id: "p33 Documents", path: `/cases/documents?case=${DC}` }, { id: "p34 A document", path: documentPath("k-note") }]));
  await withDossiers(assets, async (base) => probe(browser, page, base, [{ id: "p35 Dossiers", path: DOSSIERS_PAGE }]));
  await withReportCanvas(assets, async (base) => probe(browser, page, base, [{ id: "p39 Report canvas", path: REPORT_CANVAS_PAGE }]), "alex", reportsSeed());
  await withSites(assets, async (s) => probe(browser, page, s.base, [{ id: "p30 Sites list", path: LIST_PATH }, { id: "p30b A site plan", path: SITE_PATH }]));
  await withViewer(assets, async (base) => probe(browser, page, base, [
    { id: "p38 Reports figures", path: `/reports?case=${VC}` }, { id: "p42 Published reports", path: `/reports/published?case=${VC}` },
  ]));
});

test("probe trends", async ({ page, context, browser }) => {
  test.setTimeout(300_000);
  await viaProxy(context);
  const assets = await buildPackedAssets();
  const routes = ["trend-routes"];
  const conduit = await goldenConduit(routes, Object.fromEntries(goldenReaders(routes).map((r, i) => [r, "tok-trends-" + i + "-" + r])));
  const service = await startQueueService(assets, conduit.url, conduit.tokens["trend-official"] as string);
  try {
    await probe(browser, page, service.base, [{ id: "p43 Trends", path: "/reports/trends?case=case-estuary" }, { id: "p43b A trend", path: "/reports/trends?case=case-estuary&trend=trend-ferry" }]);
  } finally {
    await service.stop();
    await conduit.stop();
  }
});
