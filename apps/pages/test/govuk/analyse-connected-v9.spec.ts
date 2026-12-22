// Seat 2's 065 item 2 (p19 Find connections, p21 Find paths; ADR-161): the Analyse panel's "How are these connected?" as v9's `graph.html`
// draws it (its `#anl` panel), at 1440, with the GOV.UK pack's stylesheet:
//   * the tabs as v9's: plain links on one grey rule, the current one bold and black on a 4px underline, no tab boxes (v9's underline is
//     link blue; the frame's C2 refuses a link-blue rule past 200px, and the current tab is wider, so it is black, as the frame's current place);
//   * v9's notes: "Or Shift-click 2 to 25 items on the graph." and, under a found route, "A found path is shown, not stored…", each on the
//     pale yellow band with a 6px yellow bar on its left;
//   * under a found route, v9's actions in one row: Save result, Cite in a dossier, Clear (and Add them to the case, already built, when
//     the route holds items off the graph). Save result and Cite in a dossier are offered only to a person holding the rights the Conduit's
//     `POST …/results` takes (record_assessment and investigate: D-225, hidden, not disabled); Clear goes back to the empty question.
//   * Save result keeps the question as a saved result of the case (`POST …/results`, kind `connections`, the two ends alone: the Conduit
//     works the answer out again as the person and refuses a body carrying what was found), said once on the way back;
//   * Cite in a dossier asks which dossier and for or against, then saves the result and cites it there (`POST …/dossiers/{d}/results`),
//     landing on the dossier, which says "The saved result is cited." (the trends' and report canvas's own two calls).
//
// Which test fails if it is broken (rule 12): the tabs drawn as boxes, or the current not underlined -> AC1; a note not v9's yellow -> AC2;
// an action missing, Save or Cite shown to a person without the rights, or Clear keeping the search -> AC3; Save result sending what was
// found, the wrong kind, or not saying it was saved -> AC4; Cite in a dossier not asking which dossier and side, or not citing -> AC5.
import type { IncomingMessage, ServerResponse } from "node:http";

import { expect, test } from "@playwright/test";

import { ANALYSE_SNAPSHOT, ANALYSE_WORLD } from "./analyseWorld.js";
import { buildPackedAssets, viaProxy } from "./helpServer.js";
import type { Assets } from "./helpServer.js";
import { CASE, LIVE_PATH, openLive, withLive } from "./liveGraphServer.js";

const FOUND = `${LIVE_PATH}&analyse=connected&source=n-ryan&target=n-phone&steps=6`;
const SAVERS = ["investigate", "record_assessment"];
const YELLOW = { background: "rgb(255, 247, 191)", bar: "6px solid rgb(255, 221, 0)" };

let assets: Assets;
test.beforeAll(async () => {
  assets = await buildPackedAssets();
});
test.beforeEach(async ({ context }) => {
  await viaProxy(context);
});

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

/** The saved results and dossiers routes as the Conduit answers them, with its refusals: `POST …/results` takes record_assessment and
 * investigate (403 `right_required`), forbids any field beyond its own (422, `extra="forbid"`) and refuses two ends that are one (422);
 * `POST …/dossiers/{d}/results` takes a result this case holds and a side of for or against (422 otherwise; 404 for a dossier it does
 * not hold). */
function resultsRoutes(rights: string[], sent: Sent[]) {
  const results: string[] = [];
  const dossiers = [
    { id: "d-1", hypothesis: "Vance runs the phones from the wing" },
    { id: "d-2", hypothesis: "The handset came in over the wall" },
  ];
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    const base = `/v1/investigations/${CASE}`;
    const json = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "GET" && path === `${base}/dossiers`) {
      json(200, { dossiers: dossiers.map((d) => ({ ...d, status: "working", version: 1, marking: "OFFICIAL" })) });
      return true;
    }
    const isSave = req.method === "POST" && path === `${base}/results`;
    const cite = req.method === "POST" ? new RegExp(`^${base}/dossiers/([^/]+)/results$`).exec(path) : null;
    if (!isSave && cite === null) return false;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
      } catch {
        return json(422, { detail: "not JSON" });
      }
      sent.push({ method: "POST", path, body });
      if (isSave) {
        for (const r of SAVERS) if (!rights.includes(r)) return json(403, { detail: { error: "right_required", right: r } });
        const keys = Object.keys(body).sort().join(",");
        const c = body["connections"] as Record<string, unknown> | undefined;
        if (keys !== "connections,kind" || body["kind"] !== "connections" || typeof c !== "object" || c === null) return json(422, { detail: "extra or missing fields" });
        if (Object.keys(c).some((k) => !["source", "target", "degree", "edge_types"].includes(k)) || c["source"] === c["target"]) return json(422, { detail: "bad connections" });
        const id = `r-${results.length + 1}`;
        results.push(id);
        return json(201, { id, kind: "connections", title: "How are these connected?", summary: "2 steps", marking: "OFFICIAL", inputs: c, found: {}, saved_by: "acct", saved_at: "2026-12-20T00:00:00Z" });
      }
      const dossier = cite?.[1];
      if (!dossiers.some((d) => d.id === dossier)) return json(404, { detail: "no such dossier" });
      if (!results.includes(String(body["result_id"])) || (body["side"] !== "for" && body["side"] !== "against")) return json(422, { detail: "bad citation" });
      return json(201, { id: "c-1" });
    });
    return true;
  };
}

