/**
 * About this case on the case pages that no path rule can vouch for (izi 030; the runner saw no link on p15 Case history and p17
 * Neighbourhood risk). `HOLDER_ONLY` lists the pages the Conduit answers to a holder of the right to investigate alone; Risk and the case's
 * full History are answered on the case's level, so no path rule can say the reader holds it. The frame already reads the person's rights
 * once a request (the places menu's read, `res.locals.rightsRead`), so the case bar uses that reading: no new read.
 *
 * Which test fails if it is broken (rule 12):
 *  - a holder of the right shown no About this case on Risk or the full History                                -> AB1, AB3
 *  - a reader without the right shown the link, not the right it needs                                         -> AB2, AB3
 *  - the frame's rights not read (null): a link drawn, or the reason drawn, where nothing is known            -> AB3
 *  - a page that read the rights itself (`about`) overridden by the frame's reading                    -> AB3
 */
import { afterEach, describe, expect, it } from "vitest";

import { aboutFromFrame } from "../../server/caseBar.js";
import { riskOf } from "./inspectorConduit.js";
import { CASE, getAs, signedIn, stopAll } from "./inspectorServer.js";

afterEach(stopAll);

const RISK = `/cases/risk?case=${CASE}&node=n-pier&name=Pier%20office`;

describe("About this case on Risk, from the frame's own reading of the rights", () => {
  it("AB1: a holder of the right to investigate is offered About this case on the Risk page", async () => {
    const [alex] = await signedIn({ links: [{}], risk: [{ "n-pier": riskOf("n-pier", []) }] }, [{ level: "viewer", rights: ["investigate", "trace_ownership"] }]);
    const res = await getAs(alex!, RISK);
    expect(res.status).toBe(200);
    expect(res.text).toContain('<a class="app-case-bar__about"');
    expect(res.text).toContain(`href="/cases?case=${CASE}"`);
  });

  it("AB2: a reader who may see Risk but does not hold the right is not offered the link", async () => {
    const [sam] = await signedIn({ links: [{}], risk: [{ "n-pier": riskOf("n-pier", []) }] }, [{ level: "viewer", rights: ["trace_ownership"] }]);
    const res = await getAs(sam!, RISK);
    expect(res.text).not.toContain('<a class="app-case-bar__about"');
    expect(res.text).toContain("About this case needs the rights “Work brief” and “Work graph”");
  });
});

describe("aboutFromFrame, the decision itself", () => {
  const held = new Set(["investigate", "read_reports"]);
  const notHeld = new Set(["read_reports"]);

  it("AB3: the frame's reading decides where the page said nothing and no path rule applies", () => {
    expect(aboutFromFrame({}, "/cases/case-history", {}, held)).toEqual({ aboutOffered: true });
    expect(aboutFromFrame({}, "/cases/risk", {}, held)).toEqual({ aboutOffered: true });
    const without = aboutFromFrame({}, "/cases/risk", {}, notHeld);
    expect(without.aboutOffered).toBe(false);
    expect(typeof without.aboutSays).toBe("string");
    // Nothing known: nothing said either way.
    expect(aboutFromFrame({}, "/cases/risk", {}, null)).toEqual({});
    expect(aboutFromFrame({}, "/cases/risk", {}, undefined)).toEqual({});
    // A page that read the rights itself keeps its own reading; About's own page keeps the bar's own rule.
    expect(aboutFromFrame({ about: false }, "/cases/risk", {}, held)).toEqual({});
    expect(aboutFromFrame({}, "/cases", { case: "c" }, notHeld)).toEqual({});
    // S1-P: a page answered to a holder of one part alone (Where to start: `work_graph`) vouches for nothing; the frame decides.
    expect(aboutFromFrame({}, "/cases/explore", {}, notHeld).aboutOffered).toBe(false);
  });
});
