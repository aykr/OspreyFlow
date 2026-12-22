/**
 * Adjustable column widths in the library's table pattern (adviser hand-off 059, the owner's word, D-239): built once, in `listTable` and
 * its frame `listTableFrame` (`packages/themes/<pack>/ui/listTable.njk`), so every table on the pattern has it and no page draws its own.
 * With scripts off the pack draws only the frame's data (`data-column-widths`): no handle, no button, the widths as they were.
 * `modules/list-table-columns.ts` (loaded on every page by the pack's frame) puts a resize handle on each column's header (a focusable
 * `separator`, "Resize column <header>", its width in px between a minimum and a maximum; the arrow keys and a pointer's drag) and
 * "Reset column widths" in the frame; the widths are kept in this browser under a named key. Nothing moves.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a look whose frame does not carry the pattern's column data, or that draws a handle or a button itself (scripts off)            -> LC1
 *  - a column without a handle, or a handle that is not a focusable, named separator with its value and limits                       -> LC2
 *  - the arrow keys, Home and End not resizing the column; a column shrinking below its minimum or past its maximum                   -> LC3
 *  - a pointer's drag on the handle not resizing it                                                                                   -> LC4
 *  - the widths not kept under the named key and drawn again; a key or value carrying anything but the table's name and the numbers   -> LC5
 *  - Reset column widths missing, or not giving the table back its own widths, its key and the focus                                  -> LC6
 *  - the table with its handles not accessible                                                                                        -> LC7
 *  - a transition or animation on the table's handles or columns; no visible focus ring on a handle                                   -> LC8
 *  - the module not loaded on every page by the pack's frame                                                                          -> LC9
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import nunjucks from "nunjucks";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PACKS, packFolder, packTemplateFolders, patternContractFolder } from "../../server/pack.js";
import { accessibilityProblems } from "./accessible.js";
import { barePage, click, drawn, key, scriptsOn, serialised } from "./atomDom.js";

const SAMPLE = (JSON.parse(readFileSync(join(patternContractFolder(), "listTable.json"), "utf8")) as { params: Record<string, unknown> }).params;
const COLUMNS = SAMPLE["columns"] as { keep: string; min: number; resize: string; reset: string } | undefined;
const load = () => import("../../modules/list-table-columns.js");
const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "packages", "themes", "govuk", "plain.css"), "utf8");
const KEY = "ospreyflow.columns.submitted-items";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Every header cell `width` px wide, as a browser lays it out (jsdom lays nothing out). */
const laidOut = (width: number) => (win: Window & typeof globalThis) => {
  win.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const w = this.tagName === "TH" ? (this.style.width === "" ? width : parseFloat(this.style.width)) : 0;
    return { width: w, height: 20, x: 0, y: 0, top: 0, left: 0, right: w, bottom: 20, toJSON: () => ({}) } as DOMRect;
  };
};

const pageData = (page: string): string => `<script type="application/json" id="page-data">{"page":"${page}"}</script>`;

async function table(body = drawn("listTable", SAMPLE), before: (win: Window & typeof globalThis) => void = laidOut(150)) {
  const { doc, win } = await scriptsOn(
    body,
    async () => {
      before(window as unknown as Window & typeof globalThis);
      return load();
    },
    barePage,
  );
  const frame = doc.querySelector<HTMLElement>("[data-column-widths]") as HTMLElement;
  const handles = Array.from(doc.querySelectorAll<HTMLElement>("[role=separator]"));
  const heads = Array.from(doc.querySelectorAll<HTMLElement>("thead th"));
  const reset = Array.from(doc.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.trim() === "Reset column widths");
  return { doc, win, frame, handles, heads, reset };
}

describe("the table pattern's column widths, drawn by every look (scripts off)", () => {
  for (const pack of PACKS) {
    it(`LC1 (${pack}): both macros draw the frame's column data, and no handle, no button and no width of their own`, () => {
      expect(COLUMNS, "the contract's sample names its columns' data").toBeDefined();
      expect(COLUMNS).toMatchObject({ keep: expect.any(String), min: expect.any(Number), resize: "Resize column", reset: "Reset column widths" });
      const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders(pack)), { autoescape: true });
      expect(packFolder(pack)).toBeTruthy();
      const list = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: SAMPLE });
      const framed = env.renderString('{% from "ui/listTable.njk" import listTableFrame %}{% call listTableFrame("Lists", { keep: "lists" }) %}<table class="govuk-table"><thead><tr><th scope="col">List</th></tr></thead><tbody><tr><td>One</td></tr></tbody></table>{% endcall %}', {});
      const bare = env.renderString('{% from "ui/listTable.njk" import listTableFrame %}{% call listTableFrame("Lists") %}<table class="govuk-table"><thead><tr><th scope="col">List</th></tr></thead></table>{% endcall %}', {});
      const plain = env.renderString('{% from "ui/listTable.njk" import listTable %}{{ listTable(p) }}', { p: { ...SAMPLE, columns: undefined } });
      for (const [html, keep] of [[list, COLUMNS?.keep], [framed, "lists"], [bare, null], [plain, null]] as [string, string | null][]) {
        const doc = new JSDOM(html).window.document;
        const frame = doc.querySelector(".app-list-table") as HTMLElement;
        expect(frame.hasAttribute("data-column-widths"), html.slice(0, 120)).toBe(true);
        expect(frame.getAttribute("data-keep")).toBe(keep);
        expect(Number(frame.getAttribute("data-min"))).toBeGreaterThanOrEqual(40);
        expect(frame.getAttribute("data-name-resize")).toBe("Resize column");
        expect(frame.getAttribute("data-label-reset")).toBe("Reset column widths");
        expect(doc.querySelectorAll("[role=separator], button:not([type=submit]), [style]").length).toBe(0);
      }
      expect(Number(new JSDOM(list).window.document.querySelector(".app-list-table")?.getAttribute("data-min"))).toBe(COLUMNS?.min);
    });
  }
});

