/**
 * What the GOV.UK tree's Runs walks share (slice IS5d1; scenario RN10 and RN11): the person (one case, a deployed pipeline whose run
 * yesterday held rows), the runs and the draft seeded on the fake, and React's keyboard cases (`apps/workspace/keyboard/
 * ingest-studio.spec.ts`: "a day's run report opens from its cell by keyboard", "a deployed pipeline is run from Runs by keyboard")
 * rebuilt for the page, on the GOV.UK service of `studioServer.ts`. No mouse: every step is a key. The service's clock is the real one,
 * so the runs are dated from today.
 */
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { FakeConduit, Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, CASE_ID, DATASET, caseRow } from "../support/studioWorld.js";
import { draft, seedPublish } from "./publishConduit.js";
import { focusedName } from "./studioDatasetMapWalk.js";
import { openStudio } from "./studioServer.js";

export const PATH = `/studio/runs?dataset=${DATASET}`;

const yesterday = (): Date => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - 1, 6, 0, 0));
const inWords = (when: Date): string =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(when).replace(",", "");

export function runsPerson(): Partial<Person> {
  return {
    cases: [caseRow({ domains: [] })],
    proposals: [],
    rights: [...ALL_RIGHTS, "schedule_pipelines", "verify_pipelines"],
    pipelines: [{ recipe_id: "r2", version: 2, status: "published", label: "Subscribers", dataset_id: DATASET, schedule_cron: null, schedule_watch: null }],
    runs: {
      r2: [
        {
          run_id: "w1",
          run_number: 1,
          items_added: 40,
          items_changed: 12,
          items_removed: 0,
          trigger: "schedule",
          started_at: yesterday().toISOString(),
          outcome: "succeeded",
          run_as: "analyst-1",
          withheld: false,
          rows_read: 120,
          nodes_created: 40,
          nodes_referenced: 12,
          rows_rejected: 0,
          rows_held: 2,
        },
      ],
    },
  };
}

export function seedRunsDrafts(conduit: FakeConduit): void {
  for (const person of conduit.people.values()) {
    seedPublish(person, { drafts: [draft({ recipe_id: "r2", label: "Subscribers", version: 2, status: "published", git_path: "recipes/r2/v2.yaml" })] });
  }
}

async function tabTo(page: Page, name: string): Promise<void> {
  let seen = "";
  for (let i = 0; i < 80 && seen !== name; i += 1) {
    await page.keyboard.press("Tab");
    seen = await focusedName(page);
  }
  expect(seen).toBe(name);
}

/** Yesterday's cell, which held rows, opened by Enter: that day's runs, in words. */
export async function openADaysRuns(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, PATH);
  const day = inWords(yesterday());
  await tabTo(page, `a: Subscribers, ${day}: needs a person`);
  await page.keyboard.press("Enter");
  const report = page.locator(".studio-runs-day");
  await expect(report).toContainText(`Subscribers · ${day}`);
  await expect(report).toContainText("06:00 UTC — schedule, as analyst-1: Succeeded: 120 rows read, 40 created, 12 referenced, 0 rejected, 2 held");
  // The frame's reads only: one read of the pipeline's runs for each page drawn.
  expect(conduit.calls.filter((c) => c.path.endsWith("/r2/runs")).length).toBe(2);
}

/** The list's run opened by Enter (0.7.5 group 1; scenario RL8, RL9): its page says what it did, and its held rows are one Enter away. */
export async function openARun(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, PATH);
  // 0.7.6 item 8.12 (v8; 023 point 3): the list names a run by its pipeline's number, and the pipeline for a screen reader.
  // sol2 012: the link's name carries the hint too.
  await tabTo(page, "a: Run 1, Subscribers. Open a run to see what it did and how to undo it.");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${base}/studio/runs?dataset=${DATASET}&pipeline=r2&run=w1`);
  // 088 (D-314; v9 screen 25): the run is the page's h1.
  await expect(page.getByRole("heading", { level: 1, name: "Run 1: Subscribers" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Added 40");
  await expect(page.locator("main")).toContainText("Items added 40");
  await expect(page.locator("main")).toContainText("Undo this run");
  // Its held rows are one more stop: Enter on it leaves for them.
  await tabTo(page, "a: Review its held rows");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${base}/studio/runs/held?dataset=${DATASET}`);
  // Nothing is written by any of it.
  expect(conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
}

