// The Prison Intelligence walkthrough's pictures and its silent video (DEMO_GUIDE.md part 1; the owner, 13 December 2026).
//
// Played on a deployment by `scripts/capture_walkthrough.py`, which reads `docs/walkthrough/shots.yaml` and hands it here as JSON
// (`OSPREY_CAPTURE_SHOTS`). For each chapter, in the storyline's order, one recorded browser context (the clip), and for each shot in it:
// - the persona's session (`OSPREY_CAPTURE_STATE_<PERSONA>`, made by the sign-in test below and deleted by the wrapper after the last
//   shot);
// - the page and the shot's actions;
// - **the check**: every callout's element is found and visible. If one is not, the shot fails by its id and callout and no picture is
//   written, so a guide never shows a stale picture;
// - the numbered boxes drawn on the page, the screenshot written to `OSPREY_CAPTURE_OUT/<id>.png`, the boxes taken away;
// - a caption bar for the video, "Chapter N · step: one line", in the guide's words, with the marking strip left visible.
// The chapters' clips and `clips.json` (chapter, steps, start seconds) go beside the pictures. A failed shot ends its chapter only (cowork
// 006): it is listed in `failed/failed.json` with its own picture in `failed/`, the other chapters still run, and the test fails by name.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";
import type { Browser, Locator, Page } from "@playwright/test";

