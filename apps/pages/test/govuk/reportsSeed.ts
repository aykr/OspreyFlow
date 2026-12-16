/**
 * The Reports seed the owner named for 0.7.5 group 6 (the plan's Step 0 table), as the report canvas's fixture Conduit holds it:
 *
 *   "Throw-over weeks"  published, four blocks (the throw-overs by week, the calls by week, visits by day and hour, and the handset
 *                       dossier cited), the calls block carrying the withheld-source note for an analyst whose clearance is below
 *                       one call's source (R99: withheld, never counted as zero)
 *   "Wing F visits"     a draft, two blocks (visits by week, and a table of them)
 *
 * Assumption (said in the group 6 report): the prototype's fourth block is a breakdown of people by wing; the owner's brief says one
 * block cites the handset dossier, so the fourth block here is that dossier (`d-handset`, `dossiersConduit.ts`'s) and the breakdown is
 * not seeded. The fixture holds what the real route holds (`reportCanvasConduit.ts`'s refusals); it is a test double, not seed data for
 * the product (the other builder owns the product's seed).
 */
import { PEOPLE } from "./dossiersConduit.js";
import { canvasWorld } from "./reportCanvasConduit.js";
import type { CanvasBlock, CanvasWorld } from "./reportCanvasConduit.js";

const T = (day: number): string => `2026-12-0${day}T10:00:00Z`;

const event = (id: string, kind: string, view: string, x: number, y: number, w: number, h: number, from = "2026-03-01", to = "2026-04-30"): CanvasBlock => ({
  id, source: "event", kind, view, property: null, date_from: from, date_to: to, x, y, w, h,
});

export const THROW_OVER_WEEKS = "Throw-over weeks";
export const WING_F_VISITS = "Wing F visits";

export function reportsSeed(): CanvasWorld {
  const base = canvasWorld();
  const throwOvers: CanvasBlock[] = [
    event("b-throw", "THROWOVER", "over_time", 0, 0, 6, 4),
    event("b-call", "CALLED", "over_time", 6, 0, 6, 5),
    event("b-visit", "VISITED", "day_hour", 0, 5, 7, 4),
    { id: "b-handset", source: "dossier", kind: "d-handset", view: "summary", property: null, date_from: null, date_to: null, x: 7, y: 5, w: 5, h: 3 },
  ];
  const wingF: CanvasBlock[] = [event("b-vweek", "VISITED", "over_time", 0, 0, 6, 4), event("b-vtable", "VISITED", "table", 6, 0, 6, 4)];
  return {
    ...base,
    reports: [
      { id: "r-wing", started_by: PEOPLE.alex!.id, published: [], versions: [{ version: 1, made_by: PEOPLE.alex!.id, made_at: T(6), title: WING_F_VISITS, blocks: wingF }] },
      { id: "r-throw", started_by: PEOPLE.priya!.id, published: [1], versions: [{ version: 1, made_by: PEOPLE.priya!.id, made_at: T(5), title: THROW_OVER_WEEKS, blocks: throwOvers }] },
    ],
    dossiers: [
      { id: "d-handset", marking: "OFFICIAL", hypothesis: "Ryan Vance runs the handset supply on Wing F" },
      { id: "d-callum", marking: "OFFICIAL", hypothesis: "Callum Vance throws the packages himself" },
      { id: "d-source", marking: "SECRET", hypothesis: "A source says the throw-overs are paid for from outside" },
    ],
  };
}