/** A pipeline's Run now or schedule followed to the Deploy page, and run there. */
export async function runNowFromRuns(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, PATH);
  await tabTo(page, "a: Run now or schedule Subscribers (v2)");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${base}/studio/publish?dataset=${DATASET}&pipeline=r2`);
  // sol2 006: Run now is Test, then load: the Test, then the run.
  await tabTo(page, "button: Test, then load");
  await page.keyboard.press("Enter");
  await expect(page.locator("main .govuk-notification-banner__content")).toContainText("Ran: load load-7.");
  expect(conduit.calls.filter((c) => c.method === "POST" && c.path.endsWith("/r2/run"))).toHaveLength(1);
}

/** The walk's person with Revert loads, and the run having made a load: what Undo this run needs (0.7.6 item 8.14p). */
export function undoPerson(): Partial<Person> {
  const base = runsPerson();
  const runs = base.runs as Record<string, Record<string, unknown>[]>;
  return { ...base, rights: [...(base.rights ?? []), "revert_loads"], runs: { r2: (runs["r2"] ?? []).map((r) => ({ ...r, edges_created: 55, load_id: "load-w1" })) } };
}

/** A run opened, and undone by its button (0.7.6 item 8.14p; scenario RL11): one Enter, one post, and the page says it was done. */
export async function undoARun(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, `${PATH}&pipeline=r2&run=w1`);
  // 077 (D-284; v9): why, typed in the box above the red button, then the button by Tab.
  await tabTo(page, "textarea: Why are you undoing it?");
  await page.keyboard.type("Loaded the wrong week's file.");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveText("Undo this run");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${base}/studio/runs?dataset=${DATASET}&pipeline=r2&run=w1&done=undone`);
  await expect(page.locator("main .govuk-notification-banner__content")).toContainText("The run was undone");
  await expect(page.locator("main")).toContainText("This run has been undone.");
  const posts = conduit.calls.filter((c) => c.method === "POST");
  expect(posts.map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/runs/w1/undo`]);
  expect(JSON.parse(posts[0]?.body ?? "{}")).toEqual({ reason: "Loaded the wrong week's file." });
  await expect(page.locator("main")).toContainText(": Loaded the wrong week's file.");
}

/** The walk's person with the run stopped for its size, which no one has allowed: what Let a stopped run carry on needs (0.7.7 W9). */
export function sizePerson(): Partial<Person> {
  const base = runsPerson();
  const runs = base.runs as Record<string, Record<string, unknown>[]>;
  const waiting = (runs["r2"] ?? []).map((r) => ({
    ...r,
    outcome: "waiting",
    load_id: null,
    rows_held: null,
    failure: "This run would change more rows than the dataset's load rules allow one run (500), so it stopped before anything was saved.",
  }));
  return { ...base, id: "engineer-1", runs: { r2: waiting } };
}

/** The focused element's text, after each Tab, until it is the one wanted. The focus is read without waiting: Tab past the
 * page's last control leaves the page (nothing matches `:focus`), and the next Tab comes back to its first, as a person's would.
 * A walk that waited for `:focus` there timed out instead of going round (INT 044, scripts off, 2 runs in 5 on 686e5f765). */
async function tabToText(page: Page, wanted: string): Promise<void> {
  let seen = "";
  for (let i = 0; i < 80 && seen !== wanted; i += 1) {
    await page.keyboard.press("Tab");
    seen = await page.evaluate(() => {
      const focused = document.activeElement;
      return focused === null || focused === document.body ? "" : (focused.textContent ?? "").trim();
    });
  }
  expect(seen).toBe(wanted);
}

/** A stopped run let carry on by keyboard alone (0.7.7 W9; scenario RL26): the button by Tab, Enter for the question, Tab to Allow it and run. */
export async function allowASize(page: Page, base: string, conduit: FakeConduit): Promise<void> {
  await openStudio(page, base, `${PATH}&pipeline=r2&run=w1`);
  await expect(page.locator("main")).toContainText("Waiting for someone to allow its size");
  await tabToText(page, "Allow its size and run it again");
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toContainText("Run it again, allowing its size this once?");
  expect(conduit.calls.filter((c) => c.method === "POST")).toEqual([]);
  await tabToText(page, "Allow it and run");
  await page.keyboard.press("Enter");
  await expect(page.locator("main .govuk-notification-banner__content")).toContainText("Its size was allowed, and the run was started again.");
  await expect(page.locator("main")).toContainText("Its size was allowed by you");
  expect(conduit.calls.filter((c) => c.method === "POST").map((c) => c.path)).toEqual([`/v1/datasets/${DATASET}/runs/w1/allow-size`]);
}
