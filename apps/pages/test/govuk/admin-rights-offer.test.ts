/**
 * Admin draws each action only to people whose rights allow it (adviser hand-off 057, RR-1 F4; the owner's rulings D-225 and D-228:
 * hidden, not disabled). Where an Admin write's route declares a right other than its section's (seat 3's rights map, section 3d), the
 * page reads the person's rights as the frame does (`GET /v1/me/rights`) and draws the write only to a holder; rights that cannot be read
 * offer none. The route stays the control: it refuses whoever it refuses. Synthetic throughout (rule 9).
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - an Audit record (rules: `read_rule_audit`; models: `manage_models`) offered to a person whose rights do not open its route   -> RO1, RO2
 *  - an Audit record withheld from a person whose rights open it                                                                  -> RO1
 *  - Admin › Datasets' "Move to another unit" drawn without Manage the organisation and Manage people (its routes' rights)          -> RO3
 *  - the move withheld from a holder                                                                                              -> RO3
 *  - Admin › Menu's order moves (`PUT /v1/admin/menu/order`, Administer system) drawn to a Manage people holder without it           -> RO4
 *  - an action drawn, or drawn disabled, when the rights cannot be read                                                           -> RO5
 */
import type { Express } from "express";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../server/app.js";
import { PAGES } from "../../server/pageList.js";
import { MemorySessionStore } from "../../areas/shell/server/sessionStore.js";
import { testClock } from "../support/clock.js";
import { cookieFrom, request } from "../support/http.js";
import { generateSecret } from "../support/secret.js";
import { bearer, providerFor } from "../support/studioWorld.js";
import { closeAll, openPage } from "../kit/page.js";
import type { Recording } from "../kit/page.js";
import { MANAGE_MODELS, READ_AUDIT, READ_RULE_AUDIT, auditConduit } from "./adminAuditConduit.js";
import type { AuditConduit } from "./adminAuditConduit.js";
import { ADMINISTER_SYSTEM, MANAGE_ORGANISATION, MANAGE_PEOPLE, datasetsConduit } from "./adminDatasetsConduit.js";
import type { DatasetWorld, DatasetsConduit } from "./adminDatasetsConduit.js";

const stops: (AuditConduit | DatasetsConduit)[] = [];
afterEach(async () => {
  while (stops.length > 0) await stops.pop()?.stop();
  await closeAll();
});

const strip = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, "");
const mainOf = (html: string): string => /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(strip(html))?.[1] ?? "";
const docOf = (html: string): Document => new JSDOM(html).window.document;
const words = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

async function appFor(url: string, token: string): Promise<{ app: Express; cookie: string }> {
  const app = createApp({
    store: new MemorySessionStore({ clock: testClock() }),
    identityProvider: providerFor(token),
    sessionSecret: generateSecret(48),
    pages: PAGES,
    tree: "govuk",
    forward: { conduitUrl: url, bodyMaxBytes: 4096, uploadMaxBytes: 1024, upstreamTimeoutSeconds: 2 },
  });
  const cookie = cookieFrom(await request(app).get("/session/sign-in"));
  return { app, cookie };
}

// ------------------------------------------------------------------------------------------------ Admin › Audit's three records

/** The record radios Admin › Audit draws: their values, and any drawn disabled. */
async function auditRecords(rights: string[]): Promise<{ values: string[]; disabled: number; status: number }> {
  const token = bearer();
  const conduit = await auditConduit({ readers: [{ token, rights, admin: true }] });
  stops.push(conduit);
  const { app, cookie } = await appFor(conduit.url, token);
  const res = await request(app).get("/admin?section=audit").set("Cookie", cookie);
  const doc = docOf(mainOf(res.text));
  const radios = Array.from(doc.querySelectorAll<HTMLInputElement>('input[name="record"]'));
  return { values: radios.map((r) => r.value), disabled: radios.filter((r) => r.disabled).length, status: res.status };
}

