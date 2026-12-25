/**
 * A board drawn as a picture on its GOV.UK page (slice GG4e1; ADR-143 C6 and decision 4; ADR-152 decisions 5 and 8; scenario BD48 to
 * BD55): where each item stands, where each link's two ends are, and how tall the surface is. Pure: nothing here is a call, and no place
 * worked out here is written anywhere. The template (`views/board-picture.njk`) writes what this gives, as attributes of an SVG;
 * every colour and dash is a class of `packages/design/primitives.css`, which the pages' stylesheet is built from.
 *
 * **Drawn from the items given and from nothing else** (rule 3). The items and links are those the route sent this reader. A stored place
 * is looked up for one of those items alone, so a place the layout holds for any other id changes nothing: not a mark, not where the grid
 * begins, not how tall the surface is. A link is a line only when both its ends are among the items given.
 *
 * **The surface** is 960 by 480 (the conductor's answer of 28 November 2026). A stored place is a fraction of its width and height, kept
 * within 0.05 and 0.95, as the React board draws one: its surface is 480 high and as wide as the window
 * (`apps/workspace/src/boards/boards.css`, `.board__surface`), and it places and clamps by fraction (`boardModel.ts`, `placed` and
 * `clamp`). 0, 0 is a stored place like any other.
 *
 * **An item with no stored place** (a reference of a board made from a selection or a view, which saves no layout) stands on a grid:
 * columns 192 apart and rows 120 apart, filled left to right in the order sent, the first row 120 below the lowest stored place (at the
 * top when no item has one). When the grid does not fit, the surface grows taller; no item is moved onto another or left out (the
 * conductor's second answer of 28 November 2026).
 *
 * **Past 500 items no picture is drawn**, and the page says so (rule 2: never a part of the board). An item's box is 160 by 52 (the prototype's), so a centre is kept
 * far enough from every side for the box to be whole on the surface, as well as within 0.05 and 0.95; a label longer than the box takes is cut with a mark, as the React board cuts one, and is
 * whole in its table.
 */
const SURFACE_WIDTH = 960;
const SURFACE_HEIGHT = 480;
/** The surface's stored height (slice GG4e2): a place is kept as a fraction of it, as the React board keeps it; a picture grown
 * taller for its unplaced items keeps the same stored height. */
export const BOARD_SURFACE_HEIGHT = SURFACE_HEIGHT;
const GRID_COLUMN = 192;
const GRID_ROW = 120;
const PICTURE_LIMIT = 500;
const ITEM_WIDTH = 160;
const ITEM_HEIGHT = 52;
/** The least room between two drawn items (0.7.6 item 7.8): boxes never touch. */
const ITEM_GAP = 16;
/** The most characters, by code point, written on an item's box. */
const LABEL_LIMIT = 20;

export interface Place {
  x: number;
  y: number;
}

/** Where an item stands (the prototype's Board screen): in the dataset, or one a person added on a board, then verified, rejected or merged. */
export type Stand = "dataset" | "added" | "verified" | "rejected" | "merged";

export interface PictureNode {
  id: string;
  label: string;
  drawn: boolean;
  /** The item's type, said on its box under its name. */
  type?: string;
}

export interface PictureLink {
  source: string;
  target: string;
  drawn: boolean;
}

/** An item as drawn: its centre, its box's top left corner and what is written on it. No id of it is kept. */
export interface PictureItem {
  x: number;
  y: number;
  left: number;
  top: number;
  label: string;
  drawn: boolean;
  /** The line under the name: the type, and where the item stands once the submissions were read (`withStands`). */
  typeLine: string;
  /** ET-S (0.7.7): the type line in full where the box cuts it (a new type, its class and who it waits for), for the panel's line. */
  said?: string;
  stand: Stand | undefined;
}

export interface PictureLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  drawn: boolean;
}

export type BoardPicture =
  | { kind: "picture"; width: number; height: number; box: { width: number; height: number }; items: PictureItem[]; lines: PictureLine[] }
  | { kind: "too-large" };

/** A coordinate to two places, so a fraction of the surface is written as the number it is. */
const rounded = (value: number): number => Math.round(value * 100) / 100;

/** A stored fraction on a side of the surface, kept where the React board keeps it. */
const onSide = (value: number, side: number, half: number): number => rounded(Math.min(side - half, Math.max(half, Math.min(0.95, Math.max(0.05, value)) * side)));

