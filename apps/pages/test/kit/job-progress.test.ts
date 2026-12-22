/**
 * The library's `jobProgress` (0.7.6 F11, D-048: "The button stays visible; progress announced through `aria-live`; with scripts off, a
 * status page"; the frozen v8 prototype's Ask wait line, `ask.html`'s `.wait`). With scripts off the button submits the page's form and the
 * page that comes back is the status page: the job's words, and while it is not final a link to see how it is going. With scripts on
 * (`modules/job-progress.ts`) the status line is kept current in place from the status address the page drew.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - scripts off: the button missing, the state not in words beside it, no status page link, no live region            -> JP1
 *  - the status page (no button): done without its result link, failed without its reason in words                       -> JP2
 *  - scripts on: the button hidden, removed or taken out of the form while the job runs; the address not read as asked;
 *    the status page's link left showing while the line is kept current                                                  -> JP3
 *  - every read announced (the live region rewritten on a read whose state is unchanged), or the server's state said again -> JP4
 *  - a change of state not said in the live region (nothing announced)                                                   -> JP4
 *  - reading on after a final state; done without its result link; the button left disabled                              -> JP5
 *  - a failure not said in words, or reading on after it                                                                 -> JP6
 *  - a 404/403/401 read on; a broken read never given up; the status page's link not given back when it stops            -> JP7
 *  - the press: the button hidden, the sending words not said, a second press sent                                       -> JP8
 *  - a result address that leaves the site drawn as a link                                                               -> JP9
 *  - the drawn and the updated states not accessible                                                                     -> JP10
 *  - any motion (a spinner, a transition, an animation) in the pattern's styles                                          -> JP11
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { drawn, scriptsOff, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "jobProgress.json"), "utf8")) as { params: Record<string, unknown> }).params;
const PLAIN_CSS = readFileSync(join(import.meta.dirname, "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const POLL = "/sample/jobs/ask-1";
const POLL_MS = 2_000;
const load = () => import("../../modules/job-progress.js");

const WAIT = { state: "waiting", lead: "Waiting for Harbour Small.", words: "A local model can take a few minutes. You can leave this page: the answer will be here." };
const RUNNING = { state: "running", words: "Harbour Small is answering." };
const DONE = { state: "done", words: "Answered.", result: { href: "/cases/ask?case=c-1#answer-3", text: "Read the answer" } };
const FAILED = { state: "failed", words: "No answer.", failure: "The model did not answer within 15 minutes. Nothing was saved." };

type Reply = { status: number; body?: unknown } | "network";
let replies: Reply[] = [];
let asked: { url: string; init: RequestInit | undefined }[] = [];

function serve(...next: Reply[]): void {
  replies.push(...next);
}

beforeEach(() => {
  replies = [];
  asked = [];
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    const r = replies.shift() ?? { status: 200, body: WAIT };
    if (r === "network") return Promise.reject(new TypeError("network"));
    return Promise.resolve({ status: r.status, ok: r.status >= 200 && r.status < 300, json: () => Promise.resolve(r.body) });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function on(params: Record<string, unknown> = SAMPLE) {
  const { doc, win } = await scriptsOn(drawn("jobProgress", params), load);
  const line = doc.querySelector<HTMLElement>(".app-job__state") as HTMLElement;
  const button = doc.querySelector<HTMLButtonElement>("[data-job-button]");
  // Every change to the live region, as a screen reader is told of it.
  let seen = 0;
  const observer = new win.MutationObserver((records) => {
    seen += records.length;
  });
  observer.observe(line, { childList: true, subtree: true, characterData: true });
  const changes = (): number => {
    const n = seen + observer.takeRecords().length;
    seen = 0;
    return n;
  };
  const tick = async (n = 1): Promise<void> => {
    for (let i = 0; i < n; i += 1) await vi.advanceTimersByTimeAsync(POLL_MS);
  };
  return { doc, win, line, button, changes, tick, text: () => Array.from(line.children, (c) => c.textContent ?? "").join(" ").replace(/\s+/g, " ").trim() };
}

const visible = (el: Element | null): boolean => el !== null && el.closest("[hidden]") === null && (el as HTMLElement).style.display !== "none";

describe("jobProgress with scripts off", () => {
  it("JP1: the button submits the form, the state is said beside it in a polite live region, and the status page is a link", () => {
    const doc = scriptsOff(drawn("jobProgress", SAMPLE));
    const button = doc.querySelector<HTMLButtonElement>("button[data-job-button]");
    expect(button?.textContent?.trim()).toBe("Ask");
    expect(button?.type).toBe("submit");
    expect(button?.form?.id).toBe("the-form");
    expect(button?.hasAttribute("disabled")).toBe(false);
    expect(button?.getAttribute("aria-disabled")).toBe("true");
    const line = doc.getElementById(button?.getAttribute("aria-describedby") ?? "");
    expect(line?.getAttribute("role")).toBe("status");
    expect(line?.textContent).toContain("Waiting for Harbour Small. A local model can take a few minutes. You can leave this page: the answer will be here.");
    const see = doc.querySelector<HTMLAnchorElement>("a[data-job-see]");
    expect(see?.textContent).toBe("See how it is going");
    expect(see?.getAttribute("href")).toBe(POLL);
    expect(visible(see)).toBe(true);
    // No job yet: the line is there, empty, so that what is said in it later is announced.
    const none = scriptsOff(drawn("jobProgress", { ...SAMPLE, job: null }));
    expect(none.querySelector(".app-job__state[role=status]")?.textContent).toBe("");
    expect(none.querySelector("[data-job-button]")?.hasAttribute("aria-disabled")).toBe(false);
    expect(none.querySelector("[data-job-see]")).toBeNull();
  });

  it("JP2: the status page draws a finished job's result as a link and a failed one's reason in words, with no link to check again", () => {
    const page = (job: Record<string, unknown>) => scriptsOff(drawn("jobProgress", { id: "j", job: { ...job, href: POLL }, words: SAMPLE["words"] }));
    const done = page(DONE);
    expect(done.querySelector("[data-job-button]")).toBeNull();
    expect(done.querySelector(".app-job__state")?.textContent).toContain("Answered.");
    const link = done.querySelector<HTMLAnchorElement>(".app-job__state a");
    expect([link?.textContent, link?.getAttribute("href")]).toEqual(["Read the answer", "/cases/ask?case=c-1#answer-3"]);
    expect(done.querySelector("[data-job-see]")).toBeNull();
    expect(done.querySelector("[data-job-poll]")).toBeNull();
    const failed = page(FAILED);
    expect(failed.querySelector(".app-job__failure")?.textContent).toBe("The model did not answer within 15 minutes. Nothing was saved.");
    expect(failed.querySelector(".app-job__state a")).toBeNull();
    const running = page(RUNNING);
    expect(running.querySelector("[data-job-see]")?.getAttribute("href")).toBe(POLL);
  });
});

describe("jobProgress with scripts on", () => {
  it("JP3: it reads the page's status address, same origin, every two seconds; the button stays visible in the form; the link is hidden", async () => {
    const { doc, button, tick } = await on();
    expect(asked).toEqual([]);
    await tick();
    expect(asked.map((a) => a.url)).toEqual([POLL]);
    expect(asked[0]?.init?.credentials).toBe("same-origin");
    expect((asked[0]?.init?.headers as Record<string, string>)["Accept"]).toBe("application/json");
    await tick(2);
    expect(asked).toHaveLength(3);
    expect(visible(button)).toBe(true);
    expect(button?.form?.id).toBe("the-form");
    expect(button?.getAttribute("aria-disabled")).toBe("true");
    expect(button?.hasAttribute("disabled")).toBe(false);
    expect(visible(doc.querySelector("[data-job-see]"))).toBe(false);
  });

  it("JP4: the live region is rewritten once per change of state, never on a read whose state is the same", async () => {
    const { line, changes, tick, text, button } = await on();
    expect(line.getAttribute("role")).toBe("status");
    expect(changes()).toBe(0);
    serve({ status: 200, body: WAIT }, { status: 200, body: { ...WAIT, words: "Other words, same state." } }, { status: 200, body: WAIT });
    await tick(3);
    expect(changes()).toBe(0);
    expect(text()).toContain("Waiting for Harbour Small.");
    serve({ status: 200, body: RUNNING });
    await tick();
    expect(changes()).toBeGreaterThan(0);
    expect(text()).toBe("Harbour Small is answering.");
    serve({ status: 200, body: RUNNING }, { status: 200, body: RUNNING });
    await tick(2);
    expect(changes()).toBe(0);
    expect(visible(button)).toBe(true);
  });

  it("JP5: on done it says so with the result as a link, stops reading, and the button can be pressed again", async () => {
    const { line, button, tick, text } = await on();
    serve({ status: 200, body: RUNNING }, { status: 200, body: DONE });
    await tick(2);
    expect(text()).toBe("Answered. Read the answer");
    const link = line.querySelector<HTMLAnchorElement>("a");
    expect([link?.textContent, link?.getAttribute("href"), link?.className]).toEqual(["Read the answer", "/cases/ask?case=c-1#answer-3", "govuk-link"]);
    const reads = asked.length;
    await tick(5);
    expect(asked.length).toBe(reads);
    expect(button?.hasAttribute("aria-disabled")).toBe(false);
    expect(visible(button)).toBe(true);
  });

  it("JP6: on failed it says what went wrong in words, and stops reading", async () => {
    const { line, tick, text } = await on();
    serve({ status: 200, body: FAILED });
    await tick();
    expect(text()).toBe("No answer. The model did not answer within 15 minutes. Nothing was saved.");
    expect(line.querySelector(".app-job__failure")?.textContent).toBe("The model did not answer within 15 minutes. Nothing was saved.");
    const reads = asked.length;
    await tick(5);
    expect(asked.length).toBe(reads);
  });

  it.each([404, 403, 401])("JP7: a %i stops the reading at once, says so, and gives back the status page's link", async (status) => {
    const { doc, tick, text } = await on();
    serve({ status });
    await tick();
    expect(text()).toBe("This page has stopped checking how it is going.");
    expect(visible(doc.querySelector("[data-job-see]"))).toBe(true);
    const reads = asked.length;
    await tick(5);
    expect(asked.length).toBe(reads);
  });

  it("JP7: reads that fail or cannot be read are tried again, quietly, and given up after five in a row", async () => {
    const { tick, text, changes } = await on();
    serve("network", { status: 502 }, { status: 200, body: { state: "sideways", words: "?" } }, { status: 200, body: RUNNING });
    await tick(3);
    expect(changes()).toBe(0);
    await tick();
    expect(text()).toBe("Harbour Small is answering.");
    serve("network", "network", "network", "network", "network");
    await tick(5);
    expect(text()).toBe("This page has stopped checking how it is going.");
    const reads = asked.length;
    await tick(5);
    expect(asked.length).toBe(reads);
  });

  it("JP8: pressing the button sends the form once, keeps the button visible, and says the sending words", async () => {
    const { doc, win, button, text } = await on({ ...SAMPLE, job: null });
    const form = doc.getElementById("the-form") as HTMLFormElement;
    const sent: boolean[] = [];
    form.addEventListener("submit", (event) => {
      sent.push(!event.defaultPrevented);
      event.preventDefault();
    });
    expect(button?.hasAttribute("aria-disabled")).toBe(false);
    form.requestSubmit(button as HTMLButtonElement);
    expect(text()).toBe("Waiting for Harbour Small. A local model can take a few minutes. You can leave this page: the answer will be here.");
    expect(button?.getAttribute("aria-disabled")).toBe("true");
    expect(visible(button)).toBe(true);
    form.requestSubmit(button as HTMLButtonElement);
    // The page's other button is not the job's: it is left alone.
    form.requestSubmit(doc.getElementById("send") as HTMLButtonElement);
    expect(sent).toEqual([true, false, true]);
    expect(win.document).toBe(doc);
  });

  it("JP9: a result address that leaves the site, or runs, is not drawn as a link", async () => {
    for (const href of ["https://elsewhere.example.org/x", "//elsewhere.example.org/x", "javascript:alert(1)", "/\\elsewhere.example.org"]) {
      const { line, tick, text } = await on();
      serve({ status: 200, body: { ...DONE, result: { href, text: "Read the answer" } } });
      await tick();
      expect(text()).toBe("Answered.");
      expect(line.querySelector("a")).toBeNull();
      vi.unstubAllGlobals();
      vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
        asked.push({ url, init });
        const r = replies.shift() ?? { status: 200, body: WAIT };
        if (r === "network") return Promise.reject(new TypeError("network"));
        return Promise.resolve({ status: r.status, ok: r.status >= 200 && r.status < 300, json: () => Promise.resolve(r.body) });
      });
    }
  });

  it("JP10: drawn waiting, and updated to done, it is accessible", async () => {
    // axe waits on real timers: this one runs on the clock, one read of two seconds.
    vi.useRealTimers();
    const { doc } = await on();
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
    serve({ status: 200, body: DONE });
    await new Promise((done) => setTimeout(done, POLL_MS + 300));
    expect(doc.querySelector(".app-job__state a")?.textContent).toBe("Read the answer");
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  }, 20_000);
});

describe("jobProgress's look", () => {
  it("JP11: nothing in it moves: no animation, transition or spinner in its styles, reduced motion asked for or not", () => {
    const rules = PLAIN_CSS.replace(/\/\*[\s\S]*?\*\//g, "").split("}").filter((r) => /\.app-job/.test(r));
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((r) => /animation|transition|@keyframes|spin/i.test(r))).toEqual([]);
    expect(PLAIN_CSS).not.toMatch(/@keyframes[^{]*job/i);
  });
});
