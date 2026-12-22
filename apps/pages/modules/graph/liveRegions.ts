// The regions drawn on the live graph's canvas, under its items (ADR-155 decision 2: "the picture carries the meaning"; the frozen prototype's
// Live graph screen, and 0.6): a CIRCLE around each clustered bubble with its name and count, and a dashed, tinted BOUNDARY around each community
// with a chip that folds it ("▾ Name · 5" / "▸ Name · 5, folded"). The chip is a button with a spoken name ("Collapse <name>" / "Expand <name>"),
// so folding is by keyboard as well as by pointer.
//
// It draws what it is given and nothing else: the page says which regions there are (`set`), and this redraws them at the items' places on the
// screen after each frame the renderer draws (coalesced into one animation frame), so a drag or a zoom keeps them round their items. It reads
// no data and sends nothing. The drawing is an SVG under Sigma's own canvases (the canvases are transparent over the page's grid), and the chips
// a layer above them; both ignore the pointer except the chips themselves.

export interface Region {
  /** Stable for the region: its group's id (the chip's focus survives a redraw by it). */
  key: string;
  kind: "bubble" | "community";
  /** The group's name, said with the count: "Wing F and its yards · 5". */
  label: string;
  /** The items in it that are drawn (a folded group's one stand-in alone). */
  ids: readonly string[];
  /** How many items it holds, folded or not. */
  count: number;
  /** A community's tint (a colour token's value). */
  tint?: string;
  folded?: boolean;
  /** A community's fold: pressing the chip. */
  onToggle?: () => void;
}

export interface RegionWords {
  collapse: (name: string) => string;
  expand: (name: string) => string;
  folded: string;
}

/** A box on the canvas, in its pixels. */
export interface PlaceBox {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** The screen position and size of an item; `null` for one not drawn. */
export type Locate = (id: string) => { x: number; y: number; r: number } | null;

/** The module's one style write (ADR-152 decision 3, listed in `glass-shared/src/PATTERNS.md`): a chip's place, as the two custom
 * properties `plain.css` reads for its left and top. */
function setRegionChipPlace(chip: HTMLElement, x: number, y: number): void {
  chip.style.pointerEvents = "auto";
  chip.style.setProperty("--region-chip-x", `${x}px`);
  chip.style.setProperty("--region-chip-y", `${y}px`);
}

/** The module's other style write (listed in `PATTERNS.md`): the regions' two layers (the drawing and the chips' layer) cover the canvas
 * and let the pointer through, whatever the stylesheet holds or whether it reaches them (a drag must reach the canvas's own layer). */
function setRegionLayerBox(layer: Element): void {
  (layer as HTMLElement | SVGElement).style.cssText = "position:absolute;inset:0;pointer-events:none";
}

const SVG = "http://www.w3.org/2000/svg";

/** The gap kept between a chip and an item's label (the labels' own clearance, `LABEL_CLEARANCE_PX`). */
const CHIP_CLEARANCE_PX = 3;

/**
 * Where a community's chip goes (D-299, hand-off 103: no item's label is drawn under a chip): the index in `spots` (its boundary's top left
 * first, the place it has always had) of the first spot where a chip of `size` lies clear of every box in `avoid` (the items' labels drawn,
 * and the chips already placed). The spot it holds now (`current`) is kept while it is clear, so a chip does not jump back and forth as the
 * labels are chosen again; where no spot is clear, the one over the fewest (the first of those), and the labels under it give way.
 */
export function chipSpot(spots: readonly { x: number; y: number }[], size: { w: number; h: number }, avoid: readonly PlaceBox[], current: number | undefined): number {
  const covered = (i: number): number => {
    const at = spots[i];
    if (!at) return Infinity;
    const box = { l: at.x, t: at.y, r: at.x + size.w, b: at.y + size.h };
    return avoid.filter((o) => box.l < o.r + CHIP_CLEARANCE_PX && o.l < box.r + CHIP_CLEARANCE_PX && box.t < o.b + CHIP_CLEARANCE_PX && o.t < box.b + CHIP_CLEARANCE_PX).length;
  };
  if (current !== undefined && covered(current) === 0) return current;
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < spots.length; i++) {
    const n = covered(i);
    if (n === 0) return i;
    if (n < least) {
      least = n;
      best = i;
    }
  }
  return best;
}

export interface Regions {
  set(regions: readonly Region[]): void;
  /** Redraws now (the page calls it after it moves items itself). */
  redraw(): void;
  destroy(): void;
}

