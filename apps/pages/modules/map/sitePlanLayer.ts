// The site plan as a layer of the case map (0.7.5 group 3): the plan's picture placed over the basemap at the four corners the server worked out
// from the site's three pinned points (`server/caseMapSitePlan.ts`), under the places, links and heat, so they are drawn on it. The picture is
// fetched from this service's own address (`/v1/investigations/<case>/sites/<site>/image`), which the Conduit authorises again for the person.
// The data is checked here as it is anywhere a block of the page is read: anything that is not four numeric corners and an address of this
// service draws no layer.
export const SITE_PLAN_SOURCE = "site-plan";
export const SITE_PLAN_LAYER = "site-plan-picture";

export interface SitePlanData {
  label: string;
  image: string;
  corners: [[number, number], [number, number], [number, number], [number, number]];
  on: boolean;
}

const isNumber = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function sitePlanOf(raw: unknown): SitePlanData | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const d = raw as Record<string, unknown>;
  const corners = d["corners"];
  if (typeof d["label"] !== "string" || typeof d["image"] !== "string" || !d["image"].startsWith("/v1/") || typeof d["on"] !== "boolean") return undefined;
  if (!Array.isArray(corners) || corners.length !== 4) return undefined;
  for (const c of corners as unknown[]) {
    if (!Array.isArray(c) || c.length !== 2 || !isNumber(c[0]) || !isNumber(c[1]) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) return undefined;
  }
  return { label: d["label"], image: d["image"], corners: corners as SitePlanData["corners"], on: d["on"] };
}

/** The style's source and layer for the plan, `undefined` where the page has none. */
export function sitePlanStyle(raw: unknown, origin: string): { source: { type: "image"; url: string; coordinates: SitePlanData["corners"] }; layer: Record<string, unknown> } | undefined {
  const plan = sitePlanOf(raw);
  if (plan === undefined) return undefined;
  return {
    source: { type: "image", url: origin + plan.image, coordinates: plan.corners },
    layer: { id: SITE_PLAN_LAYER, type: "raster", source: SITE_PLAN_SOURCE, layout: { visibility: plan.on ? "visible" : "none" }, paint: { "raster-opacity": 0.85 } },
  };
}