describe("Admin draws an action only to people whose rights allow it (RR-1 F4)", () => {
  it("RO1: Admin › Audit offers the rules record to a holder of read_rule_audit and the models record to a holder of manage_models", async () => {
    const every = await auditRecords([READ_AUDIT, READ_RULE_AUDIT, MANAGE_MODELS]);
    expect(every.status).toBe(200);
    expect(every.values).toEqual(["case_and_admin", "rules", "models"]);
    expect(every.disabled).toBe(0);
    const models = await auditRecords([READ_AUDIT, MANAGE_MODELS]);
    expect(models.values).toEqual(["case_and_admin", "models"]);
    const rules = await auditRecords([READ_AUDIT, READ_RULE_AUDIT]);
    expect(rules.values).toEqual(["case_and_admin", "rules"]);
  });

  it("RO2: Admin › Audit to a holder of read_audit alone offers neither the rules nor the models record: absent, not disabled", async () => {
    const token = bearer();
    const conduit = await auditConduit({ readers: [{ token, rights: [READ_AUDIT] }] });
    stops.push(conduit);
    const { app, cookie } = await appFor(conduit.url, token);
    const res = await request(app).get("/admin?section=audit").set("Cookie", cookie);
    expect(res.status).toBe(200);
    const main = mainOf(res.text);
    expect(main).not.toContain('value="rules"');
    expect(main).not.toContain('value="models"');
    // One record left is no choice: no record radios at all.
    expect(docOf(main).querySelectorAll('input[name="record"]').length).toBe(0);
  });

  // ---------------------------------------------------------------------------------------------- Admin › Datasets: the move

  it("RO3: Admin › Datasets links to Move to another unit only for a holder of both its routes' rights (Manage the organisation, Manage people)", async () => {
    const WORLD: DatasetWorld[] = [{ id: "ds-suppliers", name: "Suppliers", owning_unit: "North unit", kind: "source", authors: [{ id: "acct-ash", name: "Ash Example" }] }];
    const moveLinkOn = async (rights: string[]): Promise<{ status: number; main: string }> => {
      const token = bearer();
      const conduit = await datasetsConduit({ readers: [{ token, rights, unit: "North unit" }], datasets: WORLD, units: ["North unit", "South unit"] });
      stops.push(conduit);
      const { app, cookie } = await appFor(conduit.url, token);
      const res = await request(app).get("/admin?section=datasets&dataset=ds-suppliers").set("Cookie", cookie);
      return { status: res.status, main: mainOf(res.text) };
    };
    const holder = await moveLinkOn([ADMINISTER_SYSTEM, MANAGE_ORGANISATION, MANAGE_PEOPLE]);
    expect(holder.status).toBe(200);
    expect(holder.main).toContain('<a href="/admin?section=datasets&amp;dataset=ds-suppliers&amp;move=1">Move Suppliers to another unit</a>');
    for (const rights of [[ADMINISTER_SYSTEM, MANAGE_PEOPLE], [ADMINISTER_SYSTEM, MANAGE_ORGANISATION], [ADMINISTER_SYSTEM]]) {
      const without = await moveLinkOn(rights);
      expect(without.status, rights.join()).toBe(200);
      expect(without.main, rights.join()).not.toContain("move=1");
      expect(without.main, rights.join()).not.toContain("Move Suppliers to another unit");
    }
  });

  // ---------------------------------------------------------------------------------------------- Admin › Menu: the order

  const MENU = {
    rows: [{ id: "cases", name: "Cases: graph, map, timeline", levels: ["hidden", "read", "work"], shown: [] }],
    roles: [{ id: "analyst", name: "Analyst", built_in: true, levels: { cases: "work" } }],
    order: ["glass", "ingest", "rules", "admin"],
  };
  const menuWith = (rights: { status: number; body?: unknown }): Recording => ({
    answers: [
      { request: "GET /v1/admin/menu", status: 200, body: MENU },
      { request: "GET /v1/me/rights", ...rights },
      { request: "GET /v1/handling-scheme", status: 404, body: { detail: "Not Found" } },
    ],
  });
  const orderOf = (html: string): { places: string[]; moves: number } => {
    const doc = docOf(html);
    return {
      places: Array.from(doc.querySelectorAll("#menu-order .admin-menu__place")).map((p) => words(p)),
      moves: doc.querySelectorAll('#menu-order form, #menu-order button, main input[name="action"][value="up"], main input[name="action"][value="down"]').length,
    };
  };

  it("RO4: Admin › Menu offers the order's moves to a holder of Administer system, the order route's right, and to no one else", async () => {
    const holder = await openPage("/admin?section=menu", { recording: menuWith({ status: 200, body: { rights: [MANAGE_PEOPLE, ADMINISTER_SYSTEM] } }) });
    expect(holder.status).toBe(200);
    expect(orderOf(holder.html).moves).toBeGreaterThan(0);
    const without = await openPage("/admin?section=menu", { recording: menuWith({ status: 200, body: { rights: [MANAGE_PEOPLE] } }) });
    expect(without.status).toBe(200);
    const order = orderOf(without.html);
    // The order is still read: only its moves are not drawn.
    expect(order.places).toEqual(["Analyse networks", "Load data", "Rules and alerts", "Admin", "Help"]);
    expect(order.moves).toBe(0);
    expect(mainOf(without.html)).not.toContain("Move down");
    expect(mainOf(without.html)).not.toContain("Move up");
  });

  it("RO5: rights that cannot be read offer no action that needs a right (the frame's own rule): none drawn, none drawn disabled", async () => {
    const page = await openPage("/admin?section=menu", { recording: menuWith({ status: 502, body: { detail: "unavailable" } }) });
    expect(page.status).toBe(200);
    expect(orderOf(page.html).moves).toBe(0);
    expect(mainOf(page.html)).not.toContain("disabled");
  });
});
