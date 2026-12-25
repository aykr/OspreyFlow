/**
 * The page frame as the frozen v9 prototype draws it, on every page (0.7.6, adviser hand-off 045 item 2; D-151: only what v9 draws;
 * seat 5's tracker run 1, shared finding 1; the frozen prototype's pages, `.ofx-mark`, `.ofx-head`, `.ofx-snav`, `.ofx-ctx`):
 *
 *  1. the marking strip, first, never hidden or covered;
 *  2. the organisation bar: the organisation's initials and name, and at its right the deployment's own words. "Preview organisation" and
 *     "Preview: synthetic data only" are the preview deployment's own settings (`appearance.organisation`, `appearance.banner_text`),
 *     drawn only where it sets them; the pages never write them;
 *  3. the service navigation: the service's name with its phase's tag (Beta), then the places in v9's order (Analyse networks, Load data,
 *     Rules and alerts, Admin), each only where the person's rights open it (as before), then Your account and Sign out; no Search;
 *  4. the row under the navigation: Where you are, About this case inside a case, then **Search** (moved here from the navigation row:
 *     045 settles seat 1's S.8a question) and, inside a case, Ask AI; Hide (UX-27). Since adviser hand-off 051, as v9: no Ask safeguards
 *     guide in the row (item 4), and inside a case the breadcrumb stops at the case (item 3; the page's own name is its h1), its last crumb
 *     carrying its whole words in `title` for the ellipsis the row draws when the crumb is cut (item 2; the line itself is the browser's:
 *     `top-bands.spec.ts` TBB4).
 *
 * The Search stays a GET form that works with scripts off. It is no longer pinned with scripts off (R96 pinned the navigation row, which
 * held it): with a script the row under the navigation is pinned (`modules/search-ask-bar.ts`); with scripts off it is simply in the page.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the preview's words drawn on a deployment that does not set them                                            -> V1
 *  - the organisation bar, the service's name and Beta, or the places' order not as v9 draws them                  -> V2
 *  - a place drawn for a person whose rights do not open it                                                       -> V3
 *  - Search left in the navigation row, or not in the row under it, or out of v9's order there, or not v9's joined
 *    control (placeholder, label for a screen reader alone, green Search attached: adviser 046)                    -> V4
 *  - the marking strip moved below the organisation bar, or not first                                             -> V5
 *  - the row's Search needing a script (not a GET form, or going nowhere)                                         -> V6
 *  - the Ask safeguards guide back in the row inside a case                                                       -> V4 (inside a case)
 *  - inside a case, the crumb going on past the case to the page's own name (Sites, Search results), or the last
 *    crumb without its whole words in `title`                                                                    -> V7
 *  - a side tree's crumb past the case where one is chosen, or its leaf lost where none is (adviser 054)          -> V8, RT6; Admin AX17
 */
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import type { AppDeps } from "../../server/app.js";
import type { FrameSettings } from "../../server/config.js";
import { ALL_PAGES } from "../../server/allPages.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { closeAll, openPage } from "../kit/page.js";
import type { OpenedPage } from "../kit/page.js";
import { submit } from "../kit/scriptsOff.js";
import { testClock } from "../support/clock.js";
import { fakeConduit } from "../support/fakeConduit.js";
import type { FakeConduit } from "../support/fakeConduit.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";

/** The preview deployment's own appearance, as v9 draws it. */
const PREVIEW: FrameSettings = { phase: "beta", organisation: "Preview organisation", serviceName: "OspreyFlow preview", bannerText: "Preview: synthetic data only" };
/** A client's deployment, which sets its own names and no banner words. */
const CLIENT: FrameSettings = { phase: "beta", organisation: "Harbour Authority", serviceName: "Port intelligence" };
/** `Node.DOCUMENT_POSITION_FOLLOWING`. */
const FOLLOWING = 4;
/** Every right that opens one of the four places (`places.json`). */
const ALL_PLACES = ["investigate", "edit_pipelines", "triage_alerts", "read_alert_queue", "manage_people"];

const conduits: FakeConduit[] = [];
afterEach(async () => {
  while (conduits.length > 0) await conduits.pop()?.stop();
  await closeAll();
});

