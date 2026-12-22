// The library's loading outline (UX foundations 1.2.0, 0.7.6 F10; `packages/themes/govuk/ui/loadingOutline.njk`): the static outline the
// server drew hidden, shown while a region's content loads and taken away when it has come.
//
//   start   the outline shown, and the region it stands for (`data-loading-outline="<region id>"`) marked `aria-busy="true"`
//   end     the outline taken out of the page and `aria-busy` cleared, whether the content came or failed (the page says its own failure)
// Nothing runs on its own: a page's module calls these around its own load, so a page with no outline gets nothing, and with scripts off
// the outline stays hidden and the page's own scripts-off view stands (pattern 2). No motion. It makes no request.

const ATTRIBUTE = "data-loading-outline";

const regionOf = (outline: HTMLElement): HTMLElement | null => {
  const id = outline.getAttribute(ATTRIBUTE);
  return id === null || id === "" ? null : outline.ownerDocument.getElementById(id);
};

/** The outline that stands for the region `regionId`, or null. */
export function loadingOutlineFor(regionId: string, within: ParentNode = document): HTMLElement | null {
  return Array.from(within.querySelectorAll<HTMLElement>(`[${ATTRIBUTE}]`)).find((el) => el.getAttribute(ATTRIBUTE) === regionId) ?? null;
}

/** Shows `outline` and marks its region busy; the region, or null (and nothing shown or marked) when the region is not on the page. */
export function startLoading(outline: HTMLElement | null): HTMLElement | null {
  if (outline === null) return null;
  const region = regionOf(outline);
  if (region === null) return null;
  region.setAttribute("aria-busy", "true");
  outline.hidden = false;
  return region;
}

/** Takes `outline` out of the page and clears its region's busy mark. Safe to call twice. */
export function endLoading(outline: HTMLElement | null): void {
  if (outline === null) return;
  regionOf(outline)?.removeAttribute("aria-busy");
  outline.remove();
}

/** Starts `outline`, waits for `work`, and ends it whether the work is done or fails; the work's own answer or error. */
export async function loadingWhile<T>(outline: HTMLElement | null, work: Promise<T>): Promise<T> {
  startLoading(outline);
  try {
    return await work;
  } finally {
    endLoading(outline);
  }
}