/** `avoid`: the boxes a community's chip is kept clear of where its boundary has room (the items' labels drawn, in the container's pixels). */
export function mountRegions(container: HTMLElement, locate: Locate, words: RegionWords, onFrame: (listener: () => void) => () => void, avoid: () => readonly PlaceBox[] = () => []): Regions {
  const doc = container.ownerDocument;
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("class", "live-graph__regions");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  setRegionLayerBox(svg);
  const chips = doc.createElement("div");
  chips.className = "live-graph__region-chips";
  setRegionLayerBox(chips);
  container.insertBefore(svg, container.firstChild);
  container.append(chips);

  let regions: readonly Region[] = [];
  let queued = 0;
  const chipFor = new Map<string, HTMLButtonElement>();
  /** Each chip's spot (its index among the spots tried) and its size, read again only when its words change. */
  const spotFor = new Map<string, number>();
  const sizeFor = new Map<string, { text: string; w: number; h: number }>();

  const draw = (): void => {
    queued = 0;
    const width = container.clientWidth;
    const height = container.clientHeight;
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    const shapes: SVGElement[] = [];
    const seen = new Set<string>();
    const kept: PlaceBox[] = [...avoid()];
    for (const region of regions) {
      const points = region.ids.flatMap((id) => {
        const at = locate(id);
        return at === null ? [] : [at];
      });
      if (points.length === 0) continue;
      seen.add(region.key);
      let chipX: number;
      let chipY: number;
      if (region.kind === "bubble") {
        const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
        const radius = Math.max(36, ...points.map((p) => Math.hypot(p.x - cx, p.y - cy) + p.r + 14));
        const circle = doc.createElementNS(SVG, "circle");
        circle.setAttribute("cx", String(cx));
        circle.setAttribute("cy", String(cy));
        circle.setAttribute("r", String(radius));
        circle.setAttribute("class", "live-graph__bubble");
        circle.setAttribute("data-region", region.key);
        shapes.push(circle);
        const text = doc.createElementNS(SVG, "text");
        text.setAttribute("x", String(cx));
        text.setAttribute("y", String(cy - radius - 6));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("class", "live-graph__bubble-label");
        text.textContent = region.label + " (" + region.count + ")";
        shapes.push(text);
        continue;
      }
      const pad = 16;
      const left = Math.min(...points.map((p) => p.x - p.r)) - pad;
      const right = Math.max(...points.map((p) => p.x + p.r)) + pad;
      const top = Math.min(...points.map((p) => p.y - p.r)) - pad - 14;
      const bottom = Math.max(...points.map((p) => p.y + p.r)) + pad;
      const box = doc.createElementNS(SVG, "rect");
      box.setAttribute("x", String(left));
      box.setAttribute("y", String(top));
      box.setAttribute("width", String(Math.max(40, right - left)));
      box.setAttribute("height", String(Math.max(30, bottom - top)));
      box.setAttribute("rx", "10");
      box.setAttribute("class", "live-graph__boundary");
      box.setAttribute("data-region", region.key);
      if (region.tint) box.setAttribute("fill", region.tint);
      shapes.push(box);
      let chip = chipFor.get(region.key);
      if (!chip) {
        chip = doc.createElement("button");
        chip.type = "button";
        chip.className = "live-graph__region-chip";
        chipFor.set(region.key, chip);
        chips.append(chip);
      }
      const current = regions.find((r) => r.key === region.key) ?? region;
      chip.textContent = (current.folded ? "▸ " : "▾ ") + current.label + " · " + (current.folded ? current.count + ", " + words.folded : current.count);
      chip.setAttribute("aria-label", current.folded ? words.expand(current.label) : words.collapse(current.label));
      chip.setAttribute("aria-expanded", String(!current.folded));
      // The handler is the current region's, so the chip (and the focus on it) stays put across a fold.
      chip.onclick = () => current.onToggle?.();
      const text = chip.textContent ?? "";
      let size = sizeFor.get(region.key);
      if (!size || size.text !== text) {
        size = { text, w: chip.offsetWidth, h: chip.offsetHeight };
        sizeFor.set(region.key, size);
      }
      const boxRight = left + Math.max(40, right - left);
      const boxBottom = top + Math.max(30, bottom - top);
      const spots = [
        { x: left + 6, y: top + 5 },
        { x: boxRight - 6 - size.w, y: top + 5 },
        { x: left + 6, y: boxBottom - 5 - size.h },
        { x: boxRight - 6 - size.w, y: boxBottom - 5 - size.h },
        { x: left + 6, y: top - size.h - 2 },
        { x: left + 6, y: boxBottom + 2 },
        { x: boxRight - 6 - size.w, y: top - size.h - 2 },
        { x: boxRight - 6 - size.w, y: boxBottom + 2 },
        { x: (left + boxRight - size.w) / 2, y: top - size.h - 2 },
        { x: (left + boxRight - size.w) / 2, y: boxBottom + 2 },
      ];
      const spot = chipSpot(spots, size, kept, spotFor.get(region.key));
      spotFor.set(region.key, spot);
      const at = spots[spot] as { x: number; y: number };
      chipX = at.x;
      chipY = at.y;
      kept.push({ l: chipX, t: chipY, r: chipX + size.w, b: chipY + size.h });
      setRegionChipPlace(chip, chipX, chipY);
    }
    for (const [key, chip] of chipFor) {
      if (seen.has(key) && regions.find((r) => r.key === key)?.kind === "community") continue;
      chip.remove();
      chipFor.delete(key);
      spotFor.delete(key);
      sizeFor.delete(key);
    }
    svg.replaceChildren(...shapes);
    container.setAttribute("data-regions", String(seen.size));
  };

  const schedule = (): void => {
    if (queued !== 0) return;
    queued = requestAnimationFrame(draw);
  };
  const stop = onFrame(schedule);

  return {
    set(next): void {
      regions = next;
      container.setAttribute("data-region-kind", next[0]?.kind ?? "none");
      draw();
    },
    redraw: draw,
    destroy(): void {
      stop();
      if (queued !== 0) cancelAnimationFrame(queued);
      svg.remove();
      chips.remove();
    },
  };
}