describe("the table pattern's column widths with scripts on (`modules/list-table-columns.ts`)", () => {
  it("LC2: each column's header holds one handle: a focusable separator named after the column, with its width and limits", async () => {
    const { heads, handles } = await table();
    expect(heads.length).toBe(4);
    expect(handles.length).toBe(4);
    heads.forEach((th, i) => expect(th.contains(handles[i] as HTMLElement)).toBe(true));
    // Each header keeps its own name: the handle's words do not become part of it.
    expect(heads.map((th) => th.getAttribute("aria-label"))).toEqual(["What", "Added by", "Where it stands", "Action"]);
    expect(handles.map((h) => h.getAttribute("aria-label"))).toEqual(["Resize column What", "Resize column Added by", "Resize column Where it stands", "Resize column Action"]);
    for (const h of handles) {
      expect(h.tabIndex).toBe(0);
      expect(h.getAttribute("aria-orientation")).toBe("vertical");
      expect(h.getAttribute("aria-valuenow")).toBe("150");
      expect(h.getAttribute("aria-valuemin")).toBe(String(COLUMNS?.min));
      expect(Number(h.getAttribute("aria-valuemax"))).toBeGreaterThan(150);
      expect(h.getAttribute("aria-valuetext")).toBe("150 pixels wide");
    }
  });

  it("LC2b: a table a page draws inside `listTableFrame` with the `table` atom (one level in) gets its handles too", async () => {
    const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(packTemplateFolders("govuk")), { autoescape: true });
    const body = env.renderString(
      '{% from "ui/listTable.njk" import listTableFrame %}{% from "ui/table.njk" import table %}{% call listTableFrame() %}{{ table({ caption: "Alerts", head: [{ text: "Alert" }, { text: "Raised" }], rows: [[{ text: "A1" }, { text: "Today" }]] }) }}{% endcall %}',
      {},
    );
    const { handles } = await table(body);
    expect(handles.map((h) => h.getAttribute("aria-label"))).toEqual(["Resize column Alert", "Resize column Raised"]);
  });

  it("LC2c: a table that is an ARIA grid (the Matrix, `data-matrix`) keeps its own keys and one Tab stop: no handle, no Reset", async () => {
    const grid = '<div class="app-list-table" role="group" tabindex="0" data-column-widths data-min="80" aria-label="Items"><table data-matrix="entities" id="matrix-entities"><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr><th scope="row">Hale</th></tr></tbody></table></div>';
    const { handles, reset } = await table(grid);
    expect(handles).toEqual([]);
    expect(reset).toBeUndefined();
  });

  it("LC3: by keyboard: ArrowRight widens and ArrowLeft narrows the column by 20, never below its minimum; Home and End go to the limits", async () => {
    const { doc, handles, heads } = await table();
    const what = handles[0] as HTMLElement;
    what.focus();
    expect(key(doc, "ArrowRight").defaultPrevented).toBe(true);
    expect(what.getAttribute("aria-valuenow")).toBe("170");
    expect((heads[0] as HTMLElement).style.width).toBe("170px");
    expect((heads[1] as HTMLElement).style.width).toBe("150px");
    key(doc, "ArrowLeft");
    key(doc, "ArrowLeft");
    expect(what.getAttribute("aria-valuenow")).toBe("130");
    for (let i = 0; i < 40; i += 1) key(doc, "ArrowLeft");
    expect(what.getAttribute("aria-valuenow")).toBe(String(COLUMNS?.min));
    expect((heads[0] as HTMLElement).style.width).toBe(`${COLUMNS?.min}px`);
    key(doc, "End");
    expect(what.getAttribute("aria-valuenow")).toBe(what.getAttribute("aria-valuemax"));
    key(doc, "Home");
    expect(what.getAttribute("aria-valuenow")).toBe(String(COLUMNS?.min));
    expect(key(doc, "Tab").defaultPrevented).toBe(false);
  });

  it("LC4: a pointer's drag on the handle resizes its column, never below its minimum", async () => {
    const { win, handles, heads } = await table();
    const h = handles[1] as HTMLElement;
    const at = (type: string, clientX: number): void => void h.dispatchEvent(new win.MouseEvent(type, { clientX, bubbles: true, cancelable: true }));
    at("pointerdown", 500);
    at("pointermove", 560);
    expect((heads[1] as HTMLElement).style.width).toBe("210px");
    at("pointermove", 100);
    expect((heads[1] as HTMLElement).style.width).toBe(`${COLUMNS?.min}px`);
    at("pointerup", 100);
    at("pointermove", 900);
    expect(h.getAttribute("aria-valuenow")).toBe(String(COLUMNS?.min));
  });

  it("LC5: the widths are kept under the table's named key and drawn again; the key holds only the name, the value only the numbers", async () => {
    const first = await table();
    (first.handles[0] as HTMLElement).focus();
    key(first.doc, "ArrowRight");
    expect(JSON.parse(first.win.localStorage.getItem(KEY) ?? "null")).toEqual({ widths: [170, 150, 150, 150] });
    const second = await table(drawn("listTable", SAMPLE), (win) => {
      laidOut(150)(win);
      win.localStorage.setItem(KEY, JSON.stringify({ widths: [300, 10, 150, 99999] }));
    });
    expect(second.handles.map((h) => h.getAttribute("aria-valuenow"))).toEqual(["300", String(COLUMNS?.min), "150", second.handles[3]?.getAttribute("aria-valuemax")]);
    expect((second.heads[0] as HTMLElement).style.width).toBe("300px");
    // A kept value of another shape (a column added since) is not drawn.
    const odd = await table(drawn("listTable", SAMPLE), (win) => {
      laidOut(150)(win);
      win.localStorage.setItem(KEY, JSON.stringify({ widths: [300, 200] }));
    });
    expect((odd.heads[0] as HTMLElement).style.width).toBe("");
    // With no `keep`, the table is named by the page's name and its columns' words (hashed), never by its rows' data or the address.
    const named = await table(pageData("alert-queue") + drawn("listTable", { ...SAMPLE, columns: undefined }), (win) => {
      laidOut(150)(win);
      win.localStorage.clear();
    });
    (named.handles[0] as HTMLElement).focus();
    key(named.doc, "ArrowRight");
    const keys = Object.keys(named.win.localStorage);
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^ospreyflow\.columns\.alert-queue\.[a-z0-9]+$/);
    expect(keys[0]).not.toMatch(/Vance|Handset|c1|Demo/);
    expect(named.win.localStorage.getItem(keys[0] as string)).toBe('{"widths":[170,150,150,150]}');
  });

  it("LC6: Reset column widths appears once a width is changed, gives the table its own widths back, forgets the key, and keeps the focus", async () => {
    const { doc, win, frame, handles, heads, reset } = await table(drawn("listTable", SAMPLE), (win) => {
      laidOut(150)(win);
      win.localStorage.clear();
    });
    expect(reset).toBeDefined();
    expect(frame.contains(reset as HTMLButtonElement)).toBe(true);
    expect((reset as HTMLButtonElement).hidden).toBe(true);
    (handles[2] as HTMLElement).focus();
    key(doc, "ArrowRight");
    expect((reset as HTMLButtonElement).hidden).toBe(false);
    (reset as HTMLButtonElement).focus();
    click(doc, reset as HTMLButtonElement);
    expect(heads.map((th) => th.style.width)).toEqual(["", "", "", ""]);
    expect((doc.querySelector("table") as HTMLElement).style.width).toBe("");
    expect(win.localStorage.getItem(KEY)).toBeNull();
    expect((reset as HTMLButtonElement).hidden).toBe(true);
    expect(doc.activeElement).toBe(handles[0]);
    expect(handles[2]?.getAttribute("aria-valuenow")).toBe("150");
  });

  it("LC7: the table with its handles and Reset is accessible", async () => {
    const { doc } = await table();
    (doc.querySelector("[role=separator]") as HTMLElement).focus();
    key(doc, "ArrowRight");
    expect((await accessibilityProblems(serialised(doc))).map((p) => `${p.rule}: ${p.targets.join(", ")}`)).toEqual([]);
  });
});

describe("the table pattern's column widths: the look and the frame", () => {
  it("LC8: nothing of the table moves (no transition or animation); a handle shows the focus ring; a resized table keeps its own scroll region", () => {
    const rules = [...CSS.matchAll(/([^{}]*(?:app-list-table__sash|app-list-table__reset|data-columns-)[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(2);
    for (const r of rules) expect(/\b(transition|animation)[a-z-]*\s*:/.test(r[2] ?? ""), r[0]).toBe(false);
    expect(CSS).toMatch(/\.app-list-table__sash:focus[^{]*\{[^}]*outline:\s*3px solid/);
    expect(CSS).toMatch(/\.app-list-table__sash[^{]*\{[^}]*cursor:\s*col-resize/);
    expect(CSS).toMatch(/\.app-list-table\s*\{[^}]*overflow-x:\s*auto/);
  });

  it("LC9: the pack's frame loads the module on every page that has its assets", () => {
    const frame = readFileSync(join(packFolder("govuk"), "frame.njk"), "utf8");
    expect(frame).toMatch(/assetIfBuilt\('modules\/list-table-columns\.ts'\)/);
  });
});
