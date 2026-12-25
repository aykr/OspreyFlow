// The door's entry (ADR-163 decision 2; the adviser's 045): an area page reaches the door through `server/door.ts`, in the
// common layer, so taking the door adds no reach-across entry; a page importing the shell's own file is refused.
//
// What a mistake would do, and the case that catches it (rule 12):
// - the entry placed in the shell, or not placed            -> DE1
// - an area page reaching the door adds an entry            -> DE2 (and its plant: the shell's own file, imported directly)
// - the entry drifting from the door it re-exports          -> DE3
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import * as shellDoor from "../../areas/shell/server/door.js";
import { groupOf, reachAcross, readAreas } from "../../scripts/reachAcross.mjs";
import * as entry from "../../server/door.js";

const made: string[] = [];
afterEach(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A throwaway app under the real area list: a Case workspace page (`server/cases.ts`) that imports `spec`. */
function appImporting(spec: string): string {
  const root = mkdtempSync(join(tmpdir(), "door-entry-"));
  made.push(root);
  const files: Record<string, string> = {
    "server/cases.ts": `import { requestContext } from "${spec}";\nexport const used = requestContext;\n`,
    "server/door.ts": `export * from "../areas/shell/server/door.js";\n`,
    "areas/shell/server/door.ts": "export function requestContext(): void {}\n",
  };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
}

describe("the door's entry for the areas (ADR-163 step 2; 045)", () => {
  it("DE1: the real area list places the entry in the common layer and the door itself in the shell", () => {
    const list = readAreas();
    expect(groupOf("server/door.ts", list)).toBe("common");
    expect(groupOf("areas/shell/server/door.ts", list)).toBe("shell");
    expect(groupOf("server/cases.ts", list)).toBe("case-workspace");
  });

  it("DE2: an area page taking the door through the entry is no reach-across; the shell's own file, imported directly, is", () => {
    const list = readAreas();
    expect(reachAcross(appImporting("./door.js"), list).across).toEqual([]);
    const planted = reachAcross(appImporting("../areas/shell/server/door.js"), list).across;
    expect(planted.map((e: { from: string; to: string; fromArea: string; toArea: string }) => [e.from, e.to, e.fromArea, e.toArea])).toEqual([
      ["server/cases.ts", "areas/shell/server/door.ts", "case-workspace", "shell"],
    ]);
  });

  it("DE3: the entry gives exactly what the door gives, the very same values", () => {
    expect(Object.keys(entry).sort()).toEqual(Object.keys(shellDoor).sort());
    for (const name of Object.keys(shellDoor)) expect((entry as Record<string, unknown>)[name], name).toBe((shellDoor as Record<string, unknown>)[name]);
    expect(entry.SessionEnded).toBe(shellDoor.SessionEnded);
  });
});