async function servedPage(rights: string[], frame: FrameSettings, path = "/help"): Promise<OpenedPage> {
  const token = bearer();
  const conduit = await fakeConduit([{ token, rights, cases: [] }]);
  conduits.push(conduit);
  const deps: AppDeps = {
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: ALL_PAGES,
    tree: "govuk",
    forward: { conduitUrl: conduit.url, bodyMaxBytes: 1024, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
    frame,
  };
  const app = createApp(deps);
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  const res = await request(app).get(path).set("Cookie", cookie);
  expect(res.status, path).toBe(200);
  // The kit's scripts-off walk reads the app, the address, the cookie and the page as served.
  return { url: path, status: res.status, html: res.text, app, cookie } as unknown as OpenedPage;
}

async function served(rights: string[], frame: FrameSettings, path = "/help"): Promise<Document> {
  return new JSDOM((await servedPage(rights, frame, path)).html, { url: "https://pages.test/" }).window.document;
}

const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The keyboard's stops in an element, in document order: `tag: words`. */
const stopsIn = (el: Element | null): string[] =>
  el === null
    ? []
    : Array.from(el.querySelectorAll("a[href], button, input:not([type=hidden]), summary")).map((s) =>
        s.tagName === "INPUT" ? `input#${s.id}` : `${s.tagName.toLowerCase()}: ${words(s)}`,
      );

describe("the frame as v9 draws it (adviser 045, item 2)", () => {
  it("V1: the preview's words are drawn only on the deployment that sets them, never on a client's or one that sets none", async () => {
    const preview = await served(ALL_PLACES, PREVIEW);
    const bar = preview.querySelector(".govuk-generic-header");
    // The initials' box (decorative, as v9's "PO"), then the organisation's name.
    expect(words(bar?.querySelector(".app-header__initials"))).toBe("PO");
    expect(words(bar?.querySelector(".app-generic-header__name"))).toBe("Preview organisation");
    expect(words(preview.querySelector(".app-header-words"))).toBe("Preview: synthetic data only");
    for (const frame of [CLIENT, { phase: "none" } as FrameSettings]) {
      const page = await served(ALL_PLACES, frame);
      const text = words(page.body);
      expect(text).not.toContain("Preview organisation");
      expect(text).not.toMatch(/synthetic data only/i);
      expect(page.querySelector(".app-header-words")).toBeNull();
    }
  });

  it("V2: the organisation bar, then the service's name with Beta, the four places in v9's order, Your account and Sign out", async () => {
    const page = await served(ALL_PLACES, PREVIEW);
    const header = page.querySelector("header.app-frame-header");
    const nav = header?.querySelector(".govuk-service-navigation") ?? null;
    expect(words(nav?.querySelector(".govuk-service-navigation__service-name"))).toBe("OspreyFlow preview");
    // The tag straight after the name, in the reading order as on the screen.
    expect(nav?.querySelector(".govuk-service-navigation__service-name + .app-phase-tag")?.textContent).toBe("Beta");
    expect(stopsIn(nav)).toEqual(["a: OspreyFlow preview", "a: Analyse networks", "a: Load data", "a: Rules and alerts", "a: Admin", "a: Your account", "button: Sign out"]);
    // The organisation bar first, then the navigation, in one banner landmark.
    expect(header?.firstElementChild?.matches(".govuk-generic-header")).toBe(true);
  });

  it("V3: access control: a place the person's rights do not open is not drawn (an analyst: no Load data, no Admin)", async () => {
    const analyst = await served(["investigate", "triage_alerts", "read_alert_queue"], PREVIEW);
    const nav = analyst.querySelector("nav[aria-label='Places']");
    expect(Array.from(nav?.querySelectorAll("a") ?? []).map(words)).toEqual(["Analyse networks", "Rules and alerts"]);
    const engineer = await served(["edit_pipelines"], PREVIEW);
    expect(Array.from(engineer.querySelectorAll("nav[aria-label='Places'] a")).map(words)).toEqual(["Load data"]);
  });

  it("V4: Search is in the row under the navigation, after Where you are, never in the navigation row; at every width (no narrow link)", async () => {
    const page = await served(ALL_PLACES, PREVIEW);
    expect(page.querySelector("header form[role=search], header input[name=q], .app-nav-search-link")).toBeNull();
    const row = page.querySelector(".app-context-bar");
    const form = row?.querySelector("form[role=search]");
    expect(form?.getAttribute("action")).toBe("/cases");
    expect(page.querySelectorAll("form[role=search]")).toHaveLength(1);
    expect(words(row?.querySelector(".app-context-bar__where"))).toMatch(/^Where you are:/);
    expect(stopsIn(row ?? null)).toEqual(["input#context-bar-q", "button: Search"]);
    // Adviser 046 (v9's joined control): the box shows its placeholder, its label is for a screen reader alone, and the green Search is
    // attached (no grey secondary). Outside a case it searches the cases' names alone, so it does not say "or the help".
    expect(form?.querySelector("input")?.getAttribute("placeholder")).toBe("Search your cases or the help");
    expect(form?.querySelector("label")?.className).toBe("govuk-visually-hidden");
    expect(form?.querySelector("button")?.className).not.toContain("secondary");
    // "Where you are:" for a screen reader alone; the breadcrumb on the left (v9).
    expect(row?.querySelector(".app-context-bar__where .app-visually-hidden")?.textContent).toBe("Where you are: ");
  });

  it("V4: inside a case the row reads as v9's: the crumbs, About this case, Search this case, then Ask AI; no Ask safeguards guide (adviser 051 item 4)", async () => {
    const page = await openPage("/cases?case=c-quay", { recording: "case-page", app: { frame: PREVIEW } });
    const doc = new JSDOM(page.html, { url: "https://pages.test/" }).window.document;
    expect(doc.querySelector("header form[role=search], header input[name=q], .app-nav-search-link")).toBeNull();
    const row = doc.querySelector(".app-context-bar");
    expect(stopsIn(row ?? null)).toEqual(["a: Analyse networks", "a: About this case", "input#case-bar-q", "button: Search", "a: AI Ask AI about this case"]);
    const form = row?.querySelector("form[role=search]");
    expect(form?.getAttribute("action")).toBe("/cases/search");
    expect(form?.querySelector("input[type=hidden][name=case]")?.getAttribute("value")).toBe("c-quay");
    expect(form?.querySelector("input#case-bar-q")?.getAttribute("placeholder")).toBe("Search this case or the help");
    expect(row?.querySelector('a[href^="/help/ask-safeguards"]') ?? null).toBeNull();
  });

  /** The row's crumbs as read, and its last crumb (the one the row cuts with an ellipsis) with its `title`. */
  const crumbOf = (html: string): { line: string; last: string; title: string | null } => {
    const doc = new JSDOM(html, { url: "https://pages.test/" }).window.document;
    const last = doc.querySelector(".app-context-bar__where .app-context-bar__last");
    return { line: words(doc.querySelector(".app-context-bar__where")), last: words(last), title: last?.getAttribute("title") ?? null };
  };

  it("V7: inside a case the crumb stops at the case, as v9's (adviser 051 item 3): a page that names itself (Sites, Search results) is named by its h1 alone; the case, the last crumb, carries its whole name in title", async () => {
    const pages: [string, string, string][] = [
      ["/cases/sites?case=c-harbour", "sites-list", "Sites"],
      ["/cases/search?case=c-quay&q=harbour", "search-results", "Search results"],
    ];
    for (const [path, rec, own] of pages) {
      const page = await openPage(path, { recording: rec, app: { frame: PREVIEW } });
      const { line, last, title } = crumbOf(page.html);
      expect(line, path).toMatch(/^Where you are: Analyse networks › [^›]+$/);
      expect(line, path).not.toContain(own);
      expect(last, path).toBe(line.replace(/^Where you are: Analyse networks › /, ""));
      expect(title, path).toBe(last);
    }
  });

  // Adviser hand-off 054 (D-215) changed this: with a case chosen a side tree's crumb stops at the case, as inside a case of Analyse networks
  // (051), the case the last crumb with its title; with none, the tree's leaf stays the last crumb (RT6).
  it("V8: a side tree's crumb stops at the case where one is chosen (Rules and alerts › ‹case›, as RT6), its last crumb with its title; with none, the leaf; an Admin section's is AX17's", async () => {
    const queue = crumbOf((await openPage("/alert-queue?case=case-b4", { recording: "b4-queue-one-alert", app: { frame: PREVIEW } })).html);
    expect(queue.line).toBe("Where you are: Rules and alerts › Harbour inquiry");
    expect([queue.last, queue.title]).toEqual(["Harbour inquiry", "Harbour inquiry"]);
    const all = crumbOf((await openPage("/alert-queue", { recording: "b4-queue-one-alert", app: { frame: PREVIEW } })).html);
    expect(all.line).toBe("Where you are: Rules and alerts › Open alerts");
    expect([all.last, all.title]).toEqual(["Open alerts", "Open alerts"]);
  });

  it("V5: the marking strip is first, before the organisation bar, and is never inside or under the banner", async () => {
    const page = await served(ALL_PLACES, PREVIEW);
    const strip = page.querySelector("[aria-label='Protective marking']");
    const header = page.querySelector("header.app-frame-header");
    expect(strip).not.toBeNull();
    expect(header).not.toBeNull();
    expect((strip?.compareDocumentPosition(header as Element) ?? 0) & FOLLOWING).toBe(FOLLOWING);
    expect(header?.contains(strip as Element)).toBe(false);
    expect(strip?.hasAttribute("hidden")).toBe(false);
    // Nothing of the frame comes before it but the skip link.
    const before = Array.from(page.body.children).slice(0, Array.from(page.body.children).indexOf(strip as Element));
    expect(before.map((el) => el.tagName.toLowerCase())).toEqual(["a"]);
  });

  it("V6: the row's Search works with scripts off: a GET to the case list with the words, from any page", async () => {
    const page = await servedPage(ALL_PLACES, PREVIEW);
    const found = await submit(page, { button: "Search" }, { q: "Vance" });
    expect(found.url).toBe("/cases?q=Vance");
    expect(found.status).toBe(200);
  });
});

