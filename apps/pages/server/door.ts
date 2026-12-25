/**
 * The door's entry for the areas (ADR-163 decision 2): what a page imports to reach the frame's request context. The door
 * itself is the shell's (`areas/shell/server/door.ts`); this file only re-exports it, from the common layer, so an area
 * page importing it is not a reach-across into the shell (`apps/pages/scripts/reachAcross.mjs`: the common layer is never one) and
 * step 2 adds no entry to the report (the adviser's 045, points 2 and 3). An area imports the door from here and never
 * from `areas/shell/`, which the reach-across check refuses (`test/shell/door-entry.test.ts`).
 */
export * from "../areas/shell/server/door.js";
