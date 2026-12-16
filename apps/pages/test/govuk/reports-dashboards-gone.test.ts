/**
 * ADR-156 (hand-off 046): the Dashboards page is gone from 0.7.5. `/reports/dashboards`, with or without a case or a dashboard, answers a short page in the frame saying so (ADR-156 decision 6; izi 058)
 * with a link to the case's Reports, status 404, asks the Conduit nothing about dashboards, and the Reports places no longer list it.
 *
 * Which test fails if the invariant is broken (rule 12):
 *  - the address served again, in any form of its query   -> DG1
 *  - the page's policy opening a frame for any origin      -> DG2
 *  - Reports' places naming Dashboards                      -> DG3
 */
import { afterEach, describe, expect, it } from "vitest";

import { closeAll, openPage } from "../kit/page.js";
import { DASHBOARDS_GONE } from "../../server/views/dashboardsGoneWords.js";

afterEach(closeAll);

describe("Dashboards are not a page of the product (ADR-156)", () => {
  it("DG1 (izi 058, p40): the address is a short page in the frame, status 404, saying dashboards are no longer part of this service, with a link to that case's Reports when a case is named, and no dashboard is asked for", async () => {
    for (const address of ["/reports/dashboards", "/reports/dashboards?case=c-harbour", "/reports/dashboards?case=c-harbour&dashboard=harbour-weekly"]) {
      const page = await openPage(address, { recording: "reports-figures" });
      expect(page.status, address).toBe(404);
      expect(page.text, address).toContain(DASHBOARDS_GONE.title);
      expect(page.text, address).not.toContain("Page not found");
      expect(page.html, address).toContain("<header");
      const link = /<a class="govuk-link" href="([^"]*)">([^<]*)<\/a>/.exec(page.html.slice(page.html.indexOf(DASHBOARDS_GONE.title)));
      if (address.includes("case=")) expect(link?.[1]?.replace(/&amp;/g, "&"), address).toBe("/reports?case=c-harbour");
      else expect(page.html, address).not.toContain(DASHBOARDS_GONE.reportsLink);
      expect(page.calls.filter((c) => /dashboards|superset|embed/i.test(c)), address).toEqual([]);
    }
  });

  it("DG1b: a case that is not a plain name draws no link, so the page cannot be made to point anywhere", async () => {
    const page = await openPage("/reports/dashboards?case=%3Cscript%3E..%2F..", { recording: "reports-figures" });
    expect(page.status).toBe(404);
    expect(page.text).toContain(DASHBOARDS_GONE.title);
    expect(page.html).not.toContain(DASHBOARDS_GONE.reportsLink);
    expect(page.html).not.toContain("<script>");
  });

  it("DG2: the page's policy keeps frame-src 'none'; no origin is ever put in it", async () => {
    const page = await openPage("/reports?case=case-wing", { recording: "reports-figures" });
    const policy = String(page.res.headers["content-security-policy"] ?? "");
    expect(policy).toContain("frame-src 'none'");
    expect(policy).not.toMatch(/frame-src [^;]*https?:/);
  });

  it("DG3: Reports' places are Figures, Trends, Published and Data feeds, and Dashboards is not among them", async () => {
    const page = await openPage("/reports?case=case-wing", { recording: "reports-figures" });
    expect(page.status).toBe(200);
    const nav = /<nav class="app-sub-tabs" aria-label="Reports">([\s\S]*?)<\/nav>/.exec(page.html)?.[1] ?? "";
    expect(nav).toContain("Figures");
    expect(nav).not.toMatch(/Dashboards/);
    expect(page.html).not.toMatch(/\/reports\/dashboards/);
  });
});
