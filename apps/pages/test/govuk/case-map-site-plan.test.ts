/**
 * The site plan as a layer of the case map (0.7.5 group 3; the owner, 13 December: "add the read of the case's sites to the case map, under
 * the same access check as the plan page, with its access-control test shown red then green, and draw the plan as a layer").
 *
 * The page asks the Conduit for the case's sites list and, for the one site drawn, that site: the two reads the plan page itself makes
 * (`GET .../sites`, `GET .../sites/{id}`), both behind `investigate` and the case's Viewer level, the store leaving out a site above the
 * reader's clearance (rule 3). The page draws the layer only from what those answers give.
 *
 * Which test fails if it is broken (rule 12; rule 4, an access-control test for the read path):
 *  - a site the list does not hold (above the reader's clearance) asked for by `site=<id>` read or drawn anyway     -> SP4 (red-then-green: the
 *    fallback to the asked-for id)
 *  - a refused list (no `investigate`, a case that is not theirs) drawn as a layer, or said, or a site read after it -> SP3
 *  - a site whose own read is refused drawn, named, or its id left in the page                                        -> SP5
 *  - an unreadable answer taking the map away                                                                         -> SP6
 *  - a session that ended (401) not ending the page                                                                   -> SP7
 *  - the layer's corners not the site's four points in order, or its picture not the plan page's own address         -> SP1
 *  - the switch missing from the Layers pane                                                                          -> SP1
 *  - the layer not on at first for a person who has made no map choice, or a choice they made not winning           -> SP12 (red-then-
 *    green: the owner, 13 December, "start the case map with the Site plan layer on" when no choice is made)
 *  - the chosen site not the one asked for, or the others not offered; a site not pinned drawn                       -> SP2
 */
import { JSDOM } from "jsdom";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { sitePlanLayer } from "../../server/caseMapSitePlan.js";
import type { Call, Reply } from "../../server/conduit.js";
import { sitePlanOf, sitePlanStyle } from "../../modules/map/sitePlanLayer.js";
import { MAP, mapWorld } from "../batch7/support/mapWorld.js";
import { closeAll, openPage } from "../kit/page.js";
import type { Answer } from "../kit/page.js";

afterEach(closeAll);

const CASE = "k-depots";
const LIST = `GET /v1/investigations/${CASE}/sites`;
const SITE = (id: string): string => `GET /v1/investigations/${CASE}/sites/${id}`;
const doc = (html: string): Document => new JSDOM(html).window.document;
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const dataOf = (html: string): Record<string, unknown> => JSON.parse(doc(html).getElementById("page-data")?.textContent ?? "{}") as Record<string, unknown>;

const row = (id: string, label: string, calibrated = true): Record<string, unknown> => ({ id, label, marking: "OFFICIAL", calibrated, grid_drawn: false, page_to_choose: false });
const POINTS = [
  { px: 0, py: 0, lon: -1.1521, lat: 51.4331 },
  { px: 600, py: 0, lon: -1.1461, lat: 51.4331 },
  { px: 600, py: 320, lon: -1.1461, lat: 51.4291 },
  { px: 0, py: 320, lon: -1.1521, lat: 51.4291 },
];
const site = (id: string, label: string, pinned = true): Answer => ({
  request: SITE(id),
  status: 200,
  body: { id, investigation_id: CASE, owning_unit: "u", created_at: "2026-12-02T10:00:00Z", created_by: "x", label, image_object_key: "k", image_width_px: 600, image_height_px: 320, control_points: pinned ? POINTS : null, grid_rows: null, grid_cols: null, marking: "OFFICIAL", plan_pages: null },
});
const list = (rows: unknown, status = 200): Answer => ({ request: LIST, status, body: rows });
const refused = (status: number, body: unknown): Answer => ({ request: SITE("s-fenwick"), status, body });
const FENWICK = [list([row("s-fenwick", "Fenwick Moor Prison")]), site("s-fenwick", "Fenwick Moor Prison")];

