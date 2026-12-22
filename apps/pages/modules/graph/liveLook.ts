// The owner's look of 6 December 2026, 17:08, item 2 ("items don't stand out"): each item drawn in its type's channel colour and shape,
// as the ontology assigns them (`packages/schemas/domain.py` `EntityTypeDef.channel` and `.shape`; DESIGN.md §3.4: hue is never the
// only encoding, every channel is paired with a shape), sized by how connected it is, and the same mark beside its type in the legend.
// Plain TypeScript, no DOM: the page reads the tokens and writes the drawing's attributes.

/** The shapes the canvas draws: the shared ontology loader's seven (`packages/glass-shared/src/ontology/schema.ts`, `KNOWN_SHAPES`;
 * `color/nodeVisual.ts`'s `NodeShape`), each as a shape of its own (the conductor's ruling C-2039, revised 20:40), so hue is never
 * the only encoding (DESIGN.md §3.4). */
export const CANVAS_SHAPES = ["circle", "square", "diamond", "hexagon", "triangle", "page", "pin"] as const;
export type CanvasShape = (typeof CANVAS_SHAPES)[number];

/** The nine channels the design system defines (`DATA_CHANNELS`); anything else is no channel. */
export const CHANNELS = ["ochre", "rose", "plum", "violet", "indigo", "azure", "cyan", "jade", "moss"] as const;

/** An ontology's shape as the canvas draws it: itself; one the shared loader does not know (which it refuses) a circle. */
export function canvasShapeOf(shape: unknown): CanvasShape {
  const named = typeof shape === "string" ? shape.trim().toLowerCase() : "";
  return (CANVAS_SHAPES as readonly string[]).includes(named) ? (named as CanvasShape) : "circle";
}

export interface ItemLook {
  /** One of `CHANNELS`, or null: the type has none in the ontology (or the ontology is unread), and is drawn in the quiet colour. */
  channel: string | null;
  shape: CanvasShape;
}

/** A type's look from the ontology's entity types as `/v1/ontology` sends them. */
export function lookOf(type: string, entityTypes: readonly { name: string; channel?: unknown; shape?: unknown }[]): ItemLook {
  const def = entityTypes.find((t) => t.name === type);
  const channel = typeof def?.channel === "string" && (CHANNELS as readonly string[]).includes(def.channel) ? def.channel : null;
  return { channel, shape: canvasShapeOf(def?.shape) };
}

/**
 * The most items the page draws whole, each with its type's mark, sized by its links, its links in the page's weights and its labels thinned
 * clear of one another. Past it a graph is drawn as Sigma's plain dots (the frame budget's), which the workspace's own canvas also does. It was
 * 200 until the owner's sweep of 13 December 2026: the Prison Intelligence case holds 269 items, and at 200 and over every item was a dot two
 * units across, which on a graph that size is a fraction of a pixel, so no shape or icon showed and only the names did.
 */
export const WHOLE_GRAPH_MOST = 1000;
/** The number of items the sizes below are drawn for: a graph of this many or fewer is drawn at them as they are. */
export const SIZE_REFERENCE_ITEMS = 40;

/**
 * How many times larger an item is drawn, in the canvas's own units, on a graph of `order` items. The layout spreads items by their links,
 * so its extent grows as the square root of how many there are, and Sigma draws an item's size in those units: the same size on a larger
 * graph is a smaller mark on the screen. Scaling by the same square root keeps an item the same few pixels across whatever the case's
 * size, as the prototype and 0.6.0 draw it, and the zoom still enlarges it.
 */
export function sizeScale(order: number): number {
  return Math.max(1, Math.sqrt(Math.max(order, 1) / SIZE_REFERENCE_ITEMS));
}

/** The smallest and largest an item is drawn on a small graph (Sigma's size: its radius in pixels). */
export const LOOK_SIZE_LEAST = 10;
export const LOOK_SIZE_MOST = 22;

/** An item's size by its links against the most any item has: the square root, so a hub stands out and a leaf stays readable. */
export function sizeByLinks(links: number, most: number): number {
  if (most <= 0 || links <= 0) return LOOK_SIZE_LEAST;
  const part = Math.sqrt(Math.min(links, most) / most);
  return Math.round((LOOK_SIZE_LEAST + (LOOK_SIZE_MOST - LOOK_SIZE_LEAST) * part) * 10) / 10;
}

/** D-299 (hand-off 103, part 3): the least an item's disc is drawn across at the fit on a graph whose sizes are capped, in pixels: GQ1's 8 and
 * a pixel for the sizes' rounding and the refit after items are parted (`discsApart`). */
export const DISC_LEAST_PX = 9;

/** A drawn item at the fit: its middle and its disc's radius, in the canvas's pixels. */
export interface FitDisc {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/**
 * How much smaller each item is drawn on a graph of more than `SIZE_REFERENCE_ITEMS` items, so that no two discs overlap at the fit (D-299,
 * hand-off 103, part 3: on the 269-item case the smallest disc was 67 to 71 pixels across and the discs covered one another). `discs` are the
 * items as drawn at the fit. First every item by one factor, the room the closest pair leaves (so a hub still stands out); then an item still
 * nearer another than their two radii is capped to half the distance to its nearest neighbour. No disc is drawn under `DISC_LEAST_PX` across
 * (where two items are nearer than that, they still overlap), and none larger than it was. `factors`: each item's factor, at most 1;
 * `overlaps`: the pairs of discs still drawn over each other at the fit.
 */
export function discCaps(discs: readonly FitDisc[]): { factors: Map<string, number>; overlaps: number } {
  const least = DISC_LEAST_PX / 2;
  const nearest = discs.map(() => Infinity);
  let room = 1;
  for (let i = 0; i < discs.length; i++) {
    for (let k = i + 1; k < discs.length; k++) {
      const a = discs[i] as FitDisc;
      const b = discs[k] as FitDisc;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      nearest[i] = Math.min(nearest[i] as number, d);
      nearest[k] = Math.min(nearest[k] as number, d);
      if (a.radius + b.radius > 0) room = Math.min(room, d / (a.radius + b.radius));
    }
  }
  const smallest = Math.min(...discs.map((d) => d.radius));
  const factor = smallest > 0 ? Math.max(room, Math.min(1, least / smallest)) : room;
  const radii = discs.map((d, i) => (d.radius <= 0 ? 0 : Math.max(Math.min(d.radius * factor, (nearest[i] as number) / 2), Math.min(least, d.radius))));
  const factors = new Map(discs.map((d, i) => [d.id, d.radius <= 0 ? 1 : (radii[i] as number) / d.radius]));
  let overlaps = 0;
  for (let i = 0; i < discs.length; i++) {
    for (let k = i + 1; k < discs.length; k++) {
      const a = discs[i] as FitDisc;
      const b = discs[k] as FitDisc;
      if (Math.hypot(a.x - b.x, a.y - b.y) < (radii[i] as number) + (radii[k] as number) - 1e-9) overlaps++;
    }
  }
  return { factors, overlaps };
}
