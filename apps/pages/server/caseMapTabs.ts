/**
 * The case map's seven side-column tabs, on the server (0.7.5 group 3; the binding prototype's "Case map"). The tabs are plain links to the
 * map's own address with `tab=<key>`, so each is a page of its own with scripts off; with scripts on, `modules/map/caseMapTabs.ts` shows a
 * pane without a reload. Every pane is drawn (the others hidden), so every part's own ids stay in the page and the parts' modules keep
 * working. The tab is a view only: it adds no read, and what each pane says is the part's own.
 *
 * Which pane opens: the `tab` field when it is one of the seven; otherwise the pane of what the address has chosen (a place or a place
 * searched: Places; a hotspot cell: Hotspots; a boundary: Boundary; a trail's own field: Trail), and otherwise Throw-overs, as the
 * prototype opens. A `tab` that is none of the seven opens the same, and is not echoed; a `tab` given twice is the one 404 of the page.
 */
import type { Request } from "express";

import { MAP_TABS_WORDS, TAB_KEYS } from "./views/caseMapTabsWords.js";
import type { TabKey } from "./views/caseMapTabsWords.js";

export interface MapTab {
  key: TabKey;
  text: string;
  href: string;
  current: boolean;
}

const isKey = (value: unknown): value is TabKey => typeof value === "string" && (TAB_KEYS as readonly string[]).includes(value);
const given = (query: Request["query"], ...names: string[]): boolean => names.some((name) => query[name] !== undefined);

/** The pane the address opens, or `"twice"` for a `tab` given more than once. */
export function openTab(query: Request["query"]): TabKey | "twice" {
  const field = query["tab"];
  if (Array.isArray(field)) return "twice";
  if (isKey(field)) return field;
  if (given(query, "place", "find", "at")) return "places";
  if (given(query, "cell")) return "hotspots";
  if (given(query, "boundary", "inside")) return "boundary";
  if (given(query, "trail", "trail_from", "trail_to", "trail_tolerance", "trail_at", "trail_step", "play")) return "trail";
  return "throwovers";
}

/**
 * The tabs, each a link to this same page with its own `tab`. Every other plain field of the address goes with it (the case, the dates, a
 * boundary, the trail's choices), except the answer-as-data field, the place chosen and `play` (an item's id), which belong to the pane they were made in.
 */
export function tabsOf(query: Request["query"], open: TabKey, site?: string): MapTab[] {
  const kept = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    // `play` names an item by its id, which is in no link of the page (the trail's own subjects are by index); `answer` is data, not a page.
    // `site` is the one site plan drawn, given by the caller once the sites list has held it: what was asked for is not echoed (0.7.5 group 3).
    if (name === "tab" || name === "answer" || name === "place" || name === "play" || name === "site") continue;
    if (typeof value === "string") kept.set(name, value);
  }
  if (site !== undefined) kept.set("site", site);
  return TAB_KEYS.map((key) => {
    const params = new URLSearchParams(kept);
    params.set("tab", key);
    return { key, text: MAP_TABS_WORDS.tabs[key], href: `/cases/map?${params.toString()}#case-map-tabs`, current: key === open };
  });
}
