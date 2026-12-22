// The places lit and selected by the map's timeline dock, drawn on the map (the owner's ruling of 12 December 2026: Play and Select what is
// shown on the map in 0.7.5). A part of the case map (`case-map.page.ts`'s PARTS), given the map once it has loaded:
//
//   lit        the places with events in the dates shown are drawn whole, the others faint (the places layer's own icon opacity); with no
//              dates every place is whole. The table and the dock's status line say the same in words (colour is never the only signal).
//   selected   Select what is shown rings the places lit now, on a layer of its own over the places, from the same source (each place's
//              index, `i`, and never an id); the live line under the map names them.
//
// Colours are tokens only (`context.token`), read from the page's own stylesheet.
import type { CaseMapPart } from "./caseMapContext.js";
import { PLACES_LAYER, PLACES_SOURCE } from "./caseMapLayers.js";
import { MAP_MARKS } from "./caseMapPlay.js";
import { MOTION_MS, motionMs } from "../reducedMotion.js";

export const SELECTED_LAYER = "case-places-selected";
/** How faint a place the dates do not light is drawn. */
export const FAINT = 0.3;

/** The places layer's opacity for the places lit: every place whole with no dates; else the lit whole and the rest faint. */
export function opacityFor(lit: readonly number[] | null): number | unknown[] {
  return lit === null ? 1 : ["case", ["in", ["get", "i"], ["literal", [...lit]]], 1, FAINT];
}

/** How long a place takes to light or dim at a step of Play: MapLibre's own default fade for a paint change. */
export const MARKS_FADE_MS = MOTION_MS.marksFade;

/** The places' fade at each step: none under reduced motion (ADR-155; WCAG 2.3.3), so the step changes at once and nothing else moves. */
export function marksFade(): { duration: number; delay: number } {
  return { duration: motionMs(MARKS_FADE_MS), delay: 0 };
}

/** The selected layer's filter: the places selected, by their index. */
export function selectedFilter(selected: readonly number[]): unknown[] {
  return ["in", ["get", "i"], ["literal", [...selected]]];
}

export const wireMapMarks: CaseMapPart = ({ map, token, container }) => {
  if (!map.getLayer(PLACES_LAYER) || !map.getSource(PLACES_SOURCE)) return;
  const fade = marksFade();
  map.setPaintProperty(PLACES_LAYER, "icon-opacity-transition", fade as never);
  container.setAttribute("data-marks-fade", String(fade.duration));
  if (!map.getLayer(SELECTED_LAYER)) {
    map.addLayer({
      id: SELECTED_LAYER,
      type: "circle",
      source: PLACES_SOURCE,
      filter: selectedFilter([]) as never,
      paint: { "circle-radius": 16, "circle-opacity": 0, "circle-stroke-width": 3, "circle-stroke-color": token("text-primary") },
    });
  }
  const draw = (lit: readonly number[] | null, selected: readonly number[]): void => {
    map.setPaintProperty(PLACES_LAYER, "icon-opacity", opacityFor(lit) as never);
    map.setFilter(SELECTED_LAYER, selectedFilter(selected) as never);
  };
  const waiting = MAP_MARKS.pending;
  MAP_MARKS.draw = draw;
  if (waiting) draw(waiting[0], waiting[1]);
};
