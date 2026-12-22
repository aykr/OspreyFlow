/**
 * The Pipeline editor's boxes can be collapsed and expanded (the owner, D-254, p50; adviser 043 and 045): the source, target and expression
 * boxes each fold to their title row, open by default. The state is the page's own view state, carried in a hidden field of every form
 * (the working copy is untouched, and a toggle is no change to the pipeline). Without a script it is a plain button of the editor's list
 * (`toggle:<box>`, a POST that carries the working copy), with `aria-expanded`; each entry of that list is a native `details`, open unless
 * its box is collapsed. The drawing draws a collapsed box as its title row alone, its lines meeting the title.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - a box drawn collapsed by default, or a toggle that changes the working copy or counts as a change     -> PEB1, PEB3
 *  - the toggle not a button with aria-expanded that says what it will do, or not a tab stop               -> PEB2
 *  - a collapsed box still drawing its rows, or its lines not meeting its title row                        -> PEB2, PEB4
 *  - the state lost by the next action, or a forged key changing anything                                  -> PEB3
 *  - a list entry that is not a details, or not folded with its box                                        -> PEB5
 */
import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, deliveryRow, editor, editorConduit, seedPreview } from "../support/pipelineEditorConduit.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(): Promise<World> {
  const w = await world(seedPreview(editor({ rights: [...ALL_RIGHTS, "verify_pipelines", "write_sql_transforms"] }), { rows: [deliveryRow(0), deliveryRow(1)] }), [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const decode = (s: string): string => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const hidden = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({
  dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", working: hidden(html, "working"), base: hidden(html, "base"), template: hidden(html, "template"),
  baseTemplate: hidden(html, "baseTemplate"), changes: hidden(html, "changes"), unmapped: hidden(html, "unmapped"), collapsed: hidden(html, "collapsed"),
});
async function act(w: World, html: string, fields: Record<string, string>): Promise<string> {
  return (await w.post("/studio/pipelines", { ...carried(html), ...fields })).text;
}
/** The drawn box with this key: its `a` element's markup, and its rect's height. */
function boxOf(html: string, key: string): { markup: string; height: number; text: string; collapsed: string | undefined } {
  const markup = new RegExp(`<a class="[^"]*pipeline-canvas__box[^"]*"[^>]*data-key="${key}"[\\s\\S]*?</a>`).exec(html)?.[0] ?? "";
  return {
    markup,
    height: Number(/<rect [^>]*height="([\d.]+)"/.exec(markup)?.[1] ?? "0"),
    text: textOf(markup),
    collapsed: /data-collapsed="(true|false)"/.exec(markup)?.[1],
  };
}
const entryOf = (html: string, slug: string): string => new RegExp(`<li id="edit-${slug}"[\\s\\S]*?</li>`).exec(html)?.[0] ?? "";
// The editor list's own Collapse or Expand (D-254). Since v9.2 (hand-off 097) the drawing's title rows have fold buttons of their own, so the
// list's is found by its class, a GOV.UK button's.
const toggleOf = (html: string, key: string): string => new RegExp(`<button type="submit" class="govuk-button[^"]*"[^>]*name="action" value="toggle:${key}"[^>]*>[\\s\\S]*?</button>`).exec(html)?.[0] ?? "";
const STEP = "step:orders"; // the pipeline's own source, with its columns
const SLUG = "step-orders";

describe("The pipeline editor's boxes fold to their title row (D-254, p50)", () => {
  it("PEB1: every box is drawn open by default, with its toggle", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    const box = boxOf(html, STEP);
    expect(box.markup).not.toBe("");
    expect(box.collapsed).toBe("false");
    expect(box.height).toBeGreaterThan(60);
    expect(hidden(html, "collapsed")).toBe("");
    expect(toggleOf(html, STEP)).toContain('aria-expanded="true"');
  });

  it("PEB2: the toggle is a button with aria-expanded that says what it does; pressed, the box is its title row alone and the lines still meet it", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    const before = boxOf(html, STEP);
    const button = toggleOf(html, STEP);
    expect(textOf(button)).toMatch(/Collapse/);
    expect(button).not.toContain("tabindex=\"-1\"");
    expect(button).toContain('type="submit"');
    const after = await act(w, html, { action: `toggle:${STEP}` });
    const box = boxOf(after, STEP);
    expect(box.collapsed).toBe("true");
    expect(box.height).toBeLessThan(before.height);
    expect(box.height).toBeLessThanOrEqual(50);
    // Its columns and notes are not drawn; its title is.
    expect(box.text).toContain("Orders");
    // v9.2 (hand-off 097): its title and one line under it ("N columns · M joined"), which says more than a column's name, so the columns are
    // checked gone by name rather than by the length of the box's words.
    expect(before.text).toContain("supplier_code");
    expect(box.text).not.toContain("supplier_code");
    expect(box.text).toMatch(/\d+ columns · \d+ joined/);
    expect(toggleOf(after, STEP)).toContain('aria-expanded="false"');
    expect(textOf(toggleOf(after, STEP))).toMatch(/Expand/);
    // A line out of the box starts at its title row's middle: the same y as before.
    const startY = (h: string): string | undefined => /data-from="step:orders"[^>]*d="M \d+ ([\d.]+)/.exec(h)?.[1];
    const top = (b: string): number => Number(/<rect x="[\d.]+" y="([\d.]+)"/.exec(b)?.[1] ?? "0");
    expect(Number(startY(after))).toBeGreaterThan(top(box.markup));
    expect(Number(startY(after))).toBeLessThan(top(box.markup) + box.height);
  });

  it("PEB2b (062): a folded entry's own Expand is not inside its closed details, so it can be reached and pressed", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    const after = await act(w, html, { action: `toggle:${STEP}` });
    const at = after.indexOf(`value="toggle:${STEP}"`, after.indexOf('<ol class="govuk-list pipeline-editor__steps">')); // the list's, not the drawing's (097)
    const entry = after.slice(after.lastIndexOf("<li ", at), after.indexOf("</li>", at));
    expect(entry, "the entry of the folded box").toContain('<details class="pipeline-box">');
    const details = /<details class="pipeline-box"[^>]*>[\s\S]*?<\/details>/.exec(entry)?.[0] ?? "";
    expect(details, "the closed details holds no toggle").not.toContain(`value="toggle:${STEP}"`);
    expect(entry).toContain(`value="toggle:${STEP}"`);
  });

  it("PEB3: a toggle is no change to the pipeline; the state is carried to the next action, and pressed again opens the box", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    const folded = await act(w, html, { action: `toggle:${STEP}` });
    expect(hidden(folded, "working")).toBe(hidden(html, "working"));
    expect(hidden(folded, "changes")).toBe(hidden(html, "changes"));
    expect(hidden(folded, "collapsed")).toBe(STEP);
    // The next action (opening another box's drawer) keeps it folded.
    const next = await act(w, folded, { action: "open:join_suppliers" });
    expect(boxOf(next, STEP).collapsed).toBe("true");
    expect(hidden(next, "collapsed")).toBe(STEP);
    const again = await act(w, next, { action: `toggle:${STEP}` });
    expect(boxOf(again, STEP).collapsed).toBe("false");
    expect(hidden(again, "collapsed")).toBe("");
    // A key that is no box changes nothing and is not kept.
    const forged = await act(w, html, { action: "toggle:step:nowhere" });
    expect(hidden(forged, "collapsed")).toBe("");
    expect(hidden(forged, "working")).toBe(hidden(html, "working"));
  });

  it("PEB4: the other box kinds fold too: a step (an expression) and an item (a target)", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    for (const key of ["step:join_suppliers", "item:1"]) {
      const open = boxOf(html, key);
      expect(open.markup, key).not.toBe("");
      const folded = await act(w, html, { action: `toggle:${key}` });
      expect(boxOf(folded, key).collapsed, key).toBe("true");
      expect(boxOf(folded, key).height, key).toBeLessThan(open.height);
    }
  });

  it("PEB5: each entry of the list is a native details, open unless its box is collapsed", async () => {
    const w = await make();
    const html = (await w.get(EDIT)).text;
    expect(entryOf(html, SLUG)).toMatch(/<details class="pipeline-box"[^>]* open[ >]/);
    const folded = await act(w, html, { action: `toggle:${STEP}` });
    expect(entryOf(folded, SLUG)).toMatch(/<details class="pipeline-box"/);
    expect(entryOf(folded, SLUG)).not.toMatch(/<details class="pipeline-box"[^>]* open[ >]/);
    // The way to open the box's drawer is still in the entry.
    expect(entryOf(folded, SLUG)).toContain('value="open:orders"');
  });
});