function written(label: string): string {
  const characters = [...label];
  return characters.length <= LABEL_LIMIT ? label : `${characters.slice(0, LABEL_LIMIT - 1).join("")}…`;
}

/** The picture of these items and links, their places from `layout`; `undefined` when there is no item to draw. */
export function boardPicture(nodes: readonly PictureNode[], links: readonly PictureLink[], layout: Readonly<Record<string, Place>>): BoardPicture | undefined {
  if (nodes.length === 0) return undefined;
  if (nodes.length > PICTURE_LIMIT) return { kind: "too-large" };
  const stored = new Map<string, Place>();
  for (const node of nodes) {
    const kept = Object.hasOwn(layout, node.id) ? layout[node.id] : undefined;
    if (kept !== undefined) stored.set(node.id, { x: onSide(kept.x, SURFACE_WIDTH, ITEM_WIDTH / 2), y: onSide(kept.y, SURFACE_HEIGHT, ITEM_HEIGHT / 2) });
  }
  // A stored layout that stands items on each other (a board saved with every item at one place) cannot be read, so the picture draws every item
  // on the grid instead, as an item with no stored place; nothing is written (hand-off 008: the board opens with every item in view).
  const placed = [...stored.values()];
  const piled = placed.some((p, i) => placed.some((q, k) => k > i && Math.abs(p.x - q.x) < ITEM_WIDTH * 0.25 && Math.abs(p.y - q.y) < ITEM_HEIGHT * 0.25));
  if (piled) stored.clear();
  // 0.7.6 items 7.8, 8.26 and 8.35: a stored place that would stand an item on or against one already drawn (in the nodes' order) draws it
  // at the nearest free place to its right, then the rows below, so no box hides another's name; an item clear of the others keeps its own
  // place, and nothing is written (the person's layout stands; Tidy rearranges it).
  const kept: Place[] = [];
  let lowest = 0;
  const clear = (place: Place): boolean => kept.every((q) => Math.abs(place.x - q.x) >= ITEM_WIDTH + ITEM_GAP || Math.abs(place.y - q.y) >= ITEM_HEIGHT + ITEM_GAP);
  // Every node is visited; only one with a stored place is moved (no item is left out by this step).
  for (const node of nodes) {
    const from = stored.get(node.id);
    if (from !== undefined) {
      let place: Place = from;
      for (let tries = 0; !clear(place) && tries < PICTURE_LIMIT; tries += 1) {
        const right: number = place.x + ITEM_WIDTH + ITEM_GAP;
        place = right <= SURFACE_WIDTH - ITEM_WIDTH / 2 ? { x: right, y: place.y } : { x: ITEM_WIDTH / 2 + ITEM_GAP, y: place.y + ITEM_HEIGHT + ITEM_GAP };
      }
      stored.set(node.id, place);
      kept.push(place);
      lowest = Math.max(lowest, place.y);
    }
  }
  const firstRow = stored.size === 0 ? GRID_ROW / 2 : [...stored.values()].reduce((lowest, place) => Math.max(lowest, place.y), 0) + GRID_ROW;
  const columns = Math.floor(SURFACE_WIDTH / GRID_COLUMN);
  const places = new Map<string, Place>();
  let onGrid = 0;
  // An item moved below the board's stored height grows the picture to hold it.
  let height = Math.max(SURFACE_HEIGHT, rounded(lowest + ITEM_HEIGHT / 2));
  const items = nodes.map((node): PictureItem => {
    let place = stored.get(node.id);
    if (place === undefined) {
      place = { x: GRID_COLUMN / 2 + (onGrid % columns) * GRID_COLUMN, y: rounded(firstRow + Math.floor(onGrid / columns) * GRID_ROW) };
      onGrid += 1;
      height = Math.max(height, rounded(place.y + GRID_ROW / 2));
    }
    places.set(node.id, place);
    return { x: place.x, y: place.y, left: rounded(place.x - ITEM_WIDTH / 2), top: rounded(place.y - ITEM_HEIGHT / 2), label: written(node.label), drawn: node.drawn, typeLine: written(node.type ?? ""), stand: undefined };
  });
  const lines: PictureLine[] = [];
  for (const link of links) {
    const from = places.get(link.source);
    const to = places.get(link.target);
    if (from !== undefined && to !== undefined) lines.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, drawn: link.drawn });
  }
  return { kind: "picture", width: SURFACE_WIDTH, height, box: { width: ITEM_WIDTH, height: ITEM_HEIGHT }, items, lines };
}
