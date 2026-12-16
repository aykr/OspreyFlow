// What the browser kept of the editor's mode (`modules/pipeline-mode.ts`; 0.7.5 group 1; scenario GM12): only "expert" or "guided" is a mode;
// a missing, hand-edited or refusing store is none, never an error and never Expert by default.
import { describe, expect, it } from "vitest";

import { PIPELINE_MODE_KEY, keptMode } from "../../modules/pipeline-mode.js";

const store = (value: string | null): Pick<Storage, "getItem"> => ({ getItem: (key) => (key === PIPELINE_MODE_KEY ? value : "expert") });

describe("the editor's kept mode", () => {
  it("GM12: expert and guided are kept; anything else, a missing store, or a refusing store is no mode", () => {
    expect(keptMode(store("expert"))).toBe("expert");
    expect(keptMode(store("guided"))).toBe("guided");
    for (const bad of [null, "", "Expert", "<script>", "true"]) expect(keptMode(store(bad)), String(bad)).toBeNull();
    expect(keptMode(null)).toBeNull();
    expect(keptMode({ getItem: () => { throw new Error("refused"); } })).toBeNull();
  });
});
