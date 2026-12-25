// The operation-ledger pack's walkthroughs (owner ruling R200): its steps file (`../steps/operation-ledger.json`), and the Operation Ledger case's walk
// lifted from the owner's visual sweep of 9 December 2026 (`../case-walk.ts`).
//
// DEMO-L (0.7.7): the steps file is the ten-minute script of DEMO_GUIDE 8b, on the finished example the pack opens on
// (`scripts/seed_ledger_examples.py`). `checks.ts`'s steps only open a path or follow a link and find elements, so this spec reads two
// more things a step may carry, as the pack's own data: `nav` (a link of a navigation of the page: its address is read and opened, as
// `case-walk.ts` does, since the page that follows a link click away aborts reads) and `text` (words the page must show). Each step still
// runs under all four checks. `checks.ts` and `walk.ts` are the shared harness and are not changed.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { walkCase } from "../case-walk.js";
import { runStep, type Step } from "../checks.js";
import { expect, test } from "../fixtures.js";
import { readSteps } from "../walk.js";

interface LedgerStep extends Omit<Step, "go" | "follow"> {
  go?: string;
  follow?: Step["follow"];
  nav?: { in: string; link: string };
  text?: string[];
}

const { case: caseName } = readSteps("operation-ledger");
const steps = (JSON.parse(readFileSync(join(import.meta.dirname, "..", "steps", "operation-ledger.json"), "utf8")) as { steps: LedgerStep[] }).steps;

test("operation-ledger: the ten-minute script's steps load, show their words, with no 5xx and no console error", async ({ page, watch }) => {
  for (const step of steps) {
    await test.step(step.name, async () => {
      const { nav, text, ...rest } = step;
      let plain: Step = rest as Step;
      if (nav !== undefined) {
        const link = page.getByRole("navigation", { name: nav.in }).getByRole("link", { name: nav.link, exact: true, includeHidden: true }).first();
        const href = await link.getAttribute("href");
        expect(href, `Step "${step.name}": ${nav.in} has no link "${nav.link}"`).not.toBeNull();
        plain = { ...rest, go: href ?? "" } as Step;
      }
      await runStep(page, watch, plain, { case: caseName });
      for (const words of text ?? []) {
        await expect(page.getByText(words).first(), `Step "${step.name}": the page does not say "${words}"`).toBeVisible();
      }
    });
  }
});

walkCase(caseName);