test("AC1: the tabs are v9's: links on one grey rule, the current one bold and black on a 4px underline, no boxes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, `${LIVE_PATH}&analyse=connected`);
      const m = await page.evaluate(() => {
        const list = document.querySelector("#analyse .analyse-panel__tabs")!;
        return {
          rule: getComputedStyle(list).borderBottom,
          tabs: Array.from(list.querySelectorAll(":scope > li")).map((li) => {
            const s = getComputedStyle(li);
            const inner = li.querySelector("a, strong, button")!;
            const t = getComputedStyle(inner);
            const current = li.querySelector("[aria-selected='true'], [aria-current]") !== null;
            return { current, background: s.backgroundColor, border: s.borderTopWidth, underline: getComputedStyle(li).borderBottom, weight: t.fontWeight, colour: t.color };
          }),
        };
      });
      expect(m.rule).toBe("1px solid rgb(177, 180, 182)");
      for (const t of m.tabs) {
        expect(t.background, JSON.stringify(t)).toBe("rgba(0, 0, 0, 0)");
        expect(t.border, JSON.stringify(t)).toBe("0px");
        if (t.current) expect({ underline: t.underline, weight: t.weight, colour: t.colour }).toEqual({ underline: "4px solid rgb(11, 12, 12)", weight: "700", colour: "rgb(11, 12, 12)" });
        else expect(t.underline, JSON.stringify(t)).toBe("4px solid rgba(0, 0, 0, 0)");
      }
      expect(m.tabs.filter((t) => t.current)).toHaveLength(1);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT] },
  );
});

test("AC2: the Shift-click hint and the found route's note are v9's yellow notes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, FOUND);
      const notes = await page.evaluate(() =>
        Array.from(document.querySelectorAll("#analyse-body-connected .analyse-panel__note")).map((n) => {
          const s = getComputedStyle(n);
          return { text: (n.textContent ?? "").trim(), background: s.backgroundColor, bar: s.borderLeft };
        }),
      );
      expect(notes.map((n) => n.text)).toEqual(["Or Shift-click 2 to 25 items on the graph.", "A found path is shown, not stored. Save it or cite it to keep it."]);
      for (const n of notes) expect({ background: n.background, bar: n.bar }).toEqual(YELLOW);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS },
  );
});

test("AC3: under a found route, Save result, Cite in a dossier and Clear in one row for a person with the rights; Save and Cite hidden for one without", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const actions = async (): Promise<{ texts: string[]; tops: number[]; clear: string | null }> =>
    page.evaluate(() => {
      const row = document.querySelector("#analyse-body-connected .analyse-panel__acts");
      const els = row === null ? [] : Array.from(row.querySelectorAll("a, button"));
      return { texts: els.map((e) => (e.textContent ?? "").trim()), tops: els.map((e) => Math.round(e.getBoundingClientRect().top)), clear: row?.querySelector("a[data-analyse-clear]")?.getAttribute("href") ?? null };
    });
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, FOUND);
      const a = await actions();
      expect(a.texts).toEqual(["Save result", "Cite in a dossier", "Clear"]);
      // One row: their tops within 4px (a post drawn as a link and a link sit a pixel or two apart on the same line).
      expect(Math.max(...a.tops) - Math.min(...a.tops), JSON.stringify(a)).toBeLessThanOrEqual(4);
      expect(a.clear).toBe(`/cases/graph?case=${CASE}&analyse=connected#analyse`);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS },
  );
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, FOUND);
      expect((await actions()).texts).toEqual(["Clear"]);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: ["investigate"] },
  );
});

test("AC4: Save result keeps the question, the two ends alone, as a saved result of kind connections, and says so once", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent: Sent[] = [];
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, FOUND);
      // By keyboard (the function check): the graph's page settles late, and a mouse click measured before it settles can land beside the button.
      await page.locator("#analyse-body-connected .analyse-panel__acts").getByRole("button", { name: "Save result" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#analyse [data-analyse-saved]")).toHaveText("Saved. It is in this case's saved results, on Dossiers, to cite in a dossier.");
      expect(sent).toEqual([{ method: "POST", path: `/v1/investigations/${CASE}/results`, body: { kind: "connections", connections: { source: "n-ryan", target: "n-phone" } } }]);
      await page.reload();
      await expect(page.locator("#analyse [data-analyse-saved]")).toHaveCount(0);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS, answer: resultsRoutes(SAVERS, sent) },
  );
});

test("AC5: Cite in a dossier asks which dossier and for or against, then saves the result and cites it there", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent: Sent[] = [];
  await withLive(
    assets,
    async (server) => {
      await openLive(page, server.base, FOUND);
      await page.locator("#analyse-body-connected .analyse-panel__acts").getByRole("link", { name: "Cite in a dossier" }).focus();
      await page.keyboard.press("Enter");
      const step = page.locator("#analyse form[data-analyse-cite]");
      await expect(step.getByRole("radio")).toHaveCount(4);
      await step.getByRole("radio", { name: "The handset came in over the wall" }).check();
      await step.getByRole("radio", { name: "Against" }).check();
      await step.getByRole("button", { name: "Cite the result" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/cases/dossiers\\?case=${CASE}&dossier=d-2$`));
      expect(sent.map((s) => [s.path, s.body])).toEqual([
        [`/v1/investigations/${CASE}/results`, { kind: "connections", connections: { source: "n-ryan", target: "n-phone" } }],
        [`/v1/investigations/${CASE}/dossiers/d-2/results`, { result_id: "r-1", side: "against", comment: "" }],
      ]);
    },
    { analyse: ANALYSE_WORLD, snapshots: [ANALYSE_SNAPSHOT], rights: SAVERS, answer: resultsRoutes(SAVERS, sent) },
  );
});
