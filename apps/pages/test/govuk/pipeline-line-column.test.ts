/**
 * A line drawn from a column's dot sets that column (dfl 017; the owner's option (b), 15 December 2026, 10:55): the line form's one
 * new optional field `from_column` (and, into an item, `to_item`, the item's ref), filled by the canvas's column dot (izi 072). One
 * POST, as the person, through the working copy and the same gates; no new route and no new request.
 *  - a line into a step that reads one column not setting that column with the line                                  -> LC1, LC2
 *  - a step with no single column taking the column anyway, or not saying where its columns are set                  -> LC3
 *  - a line into an item not binding its Match on field to the column, as the Map step's bind does                    -> LC4
 *  - a column the box does not have, or an item not named, changing anything                                          -> LC5, LC6
 *  - a person without the right to edit pipelines able to post it, or anything written for them (rule 4)             -> LC7
 */
import { afterEach, describe, expect, it } from "vitest";

import { TEMPLATE, mapper } from "../support/mapStepFixture.js";
import { PIPELINE_ID, deliveryRow, editor, editorConduit, seedPreview } from "../support/pipelineEditorConduit.js";
import type { Person } from "../support/fakeConduit.js";
import { ALL_RIGHTS, DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(me: Person): Promise<World> {
  const w = await world(me, [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const EDIT = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}&view=edit&mode=expert`;
const PUT_PATH = `/v1/datasets/${DATASET}/ingest/recipes/${PIPELINE_ID}/pipeline`;
const decode = (s: string): string => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const hidden = (html: string, name: string): string => decode(new RegExp(`<input type="hidden" name="${name}" value="([^"]*)">`).exec(html)?.[1] ?? "");
const carried = (html: string): Record<string, string> => ({
  dataset: DATASET,
  pipeline: PIPELINE_ID,
  mode: "expert",
  working: hidden(html, "working"),
  base: hidden(html, "base"),
  changes: hidden(html, "changes"),
  template: hidden(html, "template"),
  baseTemplate: hidden(html, "baseTemplate"),
  unmapped: hidden(html, "unmapped"),
});
type Node = { id: string; kind: string; config?: Record<string, unknown> };
const nodeIn = (html: string, id: string): Node | undefined => (JSON.parse(hidden(html, "working") || "{}") as { nodes?: Node[] }).nodes?.find((n) => n.id === id);
const saidOf = (html: string): string => textOf(/<div class="govuk-inset-text" role="status"[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "");
const alertOf = (html: string): string => textOf(/<div class="govuk-error-summary" role="alert">([\s\S]*?)<\/div><\/div>/.exec(html)?.[1] ?? "");
const templateOf = (html: string): { entities: { ref: string; properties: Record<string, { field?: string }> }[] } => JSON.parse(hidden(html, "template") || "null");
const puts = (w: World) => w.conduit.calls.filter((c) => c.method === "PUT" && c.path === PUT_PATH);

async function line(w: World, fields: Record<string, string>): Promise<{ status: number; text: string; before: string }> {
  const before = (await w.get(EDIT)).text;
  const res = await w.post("/studio/pipelines", { ...carried(before), action: "line", ...fields });
  return { status: res.status, text: res.text, before };
}
/** "Supplier orders" with its own source's sample read: Orders has order_ref, supplier_code, quantity and status. */
const orders = (): Person => seedPreview(editor(), { rows: [deliveryRow(0)] });

describe("a line from a column's dot sets that column (dfl 017)", () => {
  it("LC1: into a Lookup, the line and its Match on column in one change, said in both", async () => {
    const w = await make(orders());
    const { status, text } = await line(w, { from: "orders", to: "lookup_depot", side: "", from_column: "supplier_code" });
    expect(status).toBe(200);
    expect(nodeIn(text, "lookup_depot")?.config?.["input"]).toBe("orders");
    expect(nodeIn(text, "lookup_depot")?.config?.["on"]).toBe("supplier_code");
    expect(hidden(text, "changes")).toBe("1");
    expect(saidOf(text)).toBe("Depot names now reads Orders, column supplier_code.");
  });

  it("LC2: into a Derive, the line and the column it reads", async () => {
    const w = await make(orders());
    const { text } = await line(w, { from: "orders", to: "derive_total", side: "", from_column: "quantity" });
    expect(nodeIn(text, "derive_total")?.config?.["input"]).toBe("orders");
    expect(nodeIn(text, "derive_total")?.config?.["columns"]).toEqual(["quantity"]);
    expect(saidOf(text)).toBe("Order total now reads Orders, column quantity.");
  });

  it("LC3: into a Join, the line alone; its columns are set in its settings, and the page says so", async () => {
    const w = await make(orders());
    const { text, before } = await line(w, { from: "orders", to: "join_suppliers", side: "left", from_column: "supplier_code" });
    const was = nodeIn(before, "join_suppliers")?.config ?? {};
    const now = nodeIn(text, "join_suppliers")?.config ?? {};
    expect(now["left"]).toBe("orders");
    expect({ ...now, left: was["left"] }).toEqual(was);
    expect(saidOf(text)).toBe("Joined Orders to Orders with suppliers. Set its columns in the step's settings.");
  });

  it("LC4: into an item, its Match on field bound to the column, as the Map step's bind does", async () => {
    const w = await make(mapper());
    const { status, text } = await line(w, { from: "deliveries", to: "targets", side: "", from_column: "delivery_ref", to_item: "org" });
    expect(status).toBe(200);
    const org = templateOf(text).entities.find((e) => e.ref === "org");
    expect(org?.properties["company_number"]?.field).toBe("delivery_ref");
    expect(saidOf(text)).toBe("org now matches on company_number, from the column delivery_ref.");
    expect(TEMPLATE.entities[1]?.match_on).toBe("company_number");
  });

  it("LC5: a column the box does not have is refused in one sentence, and nothing changes", async () => {
    const w = await make(orders());
    const { text, before } = await line(w, { from: "orders", to: "lookup_depot", side: "", from_column: "no_such_column" });
    expect(alertOf(text)).toContain("Orders has no column no_such_column, so nothing has changed.");
    expect(hidden(text, "working")).toBe(hidden(before, "working"));
    expect(hidden(text, "changes")).toBe("0");
  });

  it("LC6: a column into the targets with no item named is refused, and nothing changes", async () => {
    const w = await make(mapper());
    const { text, before } = await line(w, { from: "deliveries", to: "targets", side: "", from_column: "delivery_ref" });
    expect(alertOf(text)).toContain("Drop the column on an item to say which item it matches.");
    expect(hidden(text, "template")).toBe(hidden(before, "template"));
  });

  it("LC7: a person without the right to edit pipelines is refused the line with a column, and nothing is written (rule 4)", async () => {
    const w = await make(seedPreview(editor({ rights: ALL_RIGHTS.filter((r) => r !== "edit_pipelines") }), { rows: [deliveryRow(0)] }));
    const res = await w.post("/studio/pipelines", { dataset: DATASET, pipeline: PIPELINE_ID, mode: "expert", action: "line", from: "orders", to: "lookup_depot", side: "", from_column: "supplier_code", working: "{}", base: "{}", changes: "0" });
    expect(res.status).toBe(404);
    expect(puts(w)).toEqual([]);
    expect(w.conduit.calls.filter((c) => c.method !== "GET")).toEqual([]);
  });
});
