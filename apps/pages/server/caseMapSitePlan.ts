/**
 * The site plan as a layer of the case map (0.7.5 group 3; the binding prototype's "Maps and sites": "A site plan", the plan placed over the
 * map by the three points it was pinned with; the owner, 13 December: "add the read of the case's sites to the case map, under the same
 * access check as the plan page").
 *
 * Two reads, both as the person (`conduit.ts`), both the ones the plan page itself makes, so the same answers refuse the same people:
 *   1. `GET /v1/investigations/{case}/sites`       the list; the Conduit leaves out a site marked above the reader's clearance (rule 3), so
 *                                                   a site the reader may not see is never in it and nothing here can name it
 *   2. `GET /v1/investigations/{case}/sites/{id}`  the one site chosen, for its four corners; a refusal (403, 404) is the same as no site
 *
 * Any refusal, any answer this reader cannot read, or no pinned site, draws **no layer and says nothing**: a refusal must not hint that a
 * site exists, and a site plan must never take the map away. A 401 is the session ending, as for every read of the page. The site asked for
 * in the address (`site=<id>`) counts only if the list holds it; any other value is ignored, as if it had not been sent. The plan's picture
 * is the plan page's own address (`.../sites/{id}/image`), fetched by the map module through the `/v1` forwarder, which authorises it again.
 */
import type { Call, Reply } from "./conduit.js";
import { v1 } from "./conduit.js";
import { readSite } from "./views/sitePlansWords.js";

export interface SitePlanChoice {
  id: string;
  label: string;
}

export interface SitePlanLayer {
  id: string;
  label: string;
  /** The plan's picture, an address on this service. */
  image: string;
  /** The picture's four corners as the map places it: top left, top right, bottom right, bottom left, each `[lon, lat]`. */
  corners: [[number, number], [number, number], [number, number], [number, number]];
  /** The case's other pinned sites, to choose between; empty when there is one. */
  others: SitePlanChoice[];
  /** Whether the layer is drawn at first: when the person has made no map choice, or chose "A site plan" (`sitePlanStartsOn`). */
  on: boolean;
}

/** The list's rows that are pinned to the map, read strictly: `undefined` for any other shape (the list is then no layer, not an error). */
export function pinnedSitesOf(body: unknown): SitePlanChoice[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const out: SitePlanChoice[] = [];
  for (const row of body as unknown[]) {
    if (typeof row !== "object" || row === null || Array.isArray(row)) return undefined;
    const r = row as Record<string, unknown>;
    if (typeof r["id"] !== "string" || r["id"] === "" || r["id"].includes("/") || typeof r["label"] !== "string" || r["label"] === "" || typeof r["calibrated"] !== "boolean") return undefined;
    if (r["calibrated"]) out.push({ id: r["id"], label: r["label"] });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "en-GB") || (a.id < b.id ? -1 : 1));
}

/** The site asked for in the address: one plain value, or none. */
export function requestedSite(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" && value.length <= 200 && !value.includes("/") ? value : undefined;
}

export async function sitePlanLayer(call: (what: Call) => Promise<Reply>, caseId: string, asked: unknown, on: boolean, ended: () => never): Promise<SitePlanLayer | undefined> {
  const list = await call({ path: v1("investigations", caseId, "sites") });
  if (list.status === 401) ended();
  const pinned = list.status === 200 ? pinnedSitesOf(list.json) : undefined;
  if (pinned === undefined || pinned.length === 0) return undefined;
  const wanted = requestedSite(asked);
  const chosen = pinned.find((s) => s.id === wanted) ?? pinned[0];
  if (chosen === undefined) return undefined;
  const one = await call({ path: v1("investigations", caseId, "sites", chosen.id) });
  if (one.status === 401) ended();
  const site = one.status === 200 ? readSite(one.json, caseId) : undefined;
  if (site === undefined || site.id !== chosen.id || site.points === null || site.points.length !== 4) return undefined;
  const p = site.points as { lat: number; lon: number }[];
  const at = (i: number): [number, number] => [(p[i] as { lon: number }).lon, (p[i] as { lat: number }).lat];
  return {
    id: chosen.id,
    label: chosen.label,
    image: v1("investigations", caseId, "sites", chosen.id, "image"),
    corners: [at(0), at(1), at(2), at(3)],
    others: pinned.filter((s) => s.id !== chosen.id),
    on,
  };
}
