/**
 * The Pipeline editor's frame as the other Load data pages draw it (dfl 004, trial 90's leaf14): the crumb names the dataset, and the
 * step bar carries each step's status. The page draws its own frame (`server/pipelines.ts`), so each is a promise it can break alone:
 *  - "Where you are: Load data" with no dataset, on the pipeline's page or its editor                            -> DF1
 *  - the step bar without its statuses (no "Done"), or statuses that differ from Test before loading's          -> DF2
 *  - a dataset outside the person's unit named in the crumb, or read for the step bar (rule 3)                   -> DF3
 */
import { afterEach, describe, expect, it } from "vitest";

import { PIPELINE_ID, editor, editorConduit } from "../support/pipelineEditorConduit.js";
import { DATASET, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
async function make(): Promise<World> {
  const w = await world(editor(), [], { tree: "govuk", conduit: editorConduit });
  open.push(w);
  return w;
}
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const PAGE = `/studio/pipelines?dataset=${DATASET}&pipeline=${PIPELINE_ID}`;
const EDIT = `${PAGE}&view=edit`;
const VERIFY = `/studio/verify?dataset=${DATASET}`;

const whereOf = (html: string): string => textOf(/<p class="app-context-bar__where">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim();
const statusesOf = (html: string): string[] => {
  const nav = /<nav\b[^>]*aria-label="Load data, in order"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => textOf(/<span class="app-steps__status">([\s\S]*?)<\/span>/.exec(m[1] ?? "")?.[1] ?? ""));
};

describe("the Pipeline editor's frame", () => {
  it("DF1: the crumb is Load data › the dataset, on the pipeline's page and in its editor, as on Test before loading", async () => {
    const w = await make();
    const verify = whereOf((await w.get(VERIFY)).text);
    expect(verify, "Test before loading names the dataset").toMatch(/Load data › \S/);
    for (const path of [PAGE, EDIT]) {
      const answer = await w.get(path);
      expect(answer.status, path).toBe(200);
      expect(whereOf(answer.text), path).toBe(verify);
    }
  });

  it("DF2: the step bar carries each step's status, the same as Test before loading's", async () => {
    const w = await make();
    const verify = statusesOf((await w.get(VERIFY)).text);
    expect(verify.length).toBeGreaterThan(0);
    // The editor's world holds no step done ("Not started" for steps 1 to 3), so the proof is that the statuses are drawn and are the
    // frame's own: the same words the other Load data pages draw, whatever they are (Done where the world has one, `studio-seeded`).
    expect(verify.filter((s) => s !== ""), "statuses are drawn").not.toEqual([]);
    for (const path of [PAGE, EDIT]) {
      expect(statusesOf((await w.get(path)).text), path).toEqual(verify);
    }
  });

  it("DF3: a dataset outside the person's unit is refused with no crumb naming it and no read of its pipelines or sources", async () => {
    const w = await make();
    w.conduit.calls.length = 0;
    const answer = await w.get(`/studio/pipelines?dataset=not-in-unit&pipeline=${PIPELINE_ID}&view=edit`);
    expect(answer.status).toBe(404);
    expect(answer.text).not.toContain("not-in-unit");
    expect(w.conduit.calls.filter((c) => c.path.includes("not-in-unit")), "nothing of it is read").toEqual([]);
  });
});