interface Target {
  role?: string;
  name?: string;
  level?: number;
  text?: string;
  selector?: string;
}
interface Callout {
  n: number;
  target: Target;
  words: string;
}
interface Shot {
  id: string;
  persona: string;
  page: string;
  actions: string[];
  callouts: Callout[];
  alt: string;
  step: string;
  caption: string;
}
interface Chapter {
  n: string;
  title: string;
  shots: Shot[];
}
interface Plan {
  viewport: { width: number; height: number };
  callout_colour: string;
  ids: Record<string, string>;
  chapters: Chapter[];
}

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: the capture is run by scripts/capture_walkthrough.py`);
  return value;
};

const PLAN: Plan = JSON.parse(readFileSync(env("OSPREY_CAPTURE_SHOTS"), "utf8")) as Plan;
const OUT = env("OSPREY_CAPTURE_OUT");
/** Pauses so a reader can follow without sound (the owner's brief): after each action, and on each result. */
const AFTER_ACTION_MS = 1500;
const ON_RESULT_MS = 2500;

const path = (page: string): string => page.replace(/\{(\w+)\}/g, (_m, key: string) => PLAN.ids[key] ?? `{${key}}`);

function locate(page: Page, t: Target): Locator {
  // Only what is shown: a hidden match first in the page (a closed menu's "Site plans") must not be the one chosen (finding 38).
  if (t.selector) return page.locator(t.selector).filter({ visible: true }).first();
  if (t.text) return page.getByText(t.text, { exact: false }).filter({ visible: true }).first();
  if (t.role) {
    const options: { name?: string; level?: number } = {};
    if (t.name) options.name = t.name;
    if (t.level) options.level = t.level;
    return page.getByRole(t.role as Parameters<Page["getByRole"]>[0], options).filter({ visible: true }).first();
  }
  throw new Error("a callout names no target");
}

/** One action of the shot list: goto, click <role> <name>, fill <label> <text>, press <key>, wait <selector>, select <label> <option>. */
/** An action's own limit, as a callout's (runner finding W1): a missing target fails its shot, never the whole capture. */
const ACTION_MS = 15_000;

async function act(page: Page, action: string): Promise<void> {
  const [verb, ...rest] = action.split(" ");
  const tail = rest.join(" ");
  if (verb === "goto") await page.goto(path(tail));
  else if (verb === "click") {
    const [role, ...words] = rest;
    // "... with Shift" adds the item to what is chosen (a second item, for the selection bar).
    const shift = words.slice(-2).join(" ") === "with Shift";
    const name = (shift ? words.slice(0, -2) : words).join(" ");
    const click = { timeout: ACTION_MS, ...(shift ? { modifiers: ["Shift" as const] } : {}) };
    if (role === "label") await page.getByText(name, { exact: false }).filter({ visible: true }).first().click(click);
    // The whole name, exactly (finding 36: "New case" also matched the case "Walkthrough: a new case"); a name that starts with "~" is a
    // part of a long name (finding 37: an alert's link carries its whole sentence, with typographic quotes).
    else if (name.startsWith("~")) await page.getByRole(role as Parameters<Page["getByRole"]>[0], { name: name.slice(1), exact: false }).first().click(click);
    else await page.getByRole(role as Parameters<Page["getByRole"]>[0], { name, exact: true }).first().click(click);
  } else if (verb === "fill") {
    // "fill <label> = <text>" for a label of several words; "fill <label> <text>" for a one-word label.
    const [label, text] = tail.includes(" = ") ? [tail.slice(0, tail.indexOf(" = ")), tail.slice(tail.indexOf(" = ") + 3)] : [rest[0] ?? "", rest.slice(1).join(" ")];
    await page.getByLabel(label, { exact: true }).first().fill(text, { timeout: ACTION_MS });
  } else if (verb === "press") await page.keyboard.press(tail);
  else if (verb === "wait") await page.locator(tail).first().waitFor({ timeout: ACTION_MS });
  else if (verb === "select") {
    const [label, ...option] = rest;
    await page.getByLabel(label ?? "").first().selectOption({ label: option.join(" ") }, { timeout: ACTION_MS });
  } else throw new Error(`unknown action ${action}`);
  await page.waitForTimeout(AFTER_ACTION_MS);
}

/** The numbered boxes, drawn over the page in one layer that is taken away after the picture. */
async function draw(page: Page, boxes: { n: number; x: number; y: number; w: number; h: number }[]): Promise<void> {
  await page.evaluate(
    ({ boxes, colour }) => {
      const layer = document.createElement("div");
      layer.id = "walkthrough-callouts";
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "2147483646" });
      for (const b of boxes) {
        const box = document.createElement("div");
        Object.assign(box.style, {
          position: "fixed", left: `${b.x - 4}px`, top: `${b.y - 4}px`, width: `${b.w + 8}px`, height: `${b.h + 8}px`,
          border: `4px solid ${colour}`, boxSizing: "border-box",
        });
        const badge = document.createElement("div");
        badge.textContent = String(b.n);
        Object.assign(badge.style, {
          position: "fixed", left: `${Math.max(2, b.x - 18)}px`, top: `${Math.max(2, b.y - 18)}px`, width: "28px", height: "28px",
          borderRadius: "50%", background: colour, color: "#ffffff", font: "bold 16px/28px Arial, sans-serif", textAlign: "center",
        });
        layer.append(box, badge);
      }
      document.body.append(layer);
    },
    { boxes, colour: PLAN.callout_colour },
  );
}

async function caption(page: Page, words: string): Promise<void> {
  await page.evaluate((words) => {
    document.getElementById("walkthrough-caption")?.remove();
    const bar = document.createElement("div");
    bar.id = "walkthrough-caption";
    bar.setAttribute("aria-hidden", "true");
    bar.textContent = words;
    Object.assign(bar.style, {
      position: "fixed", left: "0", right: "0", bottom: "0", padding: "12px 24px", background: "#0b0c0c", color: "#ffffff",
      font: "bold 22px/1.3 Arial, sans-serif", zIndex: "2147483647", pointerEvents: "none",
    });
    document.body.append(bar);
  }, words);
}

/** Hides or shows the caption bar for the picture; does nothing when the bar is not there, and never waits. */
async function captionShown(page: Page, shown: boolean): Promise<void> {
  await page.evaluate((shown) => {
    const bar = document.getElementById("walkthrough-caption");
    if (bar !== null) bar.style.visibility = shown ? "visible" : "hidden";
  }, shown);
}

async function playShot(page: Page, shot: Shot): Promise<void> {
  await page.goto(path(shot.page));
  await caption(page, shot.caption);
  for (const action of shot.actions) await act(page, action);
  // An action that loads a new page takes the caption bar with it (W6): draw it again, so the clip keeps its words.
  if (shot.actions.length > 0) await caption(page, shot.caption);
  const boxes: { n: number; x: number; y: number; w: number; h: number }[] = [];
  for (const c of shot.callouts) {
    const found = locate(page, c.target);
    // The check: a callout whose element is not on the page fails the shot by name, and no picture is written.
    await expect(found, `${shot.id}: callout ${c.n} (${c.words}) is not on the page`).toBeVisible({ timeout: 15_000 });
    await found.scrollIntoViewIfNeeded();
    const at = await found.boundingBox();
    if (at === null) throw new Error(`${shot.id}: callout ${c.n} (${c.words}) has no box on the page`);
    boxes.push({ n: c.n, x: at.x, y: at.y, w: at.width, h: at.height });
  }
  await draw(page, boxes);
  await page.waitForTimeout(ON_RESULT_MS);
  // Never a locator here: a locator waits for its element, and a caption that is gone must not hold the capture (W6).
  await captionShown(page, false);
  await page.screenshot({ path: join(OUT, `${shot.id}.png`) });
  await captionShown(page, true);
  await page.evaluate(() => document.getElementById("walkthrough-callouts")?.remove());
}

/** A shot that could not be played: its step, its id and the first line of why (cowork 006: one failed shot never ends the capture). */
interface Failed {
  step: string;
  id: string;
  why: string;
}
const failures: Failed[] = [];

async function chapterClip(browser: Browser, chapter: Chapter): Promise<{ chapter: string; steps: string[]; starts: number[] }> {
  const clips = join(OUT, "clips");
  mkdirSync(clips, { recursive: true });
  const starts: number[] = [];
  const began = Date.now();
  let current: { persona: string; page: Page } | null = null;
  const done: Page[] = [];
  for (const shot of chapter.shots) {
    if (current === null || current.persona !== shot.persona) {
      const context = await browser.newContext({
        storageState: env(`OSPREY_CAPTURE_STATE_${shot.persona.toUpperCase()}`),
        viewport: PLAN.viewport,
        ignoreHTTPSErrors: true,
        locale: "en-GB",
        recordVideo: { dir: clips, size: PLAN.viewport },
      });
      current = { persona: shot.persona, page: await context.newPage() };
      done.push(current.page);
    }
    starts.push((Date.now() - began) / 1000);
    const page = (current as { page: Page }).page;
    try {
      await test.step(`${shot.step} ${shot.id}`, () => playShot(page, shot));
    } catch (error) {
      // The chapter stops at its first failed shot (its later shots build on it); the other chapters still run. The failure's own
      // picture is the page as it stood, the window's content only, so no address bar is in it.
      const why = (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
      failures.push({ step: shot.step, id: shot.id, why });
      await page.evaluate(() => document.getElementById("walkthrough-callouts")?.remove()).catch(() => undefined);
      await page.screenshot({ path: join(OUT, "failed", `${shot.id}.png`) }).catch(() => undefined);
      break;
    }
  }
  for (const [i, page] of done.entries()) {
    const video = page.video();
    await page.context().close();
    if (video) renameSync(await video.path(), join(clips, `chapter-${chapter.n}-${i + 1}.webm`));
  }
  return { chapter: `${chapter.n} ${chapter.title}`, steps: chapter.shots.map((s) => s.step), starts };
}

test.describe.configure({ mode: "serial" });

test("the walkthrough: every picture and every chapter's clip, each callout found", async ({ browser }) => {
  test.setTimeout(60 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const list: { chapter: string; steps: string[]; starts: number[] }[] = [];
  mkdirSync(join(OUT, "failed"), { recursive: true });
  for (const chapter of PLAN.chapters) list.push(await chapterClip(browser, chapter));
  writeFileSync(join(OUT, "clips", "clips.json"), `${JSON.stringify(list, null, 1)}\n`);
  writeFileSync(join(OUT, "failed", "failed.json"), `${JSON.stringify(failures, null, 1)}\n`);
  // Every chapter has run; the capture still fails, by name, when a shot could not be played.
  expect(failures.map((f) => `${f.step} ${f.id}: ${f.why}`)).toEqual([]);
});