describe("the site plan as a layer of the case map (0.7.5 group 3)", () => {
  it("SP1: a pinned site is drawn as a layer from its four points, with its picture the plan page's own address, and a switch in the Layers pane", async () => {
    const page = await openPage(MAP, { recording: mapWorld({ answers: FENWICK }) });
    expect(page.status).toBe(200);
    expect(page.calls.filter((c) => c.includes("/sites"))).toEqual([LIST, SITE("s-fenwick")]);
    const plan = dataOf(page.html)["sitePlan"] as Record<string, unknown>;
    expect(plan).toEqual({
      label: "Fenwick Moor Prison",
      image: `/v1/investigations/${CASE}/sites/s-fenwick/image`,
      corners: POINTS.map((p) => [p.lon, p.lat]),
      on: true,
    });
    const d = doc(page.html);
    const sw = d.querySelector('#case-map-pane-layers input[name="layer"][value="siteplan"]');
    expect(sw).not.toBeNull();
    expect(text(d.querySelector("#case-map-siteplan"))).toContain("The plan of Fenwick Moor Prison");
    expect(d.querySelector("#case-map-siteplan-page")?.getAttribute("href")).toBe(`/cases/sites?case=${CASE}&site=s-fenwick`);
  }, 30_000);

  it("SP12: with no map chosen the layer starts on; a map the person chose wins: Streets starts it off, A site plan on", async () => {
    const page = await openPage(MAP, { recording: mapWorld({ answers: FENWICK }) });
    const switchOn = (html: string): boolean => {
      const sw = doc(html).querySelector('#case-map-pane-layers input[name="layer"][value="siteplan"]') as HTMLInputElement | null;
      return sw !== null && (sw.checked || sw.hasAttribute("checked"));
    };
    expect((dataOf(page.html)["sitePlan"] as { on: boolean }).on).toBe(true);
    expect(switchOn(page.html)).toBe(true);
    const token = /name="_csrf" value="([^"]*)"/.exec(page.html)?.[1] ?? "";
    const chosen = async (map: string): Promise<string> => {
      const sent = await request(page.app).post("/cases/sites").set("Cookie", page.cookie).type("form").send(new URLSearchParams({ _csrf: token, case: CASE, action: "map", map }).toString());
      expect(sent.status).toBe(303);
      const set = ([] as string[]).concat(sent.headers["set-cookie"] ?? []).find((c) => c.startsWith("ofx-map=")) ?? "";
      return set.split(";")[0] ?? "";
    };
    const streets = await request(page.app).get(MAP).set("Cookie", `${page.cookie}; ${await chosen("streets")}`);
    expect(streets.status).toBe(200);
    expect((dataOf(streets.text)["sitePlan"] as { on: boolean }).on).toBe(false);
    expect(switchOn(streets.text)).toBe(false);
    const plan = await request(page.app).get(MAP).set("Cookie", `${page.cookie}; ${await chosen("site")}`);
    expect((dataOf(plan.text)["sitePlan"] as { on: boolean }).on).toBe(true);
    expect(switchOn(plan.text)).toBe(true);
  }, 30_000);

  it("SP2: the site asked for is the one drawn, the others are offered, a site not pinned is not a layer, and a page with none says where to find them", async () => {
    const two = [list([row("s-b", "B Wing Plan"), row("s-a", "A Block Plan"), row("s-x", "Not pinned", false)]), site("s-a", "A Block Plan"), site("s-b", "B Wing Plan")];
    const first = await openPage(MAP, { recording: mapWorld({ answers: two }) });
    expect((dataOf(first.html)["sitePlan"] as { label: string }).label).toBe("A Block Plan");
    const chosen = await openPage(`${MAP}&site=s-b`, { recording: mapWorld({ answers: two }) });
    expect((dataOf(chosen.html)["sitePlan"] as { label: string }).label).toBe("B Wing Plan");
    const others = Array.from(doc(chosen.html).querySelectorAll("#case-map-siteplan li a")).map((a) => [text(a), a.getAttribute("href")]);
    expect(others).toEqual([["A Block Plan", `/cases/map?case=${CASE}&graph=now&site=s-a&tab=layers#case-map-tabs`]]);
    const none = await openPage(MAP, { recording: mapWorld({ answers: [list([row("s-x", "Not pinned", false)])] }) });
    expect(dataOf(none.html)["sitePlan"]).toBeUndefined();
    expect(none.calls.filter((c) => c.includes("/sites/"))).toEqual([]);
    expect(doc(none.html).querySelector('input[value="siteplan"]')).toBeNull();
    expect(text(doc(none.html).querySelector("#case-map-siteplan"))).toContain("Choose a site plan");
  }, 30_000);

  it("SP3 (rule 4): a refused sites list draws no layer and says nothing of sites, and no site is read after it", async () => {
    for (const refusal of [list({ detail: { error: "right_required", right: "investigate" } }, 403), list({ error: "investigation_not_found" }, 404), list({ detail: "Method Not Allowed" }, 405)]) {
      const page = await openPage(MAP, { recording: mapWorld({ answers: [refusal, site("s-fenwick", "Fenwick Moor Prison")] }) });
      expect(page.status).toBe(200);
      expect(dataOf(page.html)["sitePlan"]).toBeUndefined();
      expect(page.html).not.toContain("Fenwick");
      expect(page.html).not.toContain("s-fenwick");
      expect(page.calls.filter((c) => c.includes("/sites/"))).toEqual([]);
      // The same page as one with no site at all: nothing in it tells the refusal from an empty list.
      const empty = await openPage(MAP, { recording: mapWorld({ answers: [list([])] }) });
      expect(doc(page.html).querySelector("#case-map-siteplan")?.innerHTML).toBe(doc(empty.html).querySelector("#case-map-siteplan")?.innerHTML);
    }
  }, 60_000);

  it("SP4 (rule 4): a site the list does not hold, asked for by its id, is neither read nor drawn nor named", async () => {
    // The store leaves out a site above the reader's clearance, so the list is without it. The planted answer for the hidden site is a grant: a
    // page that read it by its id would draw it.
    const hidden = site("s-secret", "Secret annexe plan");
    const page = await openPage(`${MAP}&site=s-secret`, { recording: mapWorld({ answers: [list([]), hidden] }) });
    expect(page.status).toBe(200);
    expect(page.calls.filter((c) => c.includes("/sites/"))).toEqual([]);
    expect(dataOf(page.html)["sitePlan"]).toBeUndefined();
    expect(page.html).not.toContain("Secret annexe");
    // With another site pinned, the asked-for hidden id gives the first listed, as if `site` had not been sent.
    const other = await openPage(`${MAP}&site=s-secret`, { recording: mapWorld({ answers: [list([row("s-fenwick", "Fenwick Moor Prison")]), site("s-fenwick", "Fenwick Moor Prison"), hidden] }) });
    expect((dataOf(other.html)["sitePlan"] as { label: string }).label).toBe("Fenwick Moor Prison");
    expect(other.calls.filter((c) => c.includes("/sites/"))).toEqual([SITE("s-fenwick")]);
    expect(other.html).not.toContain("s-secret");
  }, 60_000);

  it("SP5 (rule 4): a listed site whose own read is refused is no layer, with no name or id left in the page", async () => {
    for (const status of [403, 404]) {
      const page = await openPage(MAP, { recording: mapWorld({ answers: [list([row("s-fenwick", "Fenwick Moor Prison")]), refused(status, { detail: "x" })] }) });
      expect(page.status).toBe(200);
      expect(dataOf(page.html)["sitePlan"]).toBeUndefined();
      expect(page.html).not.toContain("Fenwick");
      expect(page.html).not.toContain("s-fenwick");
    }
  }, 60_000);

  it("SP6: an answer the page cannot read is no layer, and the map is still drawn", async () => {
    for (const bad of [list({ not: "a list" }), list([{ id: "s", label: "L" }]), list([row("a/b", "Slash")]), list([row("s-fenwick", "F")]), { request: SITE("s-fenwick"), status: 200, body: { id: "s-fenwick" } } as Answer]) {
      const page = await openPage(MAP, { recording: mapWorld({ answers: [bad, ...(bad.request === LIST ? [site("s-fenwick", "F")] : [])].filter((a) => a !== undefined) }) });
      if (bad.request === SITE("s-fenwick")) continue;
      expect(page.status).toBe(200);
      if (bad.request === LIST && (bad.body as unknown[])?.length === 1 && (bad.body as { id: string }[])[0]?.id === "s-fenwick") continue;
      expect(dataOf(page.html)["sitePlan"]).toBeUndefined();
      expect(doc(page.html).querySelector("#case-map-places, #map")).not.toBeNull();
    }
    const unreadable = await openPage(MAP, { recording: mapWorld({ answers: [list([row("s-fenwick", "F")]), { request: SITE("s-fenwick"), status: 200, body: { id: "s-fenwick" } }] }) });
    expect(unreadable.status).toBe(200);
    expect(dataOf(unreadable.html)["sitePlan"]).toBeUndefined();
  }, 120_000);

  it("SP7: a session that ended on the sites read ends the page, as on every read of it", async () => {
    const page = await openPage(MAP, { recording: mapWorld({ answers: [list({ detail: "Not authenticated" }, 401)] }) });
    expect(page.status).toBe(401);
  }, 30_000);

  it("SP8: by the function: a list that is refused or holds the site only unpinned gives no layer; `on` is what the caller says", async () => {
    const ask = (answers: Record<string, Reply>): ((what: Call) => Promise<Reply>) => async (what: Call): Promise<Reply> => answers[what.path] ?? ({ status: 404, json: undefined } as unknown as Reply);
    const siteBody = (site("s-fenwick", "F") as { body: unknown }).body;
    const base = `/v1/investigations/${CASE}/sites`;
    const ended = (): never => {
      throw new Error("ended");
    };
    const rich = ask({ [base]: { status: 200, json: [row("s-fenwick", "F")] } as Reply, [base + "/s-fenwick"]: { status: 200, json: siteBody } as Reply });
    expect((await sitePlanLayer(rich, CASE, undefined, true, ended))?.on).toBe(true);
    expect((await sitePlanLayer(rich, CASE, undefined, false, ended))?.on).toBe(false);
    expect(await sitePlanLayer(ask({ [base]: { status: 403, json: {} } as Reply }), CASE, "s-fenwick", true, ended)).toBeUndefined();
    await expect(sitePlanLayer(ask({ [base]: { status: 401, json: {} } as Reply }), CASE, undefined, true, ended)).rejects.toThrow("ended");
  });

  it("SP9: the module takes only four numeric corners and an address of this service; anything else draws no layer, and the layer's visibility follows `on`", () => {
    const good = { label: "F", image: `/v1/investigations/${CASE}/sites/s/image`, corners: POINTS.map((p) => [p.lon, p.lat]), on: false };
    expect(sitePlanOf(good)).toBeDefined();
    for (const bad of [{ ...good, image: "https://elsewhere.example/plan.png" }, { ...good, corners: good.corners.slice(0, 3) }, { ...good, corners: [[0, 0], [0, 0], [0, 0], [0, 999]] }, { ...good, on: "yes" }, null, "x"]) expect(sitePlanOf(bad)).toBeUndefined();
    expect(sitePlanStyle(good, "http://localhost")?.layer["layout"]).toEqual({ visibility: "none" });
    expect(sitePlanStyle({ ...good, on: true }, "http://localhost")?.layer["layout"]).toEqual({ visibility: "visible" });
    expect(sitePlanStyle(good, "http://localhost")?.source.url).toBe(`http://localhost/v1/investigations/${CASE}/sites/s/image`);
  });
});
